-- Separate marketplace worker scope. No login, credentials, identities or program are seeded.
do $$
begin
  if not exists(select from pg_roles where rolname='lessonlatch_market_worker') then
    create role lessonlatch_market_worker nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
  end if;
end $$;
grant usage on schema lessonlatch to lessonlatch_market_worker;

alter table lessonlatch.market_worker_readiness add column instance_id uuid;

create function lessonlatch.market_worker_program(worker uuid) returns uuid
language sql stable set search_path='' as $$
  select w.program_id from lessonlatch.workers w
    where w.id=worker and w.enabled and w.program_id=(lessonlatch.market_program()).id
$$;

create function lessonlatch.market_execution_available(worker uuid, instance uuid) returns boolean
language sql volatile set search_path='' as $$
  select exists(
    select from lessonlatch.market_control m join lessonlatch.programs p on p.id=m.program_id
    join lessonlatch.market_worker_readiness r on r.worker_id=worker and r.instance_id=instance
    where m.payment_open and p.checkout_enabled and p.id=lessonlatch.market_worker_program(worker)
      and r.observed_at between clock_timestamp()-interval '15 seconds' and clock_timestamp()
      and r.local_shannons>=p.liquidity_floor+p.global_held
  )
$$;

create function lessonlatch.market_worker_heartbeat(worker uuid, instance uuid, chain text, payer text, merchant text,
  channel text, local_balance bigint) returns boolean
language plpgsql security definer set search_path='' as $$
declare p lessonlatch.programs:=lessonlatch.market_program();
begin
  if p.id is null or p.id is distinct from lessonlatch.market_worker_program(worker) or instance is null
    or chain is distinct from p.genesis or payer is distinct from p.payer_identity
    or merchant is distinct from p.merchant_identity or channel is distinct from p.channel_id
    or local_balance is null or local_balance<0 then return false; end if;
  insert into lessonlatch.market_worker_readiness(worker_id,instance_id,observed_at,local_shannons)
  values(worker,instance,clock_timestamp(),local_balance)
  on conflict(worker_id) do update set instance_id=excluded.instance_id,
    observed_at=excluded.observed_at,local_shannons=excluded.local_shannons;
  return true;
end $$;

create function lessonlatch.market_prepare_issue(worker uuid, instance uuid, intent uuid, fence bigint, expected text)
returns boolean language plpgsql security definer set search_path='' as $$
declare a lessonlatch.attempts; j lessonlatch.jobs; plan lessonlatch.pudge_issue_identities; p lessonlatch.programs;
begin
  if lessonlatch.market_worker_program(worker) is null or instance is null or expected is null
    or expected !~ '^0x[0-9a-f]{64}$' then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  p:=lessonlatch.market_program();
  if not exists(select 1 from lessonlatch.intents where id=intent and program_id=p.id) then return false; end if;
  j := lessonlatch.lock_leased_job(intent,worker,fence);
  if j.simulation_instance_id is distinct from instance or not lessonlatch.market_execution_available(worker,instance) or not lessonlatch.pudge_room(0)
    or not exists(select 1 from lessonlatch.intents where id=intent and status='pending'
      and program_id=p.id)
    or exists(select 1 from lessonlatch.permits where intent_id=intent) then return false; end if;
  select * into strict a from lessonlatch.attempts where intent_id=intent for update;
  if a.state<>'reserved' or a.genesis is distinct from p.genesis
    or a.merchant_identity is distinct from p.merchant_identity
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

