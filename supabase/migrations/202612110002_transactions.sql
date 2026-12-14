-- Trusted database entry points. No role exposed to the Data API receives EXECUTE.
create function lessonlatch.create_quote(learner uuid, program uuid, course uuid, checkpoint uuid default null)
returns uuid language plpgsql set search_path='' as $$
declare
  cfg lessonlatch.programs;
  price_version uuid;
  coverage_ids uuid[];
  ref bigint;
  amount bigint;
  result uuid;
begin
  select * into strict cfg from lessonlatch.programs where id=program;
  insert into lessonlatch.learner_price_versions(learner_id,course_id,price_version_id)
  select learner,course,v.id from lessonlatch.price_versions v
  join lessonlatch.courses c on c.id=v.course_id
  where c.id=course and c.published and v.published
  on conflict (learner_id,course_id) do nothing;
  select price_version_id into strict price_version from lessonlatch.learner_price_versions
    where learner_id=learner and course_id=course;
  select array_agg(p.checkpoint_id order by p.checkpoint_id),sum(p.cents),sum(p.shannons)
  into coverage_ids,ref,amount
  from lessonlatch.checkpoint_prices p
  where p.price_version_id=price_version and (checkpoint is null or p.checkpoint_id=checkpoint)
    and not exists (select 1 from lessonlatch.entitlements e where e.learner_id=learner and e.checkpoint_id=p.checkpoint_id);
  if coverage_ids is null then raise exception 'No unowned paid coverage'; end if;
  if exists (select 1 from lessonlatch.receipts r where r.learner_id=learner and r.course_id=course
    and r.price_version_id<>price_version) then raise exception 'Historical pricing requires review'; end if;
  insert into lessonlatch.quotes(learner_id,program_id,course_id,price_version_id,target_checkpoint,coverage,
    reference_cents,principal,fee_cap,expires_at)
  values (learner,program,course,price_version,checkpoint,coverage_ids,ref,amount,cfg.fee_cap,
    clock_timestamp()+make_interval(secs=>cfg.quote_seconds))
  returning id into result;
  return result;
end $$;

create function lessonlatch.confirm_purchase(learner uuid, quote uuid, request_key text, accepted boolean)
returns uuid language plpgsql set search_path='' as $$
declare
  q lessonlatch.quotes;
  p lessonlatch.programs;
  b lessonlatch.budgets;
  existing lessonlatch.intents;
  result uuid;
  required bigint;
begin
  if accepted is distinct from true then raise exception 'Explicit confirmation required'; end if;
  select * into strict q from lessonlatch.quotes where id=quote and learner_id=learner;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  select * into existing from lessonlatch.intents where learner_id=learner and idempotency_key=request_key;
  if found then
    if existing.quote_id <> quote then raise exception 'Idempotency key conflicts'; end if;
    return existing.id;
  end if;
  select * into strict p from lessonlatch.programs where id=q.program_id for update;
  if p.mode <> 'simulation' or not p.checkout_enabled then raise exception 'Checkout disabled'; end if;
  if q.expires_at <= clock_timestamp() or q.fee_cap <> p.fee_cap
    or exists (select 1 from lessonlatch.entitlements e where e.learner_id=learner and e.checkpoint_id=any(q.coverage)) then
    raise exception 'Quote expired or changed';
  end if;
  if exists(select 1 from lessonlatch.intents x where x.learner_id=learner and x.course_id=q.course_id and x.status='pending') then
    raise exception 'Unresolved course purchase exists' using errcode='23505';
  end if;
  select * into b from lessonlatch.budgets where learner_id=learner and program_id=p.id for update;
  required := q.principal+q.fee_cap;
  if b.learner_id is null or b.limit_shannons-b.held-b.settled<required
    or p.global_cap-p.global_held-p.global_settled<required then raise exception 'Authorized budget unavailable'; end if;
  insert into lessonlatch.intents(quote_id,learner_id,program_id,course_id,idempotency_key)
  values(q.id,learner,p.id,q.course_id,request_key) returning id into result;
  update lessonlatch.budgets set held=held+required where learner_id=learner and program_id=p.id;
  update lessonlatch.programs set global_held=global_held+required where id=p.id;
  insert into lessonlatch.reservations values(result,q.principal,q.fee_cap);
  insert into lessonlatch.attempts(intent_id,merchant_identity,payer_identity,genesis)
  values(result,p.merchant_identity,p.payer_identity,p.genesis);
  insert into lessonlatch.jobs(intent_id) values(result);
  return result;
end $$;

create function lessonlatch.claim_job(worker uuid)
returns lessonlatch.jobs language plpgsql set search_path='' as $$
declare
  row_id uuid;
  result lessonlatch.jobs;
begin
  select j.intent_id into row_id from lessonlatch.jobs j
  join lessonlatch.intents i on i.id=j.intent_id
  join lessonlatch.workers w on w.program_id=i.program_id
  where w.id=worker and w.enabled and not j.finished and j.available_at<=clock_timestamp()
    and (j.expires_at is null or j.expires_at<=clock_timestamp())
  order by j.available_at,j.intent_id for update of j skip locked limit 1;
  if not found then return null; end if;
  update lessonlatch.jobs set worker_id=worker,generation=generation+1,expires_at=clock_timestamp()+interval '30 seconds'
    where intent_id=row_id returning * into result;
  return result;
