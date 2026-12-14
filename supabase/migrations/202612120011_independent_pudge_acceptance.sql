-- Preserve the legacy schedule and introduce one separately disabled private route.
select pg_catalog.pg_advisory_xact_lock(60421301);

insert into lessonlatch.programs(id,name,mode,genesis,payer_identity,merchant_identity,channel_id,maximum_budget,global_cap)
values ('50000000-0000-4000-8000-000000000003','Independent Pudge checkpoint acceptance','pudge',
 '0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606',
 '03090829a9507477e6c6fd52ffebe64a6482c91cf0cbd554ef81f4ca42b4837eff',
 '02dcbbc83e613b8e37e93a4d891b2f7d4de3f2f25433e72a23257fa092e8594719',
 '0x7ee9ce0e88ff2d20019d65ad7cb0cecc8d20eced3a2ca270f46d6a6d05b68b63',15000000,3001000);

alter table lessonlatch.pudge_slots add column program_id uuid not null
  default '50000000-0000-4000-8000-000000000002' references lessonlatch.programs;
alter table lessonlatch.pudge_slots drop constraint pudge_slots_pkey;
alter table lessonlatch.pudge_slots add primary key(program_id,slot);
alter table lessonlatch.pudge_slots add constraint pudge_scoped_slot check (
  program_id='50000000-0000-4000-8000-000000000002'
  or (program_id='50000000-0000-4000-8000-000000000003' and slot=1));
alter table lessonlatch.pudge_window add column program_id uuid not null
  default '50000000-0000-4000-8000-000000000002' references lessonlatch.programs;
alter table lessonlatch.pudge_window drop constraint pudge_window_pkey;
alter table lessonlatch.pudge_window add primary key(program_id);

-- One expended-or-held total over all actual programs. Counters are the existing
-- reserved principal + reserved fee and settled principal + exact settled fee.
-- A single row write also forces snapshot-isolated concurrent writers to serialize or fail.
create table lessonlatch.pudge_exposure (
  single boolean primary key check(single),
  amount bigint not null check(amount>=0)
);
alter table lessonlatch.pudge_exposure enable row level security;
revoke all on lessonlatch.pudge_exposure from public,anon,authenticated,lessonlatch_app;
do $$
begin
  if exists(select 1 from lessonlatch.programs p where p.mode='pudge' and (
    p.global_held is distinct from (select coalesce(sum(r.principal_held+r.fee_held),0)
      from lessonlatch.reservations r join lessonlatch.intents i on i.id=r.intent_id where i.program_id=p.id)
    or p.global_settled is distinct from (select coalesce(sum(r.principal+coalesce(r.payer_fee,0)),0)
      from lessonlatch.receipts r join lessonlatch.intents i on i.id=r.intent_id where i.program_id=p.id)
  )) then raise exception 'Pudge exposure ledger does not reconcile'; end if;
end $$;
insert into lessonlatch.pudge_exposure select true,coalesce(sum(global_held+global_settled),0)
  from lessonlatch.programs where mode='pudge';

create function lessonlatch.track_pudge_exposure() returns trigger
language plpgsql set search_path='' as $$
declare delta bigint:=0;
begin
  if tg_op<>'INSERT' and old.mode='pudge' then delta:=delta-old.global_held-old.global_settled; end if;
  if tg_op<>'DELETE' and new.mode='pudge' then delta:=delta+new.global_held+new.global_settled; end if;
  if delta<>0 then
    update lessonlatch.pudge_exposure set amount=amount+delta where single;
    if not found then raise exception 'Pudge exposure guard missing'; end if;
  end if;
  return null;
end $$;
create trigger track_pudge_exposure after insert or update or delete on lessonlatch.programs
  for each row execute function lessonlatch.track_pudge_exposure();

create function lessonlatch.pudge_room(required bigint) returns boolean
language plpgsql set search_path='' as $$
declare exposure bigint;
begin
  select amount into strict exposure from lessonlatch.pudge_exposure where single for update;
  return required>=0 and required<=1000000000-exposure;
end $$;