create function lessonlatch.market_grant_permit(intent uuid, worker uuid, fence bigint, requested text,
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
  if p.id is distinct from lessonlatch.market_worker_program(worker)
    or not lessonlatch.market_execution_available(worker,j.simulation_instance_id)
    or not lessonlatch.pudge_room(0)
    or not exists(select from lessonlatch.intents i where i.id=intent
      and i.status='pending' and lessonlatch.market_offer(i.learner_id,i.course_id))
    or a.genesis is distinct from p.genesis or a.merchant_identity is distinct from p.merchant_identity
    or a.payer_identity is distinct from p.payer_identity then return null; end if;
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

create function lessonlatch.market_worker_claim(worker uuid, instance uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j lessonlatch.jobs; a lessonlatch.attempts; q lessonlatch.quotes;
  p lessonlatch.programs := lessonlatch.market_program(); result jsonb; expected text;
begin
  if lessonlatch.market_worker_program(worker) is null then return null; end if;
  if instance is null or p.id is null then return null; end if;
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
  if a.state in ('reserved','invoice_bound') and (
     not lessonlatch.market_execution_available(worker,instance)
     or not lessonlatch.market_offer(q.learner_id,q.course_id)) then
    -- Keep the reservation. Admission loss never proves an invoice or payment is absent.
    update lessonlatch.jobs set available_at=clock_timestamp()+interval '5 seconds',
      expires_at=clock_timestamp() where intent_id=j.intent_id;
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

create function lessonlatch.market_worker_permit(worker uuid, instance uuid, intent uuid, fence bigint, requested text, local_balance bigint, route_fee bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare expires timestamptz;
begin
  if not exists(select 1 from lessonlatch.intents i where i.id=intent
    and i.program_id=lessonlatch.market_worker_program(worker)) then return null; end if;
  -- The admitted Pudge worker supplies a fresh validated channel and dry-run observation.
  if not exists(select 1 from lessonlatch.jobs where intent_id=intent and simulation_instance_id=instance) then return null; end if;
  expires := lessonlatch.market_grant_permit(intent,worker,fence,requested,local_balance,route_fee);
  if expires is null then return null; end if;
  return jsonb_build_object('jobId',intent,'attemptId',intent,'generation',fence::text,
    'action',requested,'executeBy',to_char(expires at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
end $$;

create function lessonlatch.market_worker_report(worker uuid, instance uuid, intent uuid, fence bigint, event uuid, report jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare a lessonlatch.attempts; proof jsonb; old lessonlatch.pudge_observations; expected text;
begin
  if report is null or not exists(select 1 from lessonlatch.intents i where i.id=intent
    and i.program_id=lessonlatch.market_worker_program(worker)) then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  select * into old from lessonlatch.pudge_observations where intent_id=intent and event_id=event;
  if found then
    return old.worker_id=worker and old.instance_id=instance and old.generation=fence and old.evidence=report;
  end if;
  perform lessonlatch.lock_leased_job(intent,worker,fence);
  if not exists(select 1 from lessonlatch.jobs where intent_id=intent and simulation_instance_id=instance) then return false; end if;
  select * into strict a from lessonlatch.attempts where intent_id=intent;
  if a.genesis is distinct from (lessonlatch.market_program()).genesis then return false; end if;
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
        if not exists(select from lessonlatch.market_invocations where intent_id=intent and action='issue') then return false; end if;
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
        if not exists(select from lessonlatch.market_invocations where intent_id=intent and action='send') then return false; end if;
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

-- Keep internal helpers unavailable to browser, simulator, and historical app roles.
revoke execute on function lessonlatch.market_worker_program(uuid),lessonlatch.market_execution_available(uuid,uuid),
  lessonlatch.market_grant_permit(uuid,uuid,bigint,text,bigint,bigint),
  lessonlatch.market_worker_heartbeat(uuid,uuid,text,text,text,text,bigint),
  lessonlatch.market_prepare_issue(uuid,uuid,uuid,bigint,text),
  lessonlatch.market_worker_claim(uuid,uuid),lessonlatch.market_worker_permit(uuid,uuid,uuid,bigint,text,bigint,bigint),
  lessonlatch.market_worker_report(uuid,uuid,uuid,bigint,uuid,jsonb)
  from public,anon,authenticated,lessonlatch_app;
grant execute on function lessonlatch.market_worker_heartbeat(uuid,uuid,text,text,text,text,bigint),
  lessonlatch.market_prepare_issue(uuid,uuid,uuid,bigint,text),
  lessonlatch.market_worker_claim(uuid,uuid),lessonlatch.market_worker_permit(uuid,uuid,uuid,bigint,text,bigint,bigint),
  lessonlatch.market_worker_report(uuid,uuid,uuid,bigint,uuid,jsonb) to lessonlatch_market_worker;

-- A gateway can consume an existing permit exactly once. It cannot claim a job,
-- grant a permit, bind an invoice, report settlement, or read the ledger directly.
do $$
begin
  if not exists(select from pg_roles where rolname='lessonlatch_market_gateway') then
    create role lessonlatch_market_gateway nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
  end if;
end $$;
grant usage on schema lessonlatch to lessonlatch_market_gateway;

create table lessonlatch.market_invocations (
  intent_id uuid not null,
  action text not null,
  consumed_at timestamptz not null default clock_timestamp(),
  primary key(intent_id,action),
  foreign key(intent_id,action) references lessonlatch.permits(intent_id,action)
);
alter table lessonlatch.market_invocations enable row level security;
revoke all on lessonlatch.market_invocations from public,anon,authenticated,lessonlatch_app,lessonlatch_market_worker,lessonlatch_market_gateway;

create function lessonlatch.market_take_invocation(worker uuid, instance uuid, intent uuid, fence bigint,
  requested text, payment_hash text, principal bigint, fee_cap bigint) returns boolean
language plpgsql security definer set search_path='' as $$
declare j lessonlatch.jobs; a lessonlatch.attempts; q lessonlatch.quotes; p lessonlatch.programs;
begin
  if requested is null or requested not in ('issue','send') or payment_hash is null
    or payment_hash !~ '^0x[0-9a-f]{64}$' then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  perform pg_catalog.pg_advisory_xact_lock(7130718);
  p:=lessonlatch.market_program();
  if p.id is null or p.id is distinct from lessonlatch.market_worker_program(worker)
    or not lessonlatch.market_execution_available(worker,instance)
    or not lessonlatch.pudge_room(0) then return false; end if;
  select x.* into q from lessonlatch.intents i join lessonlatch.quotes x on x.id=i.quote_id
    where i.id=intent and i.program_id=p.id and i.status='pending'
      and lessonlatch.market_offer(i.learner_id,i.course_id);
  if not found or q.principal is distinct from principal then return false; end if;
  j:=lessonlatch.lock_leased_job(intent,worker,fence);
  if j.simulation_instance_id is distinct from instance or not exists(select from lessonlatch.permits permit
    where permit.intent_id=intent and permit.action=requested and permit.worker_id=worker
      and permit.generation=fence and permit.execute_by>clock_timestamp())
    then return false; end if;
  select * into strict a from lessonlatch.attempts where intent_id=intent;
  if a.genesis is distinct from p.genesis or a.payer_identity is distinct from p.payer_identity
    or a.merchant_identity is distinct from p.merchant_identity then return false; end if;
  if requested='issue' then
    if a.state<>'issuing' or p.invoice_seconds<>600 or fee_cap is not null or not exists(
      select from lessonlatch.pudge_issue_identities plan where plan.intent_id=intent and plan.generation=fence
        and plan.expected_hash=payment_hash and plan.genesis=a.genesis and plan.merchant_identity=a.merchant_identity)
      then return false; end if;
  elsif a.state<>'dispatching' or a.invoice_hash is distinct from payment_hash or a.invoice_expires_at<=clock_timestamp()
    or q.fee_cap is distinct from fee_cap then return false; end if;
  insert into lessonlatch.market_invocations(intent_id,action) values(intent,requested) on conflict do nothing;
  return found;
end $$;
revoke execute on function lessonlatch.market_take_invocation(uuid,uuid,uuid,bigint,text,text,bigint,bigint)
  from public,anon,authenticated,lessonlatch_app,lessonlatch_market_worker;
grant execute on function lessonlatch.market_take_invocation(uuid,uuid,uuid,bigint,text,text,bigint,bigint)
  to lessonlatch_market_gateway;
-- Attribute settled marketplace activity for every eligible course, including bundled releases.
create or replace function public.market_educator_earnings() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare educator uuid;
begin
  select id into educator from lessonlatch.educators where auth_user_id=auth.uid();
  if educator is null or not lessonlatch.market_active(auth.uid()) then
    raise exception 'Educator access required' using errcode='42501';
  end if;
  return (select jsonb_build_object(
    'settlements',count(*),'uniqueLearners',count(distinct r.learner_id),
    'checkpointPurchases',count(*) filter (where q.target_checkpoint is not null),
    'fullCoursePurchases',count(*) filter (where q.target_checkpoint is null and r.reference_cents=v.full_cents and r.principal=v.full_shannons),
    'upgrades',count(*) filter (where q.target_checkpoint is null and (r.reference_cents<>v.full_cents or r.principal<>v.full_shannons)),
    'courses',(select coalesce(jsonb_agg(jsonb_build_object('title',c.title,'slug',c.slug) order by c.title),'[]'::jsonb)
        from lessonlatch.courses c where c.educator_id=educator and (exists(select from lessonlatch.market_releases m where m.course_id=c.id) or exists(select from lessonlatch.bundled_lesson_identity b where b.course_id=c.id))),
    'grossCents',coalesce(sum(r.reference_cents),0)::text,'grossShannons',coalesce(sum(r.principal),0)::text,
    'illustrativeCommissionCents',coalesce(sum(r.commission_cents),0)::text,
    'illustrativeCommissionShannons',coalesce(sum(r.commission_shannons),0)::text,
    'hypotheticalNetCents',coalesce(sum(r.reference_cents-r.commission_cents),0)::text,
    'hypotheticalNetShannons',coalesce(sum(r.principal-r.commission_shannons),0)::text)
    from lessonlatch.receipts r join lessonlatch.intents i on i.id=r.intent_id
    join lessonlatch.quotes q on q.id=i.quote_id join lessonlatch.price_versions v on v.id=r.price_version_id
    where r.educator_id=educator and i.status='fulfilled' and i.program_id=(lessonlatch.market_program()).id);
end $$;