end $$;

create function lessonlatch.lock_leased_job(intent uuid, worker uuid, fence bigint)
returns lessonlatch.jobs language plpgsql set search_path='' as $$
declare j lessonlatch.jobs;
begin
  select * into strict j from lessonlatch.jobs where intent_id=intent for update;
  if j.worker_id is distinct from worker or j.generation<>fence or j.expires_at is null
    or j.expires_at<=clock_timestamp() or j.finished
    or not exists(select 1 from lessonlatch.workers w where w.id=worker and w.enabled) then
    raise exception 'Stale worker lease';
  end if;
  return j;
end $$;

create function lessonlatch.grant_permit(intent uuid, worker uuid, fence bigint, requested text,
  observed_local bigint default null, observed_fee bigint default null)
returns timestamptz language plpgsql set search_path='' as $$
declare
  j lessonlatch.jobs;
  a lessonlatch.attempts;
  p lessonlatch.programs;
  quote_row lessonlatch.quotes;
  until_at timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  j := lessonlatch.lock_leased_job(intent,worker,fence);
  select * into strict a from lessonlatch.attempts where intent_id=intent for update;
  select p1.* into strict p from lessonlatch.programs p1 join lessonlatch.intents i on i.program_id=p1.id where i.id=intent;
  if p.mode<>'simulation' or not p.checkout_enabled then return null; end if;
  if exists(select 1 from lessonlatch.permits where intent_id=intent and action=requested) then return null; end if;
  until_at := least(j.expires_at,clock_timestamp()+interval '10 seconds');
  if requested='issue' and a.state='reserved' then
    update lessonlatch.attempts set state='issuing',review_after=clock_timestamp()+make_interval(secs=>p.review_seconds)
      where intent_id=intent;
  elsif requested='send' and a.state='invoice_bound' and a.invoice_expires_at>clock_timestamp() then
    select q.* into strict quote_row from lessonlatch.intents i join lessonlatch.quotes q on i.quote_id=q.id where i.id=intent;
    if observed_local is null or observed_fee is null or observed_fee<0 or observed_fee>quote_row.fee_cap
      or observed_local<quote_row.principal+quote_row.fee_cap+p.liquidity_floor
      or observed_local<0 then return null; end if;
    until_at := least(until_at,a.invoice_expires_at);
    insert into lessonlatch.payer_gates values(a.genesis,a.payer_identity,intent) on conflict do nothing;
    if not found then return null; end if;
    update lessonlatch.attempts set state='dispatching', review_after=clock_timestamp()+make_interval(secs=>p.review_seconds)
      where intent_id=intent;
  else return null;
  end if;
  insert into lessonlatch.permits(intent_id,action,worker_id,generation,execute_by) values(intent,requested,worker,fence,until_at);
  return until_at;
end $$;

create function lessonlatch.bind_invoice(intent uuid, worker uuid, fence bigint, observed_hash text,
  observed_amount bigint, observed_merchant text, observed_genesis text, observed_currency text,
  native_ckb boolean, expiry timestamptz)
returns void language plpgsql set search_path='' as $$
declare amount bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  perform lessonlatch.lock_leased_job(intent,worker,fence);
  select q.principal into strict amount from lessonlatch.quotes q join lessonlatch.intents i on i.quote_id=q.id where i.id=intent;
  if observed_amount is distinct from amount or observed_currency is distinct from 'Fibt' or native_ckb is distinct from true
    or expiry is null or expiry<=clock_timestamp() or observed_hash is null then raise exception 'Invalid invoice terms'; end if;
  update lessonlatch.attempts set invoice_hash=observed_hash, invoice_amount=amount, invoice_expires_at=expiry, state='invoice_bound'
    where intent_id=intent and state='issuing' and merchant_identity=observed_merchant and genesis=observed_genesis;
  if not found then raise exception 'Unexpected invoice binding'; end if;
end $$;

create function lessonlatch.mark_uncertain(intent uuid, worker uuid, fence bigint)
returns void language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  perform lessonlatch.lock_leased_job(intent,worker,fence);
  update lessonlatch.attempts set state=case state when 'issuing' then 'issuance_unknown' else 'reconciling' end
    where intent_id=intent and state in ('issuing','dispatching','in_flight','reconciling');
  if not found then raise exception 'Unexpected uncertainty transition'; end if;
  update lessonlatch.jobs set available_at=clock_timestamp()+interval '1 second',expires_at=clock_timestamp() where intent_id=intent;
  -- A lease change does not affect financial holds or permit history.
end $$;

create function lessonlatch.record_merchant_paid(intent uuid, worker uuid, fence bigint, observed_hash text,
  observed_amount bigint, observed_merchant text, observed_genesis text, observed_currency text,
  native_ckb boolean, merchant_status text, settled_fee bigint default null)