create function lessonlatch.pudge_program(program uuid) returns lessonlatch.programs
language sql stable set search_path='' as $$
  select p from lessonlatch.programs p where p.id=program and (
    p.id=(lessonlatch.pudge_program()).id or (
      p.id='50000000-0000-4000-8000-000000000003' and p.mode='pudge'
      and p.genesis='0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606'
      and p.payer_identity='03090829a9507477e6c6fd52ffebe64a6482c91cf0cbd554ef81f4ca42b4837eff'
      and p.merchant_identity='02dcbbc83e613b8e37e93a4d891b2f7d4de3f2f25433e72a23257fa092e8594719'
      and p.channel_id='0x7ee9ce0e88ff2d20019d65ad7cb0cecc8d20eced3a2ca270f46d6a6d05b68b63'
      and p.fee_cap=1000 and p.suggested_budget=15000000 and p.maximum_budget=15000000
      and p.global_cap=3001000 and p.liquidity_floor=500000000
      and p.invoice_seconds=600 and p.quote_seconds=120 and p.review_seconds=300
    ));
$$;

create function lessonlatch.pudge_armed(program uuid) returns boolean
language sql volatile set search_path='' as $$
  select coalesce((lessonlatch.pudge_program(program)).checkout_enabled,false)
    and exists(select 1 from lessonlatch.pudge_window w where w.program_id=program and w.armed_until>clock_timestamp())
    and (select count(*) from lessonlatch.pudge_slots s where s.program_id=program)
      = case when program=(lessonlatch.pudge_program()).id then 3 else 1 end;
$$;
create or replace function lessonlatch.pudge_armed() returns boolean
language sql volatile set search_path='' as $$
  select lessonlatch.pudge_armed((lessonlatch.pudge_program()).id);
$$;

create function lessonlatch.pudge_next(program uuid) returns lessonlatch.pudge_slots
language sql stable set search_path='' as $$
  select s from lessonlatch.pudge_slots s where s.program_id=program and s.intent_id is null
    and not exists(select 1 from lessonlatch.pudge_slots prior
      left join lessonlatch.receipts r on r.intent_id=prior.intent_id
      left join lessonlatch.jobs j on j.intent_id=prior.intent_id
      where prior.program_id=program and prior.slot<s.slot
        and (r.payer_fee is null or r.payer_fee>1000 or j.finished is distinct from true))
    and not exists(select 1 from lessonlatch.intents i where i.program_id=program and i.status='pending')
    order by s.slot limit 1;
$$;
create or replace function lessonlatch.pudge_next() returns lessonlatch.pudge_slots
language sql stable set search_path='' as $$
  select lessonlatch.pudge_next((lessonlatch.pudge_program()).id);
$$;

create or replace function lessonlatch.pudge_scope(q lessonlatch.quotes) returns smallint
language sql stable set search_path='' as $$
  select s.slot from lessonlatch.pudge_next(q.program_id) s where s.learner_id=q.learner_id
    and (lessonlatch.pudge_program(q.program_id)).id is not null
    and q.course_id='20000000-0000-4000-8000-000000000001'
    and q.fee_cap=1000 and (
      (s.slot=1 and q.target_checkpoint='30000000-0000-4000-8000-000000000002'
        and q.coverage=array[q.target_checkpoint] and q.principal=3000000 and q.reference_cents=300)
      or (q.program_id=(lessonlatch.pudge_program()).id and (
        (s.slot=2 and q.target_checkpoint is null and q.principal=9000000 and q.reference_cents=900 and cardinality(q.coverage)=2)
        or (s.slot=3 and q.target_checkpoint is null and q.principal=12000000 and q.reference_cents=1200 and cardinality(q.coverage)=3)
      ))
    );
$$;

