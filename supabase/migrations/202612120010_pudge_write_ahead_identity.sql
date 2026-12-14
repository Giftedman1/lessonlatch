-- Persist only the hash. The attempt is keyed by the purchase intent in this ledger.
create table lessonlatch.pudge_issue_identities (
  intent_id uuid primary key references lessonlatch.attempts,
  generation bigint not null check (generation > 0),
  merchant_identity text not null,
  genesis text not null,
  expected_hash text not null check (expected_hash ~ '^0x[0-9a-f]{64}$'),
  prepared_at timestamptz not null default clock_timestamp(),
  unique (genesis, expected_hash)
);
alter table lessonlatch.pudge_issue_identities enable row level security;

create function lessonlatch.pudge_prepare_issue(worker uuid, instance uuid, intent uuid, fence bigint, expected text)
returns boolean language plpgsql security definer set search_path='' as $$
declare a lessonlatch.attempts; j lessonlatch.jobs; plan lessonlatch.pudge_issue_identities;
begin
  if not lessonlatch.pudge_worker(worker) or instance is null or expected is null
    or expected !~ '^0x[0-9a-f]{64}$' then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  j := lessonlatch.lock_leased_job(intent,worker,fence);
  if j.simulation_instance_id is distinct from instance or not lessonlatch.pudge_armed()
    or not exists(select 1 from lessonlatch.pudge_slots where intent_id=intent)
    or not exists(select 1 from lessonlatch.intents where id=intent and status='pending'
      and program_id=(lessonlatch.pudge_program()).id)
    or exists(select 1 from lessonlatch.permits where intent_id=intent) then return false; end if;
  select * into strict a from lessonlatch.attempts where intent_id=intent for update;
  if a.state<>'reserved' or a.genesis is distinct from (lessonlatch.pudge_program()).genesis
    or a.merchant_identity is distinct from (lessonlatch.pudge_program()).merchant_identity
    or exists(select 1 from lessonlatch.attempts where genesis=a.genesis and invoice_hash=expected) then return false; end if;
  select * into plan from lessonlatch.pudge_issue_identities where intent_id=intent for update;
  if found and plan.generation>=fence then
    return plan.generation=fence and plan.expected_hash=expected;
  end if;
  -- A newly fenced worker may replace an unused plan. The old preimage existed only in memory.
  insert into lessonlatch.pudge_issue_identities(intent_id,generation,merchant_identity,genesis,expected_hash)
    values(intent,fence,a.merchant_identity,a.genesis,expected)
    on conflict (intent_id) do update set generation=excluded.generation,expected_hash=excluded.expected_hash,
      prepared_at=clock_timestamp();
  return true;
end $$;

revoke execute on function lessonlatch.pudge_prepare_issue(uuid,uuid,uuid,bigint,text) from public,anon,authenticated;
grant execute on function lessonlatch.pudge_prepare_issue(uuid,uuid,uuid,bigint,text) to lessonlatch_app;