returns uuid language plpgsql set search_path='' as $$
declare
  a lessonlatch.attempts;
  i lessonlatch.intents;
  q lessonlatch.quotes;
  r lessonlatch.reservations;
  hold_release bigint;
  debit bigint;
  bps integer;
  educator uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  perform lessonlatch.lock_leased_job(intent,worker,fence);
  select * into strict a from lessonlatch.attempts where intent_id=intent for update;
  if a.invoice_hash is null or a.invoice_hash is distinct from observed_hash
    or a.merchant_identity is distinct from observed_merchant or a.genesis is distinct from observed_genesis
    or a.invoice_amount is distinct from observed_amount or observed_currency is distinct from 'Fibt'
    or native_ckb is distinct from true or merchant_status is distinct from 'Paid' or settled_fee<0 then
    raise exception 'Merchant settlement evidence mismatch';
  end if;
  if a.state='settled' then
    return intent;
  end if;
  if a.state not in ('dispatching','in_flight','reconciling') then raise exception 'Payment was not dispatched'; end if;
  select * into strict i from lessonlatch.intents where id=intent;
  select * into strict q from lessonlatch.quotes where id=i.quote_id;
  select * into strict r from lessonlatch.reservations where intent_id=intent;
  select v.commission_bps,c.educator_id into strict bps,educator from lessonlatch.price_versions v
    join lessonlatch.courses c on c.id=v.course_id where v.id=q.price_version_id;
  hold_release := r.principal_held+case when settled_fee is null then 0 else r.fee_held end;
  debit := q.principal+coalesce(settled_fee,0);
  insert into lessonlatch.receipts(intent_id,learner_id,course_id,educator_id,price_version_id,genesis,payment_hash,merchant_identity,
    reference_cents,principal,commission_cents,commission_shannons,payer_fee)
  values(intent,i.learner_id,i.course_id,educator,q.price_version_id,a.genesis,a.invoice_hash,a.merchant_identity,
    q.reference_cents,q.principal,floor(q.reference_cents::numeric*bps/10000)::bigint,
    floor(q.principal::numeric*bps/10000)::bigint,settled_fee);
  insert into lessonlatch.entitlements(learner_id,checkpoint_id,course_id,receipt_id)
    select i.learner_id,id,i.course_id,intent from unnest(q.coverage) as ids(id);
  update lessonlatch.intents set status='fulfilled' where id=intent;
  update lessonlatch.attempts set state='settled' where intent_id=intent;
  update lessonlatch.reservations set principal_held=0,fee_held=case when settled_fee is null then fee_held else 0 end
    where intent_id=intent;
  update lessonlatch.budgets set held=held-hold_release,settled=settled+debit where learner_id=i.learner_id and program_id=i.program_id;
  update lessonlatch.programs set global_held=global_held-hold_release,global_settled=global_settled+debit,
    checkout_enabled=checkout_enabled and not coalesce(settled_fee>q.fee_cap,false) where id=i.program_id;
  -- The job and payer gate remain for a later trusted terminal/drained observation.
  return intent;
end $$;

create function lessonlatch.finalize_drained_payment(intent uuid, worker uuid, fence bigint,
  observed_hash text, observed_payer text, observed_genesis text, terminal_success boolean, pending_matching_tlcs integer, fee bigint)
returns void language plpgsql set search_path='' as $$
declare
  a lessonlatch.attempts;
  i lessonlatch.intents;
  r lessonlatch.reservations;
  prior_fee bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  perform lessonlatch.lock_leased_job(intent,worker,fence);
  select * into strict a from lessonlatch.attempts where intent_id=intent;
  if a.state<>'settled' or a.invoice_hash is distinct from observed_hash or a.payer_identity is distinct from observed_payer
    or a.genesis is distinct from observed_genesis or terminal_success is distinct from true
    or pending_matching_tlcs is distinct from 0 or fee is null or fee<0 then
    raise exception 'Payer terminal evidence mismatch';
  end if;
  select * into strict i from lessonlatch.intents where id=intent;
  select * into strict r from lessonlatch.reservations where intent_id=intent;
  select payer_fee into strict prior_fee from lessonlatch.receipts where intent_id=intent;
  if prior_fee is null then
    update lessonlatch.receipts set payer_fee=fee where intent_id=intent;
    update lessonlatch.budgets set held=held-r.fee_held,settled=settled+fee where learner_id=i.learner_id and program_id=i.program_id;
    update lessonlatch.programs set global_held=global_held-r.fee_held,global_settled=global_settled+fee,
      checkout_enabled=checkout_enabled and fee<=r.fee_held where id=i.program_id;
    update lessonlatch.reservations set fee_held=0 where intent_id=intent;
  elsif prior_fee<>fee then raise exception 'Payer fee conflicts with receipt';
  end if;
  delete from lessonlatch.payer_gates where intent_id=intent;
  update lessonlatch.jobs set finished=true where intent_id=intent;
end $$;
revoke execute on all functions in schema lessonlatch from public, anon, authenticated;