create or replace function lessonlatch.disjoint_checkout_cohort() returns trigger
language plpgsql set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  if tg_table_name='pudge_slots' then
    if (lessonlatch.pudge_program(new.program_id)).id is null
      or exists(select 1 from lessonlatch.simulation_members where learner_id=new.learner_id)
      or exists(select 1 from lessonlatch.intents where learner_id=new.learner_id and program_id<>new.program_id)
      or exists(select 1 from lessonlatch.pudge_slots s where s.program_id<>new.program_id and s.learner_id=new.learner_id)
      or exists(select 1 from lessonlatch.pudge_slots s where s.program_id=new.program_id and s.slot<>new.slot
        and (s.learner_id=new.learner_id) is distinct from (s.slot<>3 and new.slot<>3))
      or (new.intent_id is not null and not exists(select 1 from lessonlatch.intents i
        where i.id=new.intent_id and i.program_id=new.program_id and i.learner_id=new.learner_id)) then
      raise exception 'Testnet account is not dedicated to its approved slot';
    end if;
    if tg_op='UPDATE' and (new.program_id<>old.program_id or new.slot<>old.slot
      or new.learner_id<>old.learner_id or old.intent_id is not null) then
      raise exception 'Testnet acceptance slot is immutable';
    end if;
  elsif exists(select 1 from lessonlatch.pudge_slots where learner_id=new.learner_id) then
    raise exception 'Testnet learners cannot join the simulation cohort';
  end if;
  return new;
end $$;

create function lessonlatch.pudge_worker_program(worker uuid) returns uuid
language sql stable set search_path='' as $$
  select w.program_id from lessonlatch.workers w where w.id=worker and w.enabled
    and (lessonlatch.pudge_program(w.program_id)).id is not null
    and ((w.program_id=(lessonlatch.pudge_program()).id and w.id<>'83000000-0000-4000-8000-000000000003')
      or (w.program_id='50000000-0000-4000-8000-000000000003' and w.id='83000000-0000-4000-8000-000000000003'));
$$;
create or replace function lessonlatch.pudge_worker(worker uuid) returns boolean
language sql stable set search_path='' as $$
  select lessonlatch.pudge_worker_program(worker) is not null;
$$;
create or replace function lessonlatch.learner_program(learner uuid) returns uuid
language sql stable set search_path='' as $$
  select coalesce((select s.program_id from lessonlatch.pudge_slots s where s.learner_id=learner limit 1),(lessonlatch.sim_program()).id);
$$;