create or replace function lessonlatch.grant_permit(intent uuid, worker uuid, fence bigint, requested text,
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
  if not p.checkout_enabled or (p.mode='pudge' and (
    not lessonlatch.pudge_armed() or not lessonlatch.pudge_worker(worker)
    or not exists(select 1 from lessonlatch.pudge_slots where intent_id=intent)
  )) then return null; end if;
  if exists(select 1 from lessonlatch.permits where intent_id=intent and action=requested) then return null; end if;
  until_at := least(j.expires_at,clock_timestamp()+interval '10 seconds');
  if requested='issue' and a.state='reserved' then
    if p.mode='pudge' and not exists(select 1 from lessonlatch.pudge_issue_identities plan
      where plan.intent_id=intent and plan.generation=fence and plan.merchant_identity=a.merchant_identity
        and plan.genesis=a.genesis) then return null; end if;
    update lessonlatch.attempts set state='issuing',review_after=clock_timestamp()+make_interval(secs=>p.review_seconds)
      where intent_id=intent;
  elsif requested='send' and a.state='invoice_bound' and a.invoice_expires_at>clock_timestamp() then
    select q.* into strict quote_row from lessonlatch.intents i join lessonlatch.quotes q on i.quote_id=q.id where i.id=intent;
    if observed_local is null or observed_fee is null or observed_fee<0 or observed_fee>quote_row.fee_cap
      or observed_local<quote_row.principal+quote_row.fee_cap+p.liquidity_floor
      or observed_local<0 or (p.mode='pudge' and observed_local < p.global_held+p.liquidity_floor) then return null; end if;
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

create or replace function lessonlatch.pudge_claim(worker uuid, instance uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j lessonlatch.jobs; a lessonlatch.attempts; q lessonlatch.quotes;
  p lessonlatch.programs := lessonlatch.pudge_program(); result jsonb; held lessonlatch.reservations; expected text;
begin
  if not lessonlatch.pudge_worker(worker) then return null; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  j := lessonlatch.claim_job(worker);
  if j.intent_id is null or instance is null then return null; end if;
  update lessonlatch.jobs set simulation_instance_id=instance where intent_id=j.intent_id;
  select * into strict a from lessonlatch.attempts where intent_id=j.intent_id;
  select q1.* into strict q from lessonlatch.intents i join lessonlatch.quotes q1 on q1.id=i.quote_id where i.id=j.intent_id;
  if a.state in ('issuing','issuance_unknown') then
    update lessonlatch.attempts set state='issuance_unknown' where intent_id=j.intent_id;
    select plan.expected_hash into expected from lessonlatch.pudge_issue_identities plan
      join lessonlatch.permits permit on permit.intent_id=plan.intent_id and permit.action='issue'
        and permit.generation=plan.generation
      where plan.intent_id=j.intent_id and plan.genesis=a.genesis and plan.merchant_identity=a.merchant_identity
        and a.invoice_hash is null;
    if expected is not null then
      return jsonb_build_object('jobId',j.intent_id,'attemptId',j.intent_id,'generation',j.generation::text,
        'expiresAt',to_char(j.expires_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'action','recover_issue','paymentHash',expected,'amountShannons',q.principal::text,'invoiceSeconds',p.invoice_seconds);
    end if;
    update lessonlatch.jobs set available_at='infinity',expires_at=clock_timestamp() where intent_id=j.intent_id;
    return null;
  end if;
  if a.state='invoice_bound' and a.invoice_expires_at<=clock_timestamp() then
    -- Issuance was observed, but a future unpaid closure needs definitive reviewed evidence.
    update lessonlatch.jobs set available_at='infinity',expires_at=clock_timestamp() where intent_id=j.intent_id;
    update lessonlatch.attempts set state='issuance_unknown' where intent_id=j.intent_id;
    return null;
  end if;
  if a.state='reserved' and
     not lessonlatch.pudge_armed() then
    if exists(select 1 from lessonlatch.permits where intent_id=j.intent_id and action='send') then
      raise exception 'Cannot release an authorized payment';
    end if;
    select * into strict held from lessonlatch.reservations where intent_id=j.intent_id;
    update lessonlatch.budgets set held=lessonlatch.budgets.held-held.principal_held-held.fee_held
      where learner_id=q.learner_id and program_id=p.id;
    update lessonlatch.programs set global_held=global_held-held.principal_held-held.fee_held where id=p.id;
    update lessonlatch.reservations set principal_held=0,fee_held=0 where intent_id=j.intent_id;
    update lessonlatch.attempts set state='closed_unpaid' where intent_id=j.intent_id;
    update lessonlatch.intents set status='closed_unpaid' where id=j.intent_id;
    update lessonlatch.jobs set finished=true where intent_id=j.intent_id;
    return null;
  end if;
  result := jsonb_build_object('jobId',j.intent_id,'attemptId',j.intent_id,'generation',j.generation::text,
    'expiresAt',to_char(j.expires_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
  if a.state='reserved' then
    return result || jsonb_build_object('action','issue','amountShannons',q.principal::text,'invoiceSeconds',p.invoice_seconds);
  elsif a.state='invoice_bound' then
    return result || jsonb_build_object('action','send','paymentHash',a.invoice_hash,
      'amountShannons',q.principal::text,'feeCapShannons',q.fee_cap::text);
  elsif a.state in ('dispatching','in_flight','reconciling','settled') then
    return result || jsonb_build_object('action','observe','paymentHash',a.invoice_hash);
  end if;
  return null;
end $$;

create or replace function lessonlatch.pudge_report(worker uuid, instance uuid, intent uuid, fence bigint, event uuid, report jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare a lessonlatch.attempts; proof jsonb; old lessonlatch.pudge_observations; expected text;
begin
  if not lessonlatch.pudge_worker(worker) or report is null then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  select * into old from lessonlatch.pudge_observations where intent_id=intent and event_id=event;
  if found then
    return old.worker_id=worker and old.instance_id=instance and old.generation=fence and old.evidence=report;
  end if;
  perform lessonlatch.lock_leased_job(intent,worker,fence);
  if not exists(select 1 from lessonlatch.jobs where intent_id=intent and simulation_instance_id=instance) then return false; end if;
  select * into strict a from lessonlatch.attempts where intent_id=intent;
  if a.genesis is distinct from (lessonlatch.pudge_program()).genesis then return false; end if;
  case report->>'kind'
    when 'invoice' then
      proof := report->'receipt';
      if proof->>'genesis' is distinct from a.genesis or proof->>'merchantIdentity' is distinct from a.merchant_identity
        or proof->>'currency' is distinct from 'Fibt' or (proof->>'nativeCkb')::boolean is distinct from true then
        return false;
      end if;
      if a.state in ('issuing','issuance_unknown') and a.invoice_hash is null then
        select plan.expected_hash into expected from lessonlatch.pudge_issue_identities plan
          join lessonlatch.permits permit on permit.intent_id=plan.intent_id and permit.action='issue'
            and permit.generation=plan.generation
          where plan.intent_id=intent and plan.genesis=a.genesis and plan.merchant_identity=a.merchant_identity;
        if expected is null or proof->>'hash' is distinct from expected or proof->>'status' is distinct from 'Open'
          or proof->>'hashAlgorithm' is distinct from 'sha256'
          or exists(select 1 from lessonlatch.permits where intent_id=intent and action='send') then return false; end if;
        -- The permit is already spent. Reuse the standard binder within this fenced transaction.
        if a.state='issuance_unknown' then
          update lessonlatch.attempts set state='issuing' where intent_id=intent;
        end if;
        perform lessonlatch.bind_invoice(intent,worker,fence,proof->>'hash',(proof->>'amountShannons')::bigint,
          proof->>'merchantIdentity',proof->>'genesis',proof->>'currency',true,
          to_timestamp((proof->>'expiresAt')::bigint/1000.0));
        update lessonlatch.jobs set expires_at=clock_timestamp(),available_at=clock_timestamp() where intent_id=intent;
      elsif proof->>'status'='Paid' then
        perform lessonlatch.record_merchant_paid(intent,worker,fence,proof->>'hash',(proof->>'amountShannons')::bigint,
          proof->>'merchantIdentity',proof->>'genesis',proof->>'currency',true,'Paid');
      elsif a.invoice_hash is distinct from (proof->>'hash') or a.invoice_amount is distinct from (proof->>'amountShannons')::bigint then
        return false;
      end if;
    when 'payer' then
      if a.invoice_hash is null or a.invoice_hash is distinct from (report->>'hash') then return false; end if;
      if a.state='settled' and report->>'state'='Success' and report->>'drained'='true' then
        perform lessonlatch.finalize_drained_payment(intent,worker,fence,a.invoice_hash,a.payer_identity,a.genesis,
          true,0,(report->>'feeShannons')::bigint);
      elsif a.state in ('dispatching','in_flight','reconciling') then
        update lessonlatch.attempts set state=case when report->>'state' in ('Created','Inflight') then 'in_flight'
          else 'reconciling' end where intent_id=intent;
        update lessonlatch.jobs set expires_at=clock_timestamp(),available_at=clock_timestamp()+interval '1 second' where intent_id=intent;
      else return false;
      end if;
    when 'ambiguous' then
      if report->>'action'='recover_issue' then
        if a.state<>'issuance_unknown' or a.invoice_hash is not null or not exists(
          select 1 from lessonlatch.pudge_issue_identities plan join lessonlatch.permits permit
            on permit.intent_id=plan.intent_id and permit.action='issue' and permit.generation=plan.generation
          where plan.intent_id=intent and plan.genesis=a.genesis and plan.merchant_identity=a.merchant_identity
        ) then return false; end if;
        -- A missing or non-Open invoice never releases funds. Space repeat lookups and bound observation growth.
        update lessonlatch.jobs set expires_at=clock_timestamp(),available_at=
          case when exists(select 1 from lessonlatch.permits permit where permit.intent_id=intent and permit.action='issue'
            and permit.execute_by+interval '11 minutes'>clock_timestamp()) then clock_timestamp()+interval '15 seconds'
            else 'infinity'::timestamptz end where intent_id=intent;
      end if;
      if a.state in ('issuing','dispatching','in_flight','reconciling') and report->>'action'<>'observe' then
        perform lessonlatch.mark_uncertain(intent,worker,fence);
      end if;
    else return false;
  end case;
  insert into lessonlatch.pudge_observations values(intent,event,worker,instance,fence,report,clock_timestamp());
  return true;
end $$;