create or replace function lessonlatch.pudge_purchase(learner uuid, purchase uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('purchaseId',i.id,'courseId',i.course_id,'status',i.status,
    'pendingReason',case when i.status<>'pending' then null when a.state='issuance_unknown'
      or (a.state in ('dispatching','in_flight','reconciling') and a.review_after<=now()) then 'under_review'
      when a.state in ('dispatching','in_flight','reconciling') then 'checking_payment' else 'queued' end,
    'principalShannons',q.principal::text,'referencePriceCents',q.reference_cents::text,
    'feeShannons',r.payer_fee::text,'feeState',case when r.payer_fee is not null then 'final'
      when r.intent_id is not null then 'pending' else 'not_yet_known' end,
    'receiptId',r.intent_id,'createdAt',i.confirmed_at,'mode','pudge','currency','Fibt')
  from lessonlatch.intents i join lessonlatch.quotes q on q.id=i.quote_id
  join lessonlatch.attempts a on a.intent_id=i.id left join lessonlatch.receipts r on r.intent_id=i.id
  where i.id=purchase and i.learner_id=learner and i.program_id=lessonlatch.learner_program(learner) and (lessonlatch.pudge_program(i.program_id)).id is not null;
$$;

create or replace function lessonlatch.pudge_quote(learner uuid, course uuid, checkpoint uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p lessonlatch.programs := lessonlatch.pudge_program(lessonlatch.learner_program(learner)); q lessonlatch.quotes; v lessonlatch.price_versions;
  selected lessonlatch.pudge_slots := lessonlatch.pudge_next(p.id); id_quote uuid; credit bigint; settled bigint;
begin
  if not lessonlatch.pudge_armed(p.id) then raise exception 'Checkout disabled'; end if;
  if selected.learner_id is distinct from learner or course<>'20000000-0000-4000-8000-000000000001'
    or (selected.slot=1 and checkpoint is distinct from '30000000-0000-4000-8000-000000000002'::uuid)
    or (selected.slot<>1 and checkpoint is not null) then return null; end if;
  id_quote:=lessonlatch.create_quote(learner,p.id,course,checkpoint);
  select * into strict q from lessonlatch.quotes where id=id_quote;
  if lessonlatch.pudge_scope(q) is null then raise exception 'Quote expired or changed'; end if;
  select * into strict v from lessonlatch.price_versions where id=q.price_version_id;
  select coalesce(sum(r.reference_cents),0),coalesce(sum(r.principal),0) into credit,settled
    from lessonlatch.receipts r where r.learner_id=learner and r.course_id=course and r.genesis=p.genesis;
  return jsonb_build_object('quoteId',q.id,'courseId',course,'catalogVersionId',v.id,
    'uncoveredCheckpointIds',q.coverage,'referencePriceCents',q.reference_cents::text,
    'principalShannons',q.principal::text,'feeCapShannons',q.fee_cap::text,
    'maxDebitShannons',(q.principal+q.fee_cap)::text,'expiresAt',q.expires_at,'currency','Fibt','mode','pudge',
    'kind',case selected.slot when 1 then 'checkpoint' when 2 then 'upgrade' else 'full_course' end,
    'referenceFullCents',v.full_cents::text,'referenceCreditCents',credit::text,'settlementCreditShannons',settled::text);
end $$;

create or replace function lessonlatch.pudge_confirm(learner uuid, quote uuid, request_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p lessonlatch.programs:=lessonlatch.pudge_program(lessonlatch.learner_program(learner)); intent uuid;
begin
  if not exists(select 1 from lessonlatch.pudge_slots where learner_id=learner and program_id=p.id)
    or not exists(select 1 from lessonlatch.quotes q where q.id=quote and q.learner_id=learner and q.program_id=p.id) then return null; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  if not exists(select 1 from lessonlatch.intents i where i.learner_id=learner and i.idempotency_key=request_key)
    and not exists(select 1 from lessonlatch.workers w where w.program_id=p.id and lessonlatch.pudge_worker(w.id)
      and w.simulation_heartbeat_at>clock_timestamp()-interval '30 seconds') then raise exception 'Worker offline'; end if;
  intent:=lessonlatch.confirm_purchase(learner,quote,request_key,true);
  return lessonlatch.pudge_purchase(learner,intent);
end $$;

create or replace function lessonlatch.confirm_purchase(learner uuid, quote uuid, request_key text, accepted boolean)
returns uuid language plpgsql set search_path='' as $$
declare
  q lessonlatch.quotes;
  p lessonlatch.programs;
  b lessonlatch.budgets;
  existing lessonlatch.intents;
  result uuid;
  required bigint;
  live_slot smallint;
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
  if not p.checkout_enabled then raise exception 'Checkout disabled'; end if;
  if p.mode='pudge' then
    live_slot:=lessonlatch.pudge_scope(q);
    if not lessonlatch.pudge_armed(p.id) or live_slot is null then raise exception 'Checkout disabled'; end if;
  elsif p.mode<>'simulation' then raise exception 'Checkout disabled';
  end if;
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
    or p.global_cap-p.global_held-p.global_settled<required
    or (p.mode='pudge' and not lessonlatch.pudge_room(required)) then raise exception 'Authorized budget unavailable'; end if;
  insert into lessonlatch.intents(quote_id,learner_id,program_id,course_id,idempotency_key)
  values(q.id,learner,p.id,q.course_id,request_key) returning id into result;
  update lessonlatch.budgets set held=held+required where learner_id=learner and program_id=p.id;
  update lessonlatch.programs set global_held=global_held+required where id=p.id;
  insert into lessonlatch.reservations values(result,q.principal,q.fee_cap);
  insert into lessonlatch.attempts(intent_id,merchant_identity,payer_identity,genesis)
  values(result,p.merchant_identity,p.payer_identity,p.genesis);
  insert into lessonlatch.jobs(intent_id) values(result);
  if live_slot is not null then
    update lessonlatch.pudge_slots set intent_id=result where program_id=p.id and slot=live_slot and intent_id is null;
    if not found then raise exception 'Checkout disabled'; end if;
  end if;
  return result;
end $$;

create or replace function lessonlatch.pudge_prepare_issue(worker uuid, instance uuid, intent uuid, fence bigint, expected text)
returns boolean language plpgsql security definer set search_path='' as $$
declare a lessonlatch.attempts; j lessonlatch.jobs; plan lessonlatch.pudge_issue_identities; p lessonlatch.programs;
begin
  if not lessonlatch.pudge_worker(worker) or instance is null or expected is null
    or expected !~ '^0x[0-9a-f]{64}$' then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  p:=lessonlatch.pudge_program(lessonlatch.pudge_worker_program(worker));
  if not exists(select 1 from lessonlatch.intents where id=intent and program_id=p.id) then return false; end if;
  j := lessonlatch.lock_leased_job(intent,worker,fence);
  if j.simulation_instance_id is distinct from instance or not lessonlatch.pudge_armed(p.id) or not lessonlatch.pudge_room(0)
    or not exists(select 1 from lessonlatch.pudge_slots where intent_id=intent and program_id=p.id)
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
    not lessonlatch.pudge_armed(p.id) or lessonlatch.pudge_worker_program(worker) is distinct from p.id
    or not lessonlatch.pudge_room(0)
    or not exists(select 1 from lessonlatch.pudge_slots where intent_id=intent and program_id=p.id)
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
  p lessonlatch.programs := lessonlatch.pudge_program(lessonlatch.pudge_worker_program(worker)); result jsonb; held lessonlatch.reservations; expected text;
begin
  if not lessonlatch.pudge_worker(worker) then return null; end if;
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
  if a.state='reserved' and
     not lessonlatch.pudge_armed(p.id) then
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

create or replace function lessonlatch.pudge_permit(worker uuid, instance uuid, intent uuid, fence bigint, requested text, local_balance bigint, route_fee bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare expires timestamptz;
begin
  if not exists(select 1 from lessonlatch.intents i where i.id=intent
    and i.program_id=lessonlatch.pudge_worker_program(worker)) then return null; end if;
  -- The admitted Pudge worker supplies a fresh validated channel and dry-run observation.
  if not exists(select 1 from lessonlatch.jobs where intent_id=intent and simulation_instance_id=instance) then return null; end if;
  expires := lessonlatch.grant_permit(intent,worker,fence,requested,local_balance,route_fee);
  if expires is null then return null; end if;
  return jsonb_build_object('jobId',intent,'attemptId',intent,'generation',fence::text,
    'action',requested,'executeBy',to_char(expires at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
end $$;

create or replace function lessonlatch.pudge_report(worker uuid, instance uuid, intent uuid, fence bigint, event uuid, report jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare a lessonlatch.attempts; proof jsonb; old lessonlatch.pudge_observations; expected text;
begin
  if report is null or not exists(select 1 from lessonlatch.intents i where i.id=intent
    and i.program_id=lessonlatch.pudge_worker_program(worker)) then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  select * into old from lessonlatch.pudge_observations where intent_id=intent and event_id=event;
  if found then
    return old.worker_id=worker and old.instance_id=instance and old.generation=fence and old.evidence=report;
  end if;
  perform lessonlatch.lock_leased_job(intent,worker,fence);
  if not exists(select 1 from lessonlatch.jobs where intent_id=intent and simulation_instance_id=instance) then return false; end if;
  select * into strict a from lessonlatch.attempts where intent_id=intent;
  if a.genesis is distinct from (lessonlatch.pudge_program(lessonlatch.pudge_worker_program(worker))).genesis then return false; end if;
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

create or replace function lessonlatch.pudge_review(intent uuid, expected bigint, action text, reason text, evidence uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare j lessonlatch.jobs; a lessonlatch.attempts; i lessonlatch.intents; r lessonlatch.reservations; released bigint;
begin
  if action not in ('hold','resume','close_unissued') or reason is null or length(trim(reason)) not between 12 and 400 then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  select * into i from lessonlatch.intents where id=intent and (lessonlatch.pudge_program(program_id)).id is not null;
  if not found then return false; end if;
  select * into strict j from lessonlatch.jobs where intent_id=intent for update;
  select * into strict a from lessonlatch.attempts where intent_id=intent;
  if j.finished or j.generation<>expected or (j.expires_at is not null and j.expires_at>clock_timestamp())
    or (evidence is not null and not exists(select 1 from lessonlatch.pudge_observations o where o.intent_id=intent and o.event_id=$5)) then return false; end if;
  if action='hold' then
    update lessonlatch.jobs set available_at='infinity',generation=generation+1,expires_at=null where intent_id=intent;
  elsif action='resume' then
    if a.invoice_hash is null or a.state not in ('dispatching','in_flight','reconciling','settled') then return false; end if;
    update lessonlatch.jobs set available_at=clock_timestamp(),generation=generation+1,expires_at=null where intent_id=intent;
  else
    -- No issuance or send invocation could have been authorized for this intent.
    if a.state<>'reserved' or exists(select 1 from lessonlatch.permits where intent_id=intent) then return false; end if;
    select * into strict r from lessonlatch.reservations where intent_id=intent;
    released:=r.principal_held+r.fee_held;
    update lessonlatch.budgets set held=held-released where learner_id=i.learner_id and program_id=i.program_id;
    update lessonlatch.programs set global_held=global_held-released,checkout_enabled=false where id=i.program_id;
    update lessonlatch.reservations set principal_held=0,fee_held=0 where intent_id=intent;
    update lessonlatch.attempts set state='closed_unpaid' where intent_id=intent;
    update lessonlatch.intents set status='closed_unpaid' where id=intent;
    update lessonlatch.jobs set finished=true,generation=generation+1 where intent_id=intent;
  end if;
  insert into lessonlatch.pudge_operator_audit(intent_id,actor,action,reason,evidence_event,previous_generation)
  values(intent,session_user,action,trim(reason),evidence,expected);
  return true;
end $$;

create or replace function public.my_pudge_educator_earnings() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare educator uuid;
begin
  select id into educator from lessonlatch.educators where auth_user_id=(select auth.uid());
  if educator is null then raise exception 'Educator access required' using errcode='42501'; end if;
  return (select jsonb_build_object(
    'settlements',count(*),
    'uniqueLearners',count(distinct r.learner_id),
    'checkpointPurchases',count(*) filter (where q.target_checkpoint is not null),
    'fullCoursePurchases',count(*) filter (where q.target_checkpoint is null and r.reference_cents=v.full_cents and r.principal=v.full_shannons),
    'upgrades',count(*) filter (where q.target_checkpoint is null and (r.reference_cents<>v.full_cents or r.principal<>v.full_shannons)),
    'courses',(select coalesce(jsonb_agg(jsonb_build_object('title',c.title,'slug',c.slug) order by c.title),'[]'::jsonb)
      from lessonlatch.courses c where c.educator_id=educator and c.published),
    'grossCents',coalesce(sum(r.reference_cents),0)::text,
    'grossShannons',coalesce(sum(r.principal),0)::text,
    'illustrativeCommissionCents',coalesce(sum(r.commission_cents),0)::text,
    'illustrativeCommissionShannons',coalesce(sum(r.commission_shannons),0)::text,
    'hypotheticalNetCents',coalesce(sum(r.reference_cents-r.commission_cents),0)::text,
    'hypotheticalNetShannons',coalesce(sum(r.principal-r.commission_shannons),0)::text)
    from lessonlatch.receipts r join lessonlatch.intents i on i.id=r.intent_id join lessonlatch.quotes q on q.id=i.quote_id join lessonlatch.price_versions v on v.id=r.price_version_id where r.educator_id=educator and exists(select 1 from lessonlatch.programs p where p.id=i.program_id and p.mode='pudge'));
end $$;

revoke execute on function lessonlatch.track_pudge_exposure(),lessonlatch.pudge_room(bigint),
  lessonlatch.pudge_program(uuid),lessonlatch.pudge_armed(uuid),lessonlatch.pudge_next(uuid),
  lessonlatch.pudge_worker_program(uuid) from public,anon,authenticated,lessonlatch_app;
