-- Separate sponsored Pudge admission. No program, worker, credentials or opt-in is seeded.
alter table lessonlatch.quotes add column market_budget_authorized_at timestamptz;

create table lessonlatch.market_worker_readiness (
  worker_id uuid primary key references lessonlatch.workers,
  observed_at timestamptz not null,
  local_shannons bigint not null check(local_shannons>=0)
);
create table lessonlatch.market_checkout_rate (
  learner_id uuid not null references auth.users,
  operation text not null check(operation in ('budget','quote','confirm')),
  window_at timestamptz not null,
  requests int not null check(requests>0),
  primary key(learner_id,operation)
);
alter table lessonlatch.market_worker_readiness enable row level security;
alter table lessonlatch.market_checkout_rate enable row level security;
revoke all on lessonlatch.market_worker_readiness,lessonlatch.market_checkout_rate from public,anon,authenticated;

create function lessonlatch.market_throttle(learner uuid, operation_name text, ceiling int)
returns boolean language plpgsql set search_path='' as $$
declare used int;
begin
  insert into lessonlatch.market_checkout_rate as r values(learner,operation_name,clock_timestamp(),1)
  on conflict(learner_id,operation) do update set
    window_at=case when r.window_at<=clock_timestamp()-interval '1 minute' then clock_timestamp() else r.window_at end,
    requests=case when r.window_at<=clock_timestamp()-interval '1 minute' then 1 else r.requests+1 end
  returning requests into used;
  return used<=ceiling;
end $$;

create function lessonlatch.market_program() returns lessonlatch.programs language sql stable set search_path='' as $$
  select p from lessonlatch.market_control m join lessonlatch.programs p on p.id=m.program_id
  where p.mode='pudge' and p.name='Marketplace sponsored Pudge' and p.genesis='0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606'
    and p.maximum_budget=50000000 and p.global_cap=1000000000 and p.fee_cap<=1000
    and not exists(select from lessonlatch.pudge_slots s where s.program_id=p.id)
$$;

create function lessonlatch.market_offer(learner uuid, course uuid) returns boolean language sql stable set search_path='' as $$
  select lessonlatch.market_active(learner) and exists (
    select from lessonlatch.courses c join lessonlatch.educators e on e.id=c.educator_id
    left join lessonlatch.market_releases r on r.course_id=c.id
    where c.id=course and c.published and not coalesce(r.sales_suspended,false)
      and e.auth_user_id is distinct from learner
      and (r.course_id is not null or exists(select from lessonlatch.bundled_lesson_identity b where b.course_id=c.id))
      and exists(select from lessonlatch.price_versions v where v.course_id=c.id and v.published)
  )
$$;

-- Replace only the guard added by 018. Preserve other programs' paths and deny all non-market
-- funding on authored offers. A bound marketplace program cannot fall back to simulation.
create or replace function lessonlatch.market_admission() returns trigger
language plpgsql security definer set search_path='' as $$
declare p lessonlatch.programs;
begin
  if exists(select from lessonlatch.market_releases r where r.course_id=new.course_id)
    or exists(select from lessonlatch.market_control m where m.program_id=new.program_id) then
    perform pg_catalog.pg_advisory_xact_lock(7130718);
    p:=lessonlatch.market_program();
    if p.id is distinct from new.program_id or not p.checkout_enabled
      or not exists(select from lessonlatch.market_control where payment_open and program_id=p.id)
      or not lessonlatch.market_offer(new.learner_id,new.course_id)
    then raise exception 'Marketplace checkout is closed' using errcode='42501'; end if;
  end if;
  return new;
end $$;

create function public.market_learning_budget() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('authorized',b.authorized_at is not null,'limit',b.limit_shannons::text,
    'suggested','15000000','maximum','50000000','held',coalesce(b.held,0)::text,
    'settled',coalesce(b.settled,0)::text,'available',coalesce((b.limit_shannons-b.held-b.settled),0)::text)
  from (select (lessonlatch.market_program()).id program) x
  left join lessonlatch.budgets b on b.program_id=x.program and b.learner_id=auth.uid()
  where lessonlatch.market_active(auth.uid())
$$;

create function public.market_authorize_budget(limit_shannons bigint, consent boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p lessonlatch.programs; learner uuid:=auth.uid();
begin
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  perform pg_catalog.pg_advisory_xact_lock(7130718);
  p:=lessonlatch.market_program();
  if not lessonlatch.market_active(learner) or p.id is null or
    consent is distinct from true or limit_shannons is null or limit_shannons not between 1 and 50000000
    then return jsonb_build_object('error','budget_rejected'); end if;
  if not lessonlatch.market_throttle(learner,'budget',8) then return jsonb_build_object('error','rate_limited'); end if;
  insert into lessonlatch.budgets as b(learner_id,program_id,limit_shannons,authorized_at)
    values(learner,p.id,limit_shannons,clock_timestamp())
  on conflict(learner_id,program_id) do update set limit_shannons=excluded.limit_shannons,
    authorized_at=case when excluded.limit_shannons>b.limit_shannons then excluded.authorized_at else b.authorized_at end
    where excluded.limit_shannons>=b.held+b.settled and excluded.limit_shannons>=b.limit_shannons;
  if not found then return jsonb_build_object('error','budget_rejected'); end if;
  return public.market_learning_budget();
end $$;

create function public.market_quote(course uuid, checkpoint uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p lessonlatch.programs; q lessonlatch.quotes; v lessonlatch.price_versions;
  learner uuid:=auth.uid(); receipt_credit bigint; code text; id_quote uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  perform pg_catalog.pg_advisory_xact_lock(7130718);
  if course is null or not lessonlatch.market_offer(learner,course) then return jsonb_build_object('error','testnet_offer_unavailable'); end if;
  if not lessonlatch.market_throttle(learner,'quote',20) then return jsonb_build_object('error','rate_limited'); end if;
  p:=lessonlatch.market_program();
  if p.id is null or not p.checkout_enabled or not exists(select from lessonlatch.market_control where payment_open)
    then return jsonb_build_object('error','checkout_paused'); end if;
  begin
    id_quote:=lessonlatch.create_quote(learner,p.id,course,checkpoint);
    update lessonlatch.quotes set market_budget_authorized_at=(
      select b.authorized_at from lessonlatch.budgets b where b.program_id=p.id and b.learner_id=learner)
    where id=id_quote returning * into strict q;
  exception when raise_exception then
    get stacked diagnostics code=message_text;
    if code='No unowned paid coverage' then return jsonb_build_object('error','already_owned'); end if;
    raise;
  end;
  select * into strict v from lessonlatch.price_versions where id=q.price_version_id;
  select coalesce(sum(r.reference_cents),0) into receipt_credit from lessonlatch.receipts r
    join lessonlatch.intents i on i.id=r.intent_id where r.learner_id=learner and r.course_id=course
      and i.program_id=p.id and r.price_version_id=v.id;
  return jsonb_build_object('quoteId',q.id,'courseId',course,'catalogVersionId',v.id,
    'uncoveredCheckpointIds',q.coverage,'referencePriceCents',q.reference_cents::text,
    'principalShannons',q.principal::text,'feeCapShannons',q.fee_cap::text,
    'maxDebitShannons',(q.principal+q.fee_cap)::text,'expiresAt',q.expires_at,'mode','pudge',
    'kind',case when checkpoint is not null then 'checkpoint' when q.principal=v.full_shannons then 'full_course' else 'upgrade' end,
    'referenceFullCents',v.full_cents::text,'referenceCreditCents',receipt_credit::text);
end $$;

create function lessonlatch.market_purchase(learner uuid, purchase uuid) returns jsonb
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
  where i.id=purchase and i.learner_id=learner and i.program_id=(lessonlatch.market_program()).id;
$$;

create function public.market_confirm(quote uuid, request_key uuid, accepted boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p lessonlatch.programs; q lessonlatch.quotes; b lessonlatch.budgets; existing lessonlatch.intents;
  learner uuid:=auth.uid(); result uuid; required bigint; observed bigint;
begin
  if not lessonlatch.market_active(learner) or accepted is distinct from true or request_key is null
    then return jsonb_build_object('error','invalid_confirmation'); end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  perform pg_catalog.pg_advisory_xact_lock(7130718);
  p:=lessonlatch.market_program();
  select * into q from lessonlatch.quotes x where x.id=quote and x.learner_id=learner and x.program_id=p.id;
  if q.id is null then return jsonb_build_object('error','quote_stale'); end if;
  select * into existing from lessonlatch.intents i where i.learner_id=learner and i.idempotency_key=request_key::text;
  if existing.id is not null then
    if existing.quote_id<>q.id then return jsonb_build_object('error','request_key_conflict'); end if;
    return lessonlatch.market_purchase(learner,existing.id);
  end if;
  if not lessonlatch.market_throttle(learner,'confirm',10) then return jsonb_build_object('error','rate_limited'); end if;
  if not p.checkout_enabled or not exists(select from lessonlatch.market_control where payment_open)
    then return jsonb_build_object('error','checkout_paused'); end if;
  if not lessonlatch.market_offer(learner,q.course_id) then return jsonb_build_object('error','testnet_offer_unavailable'); end if;
  if q.expires_at<=clock_timestamp() or q.fee_cap<>p.fee_cap or exists(
    select from lessonlatch.entitlements e where e.learner_id=learner and e.checkpoint_id=any(q.coverage))
    then return jsonb_build_object('error','quote_stale'); end if;
  if exists(select from lessonlatch.intents i where i.learner_id=learner and i.course_id=q.course_id and i.status='pending')
    then return jsonb_build_object('error','coverage_busy'); end if;
  select max(r.local_shannons) into observed from lessonlatch.market_worker_readiness r join lessonlatch.workers w
    on w.id=r.worker_id where w.program_id=p.id and w.enabled
    and r.observed_at>clock_timestamp()-interval '15 seconds';
  if observed is null then return jsonb_build_object('error','worker_unavailable'); end if;
  required:=q.principal+q.fee_cap;
  if observed<p.liquidity_floor+p.global_held+required then return jsonb_build_object('error','liquidity_unavailable'); end if;
  select * into b from lessonlatch.budgets x where x.learner_id=learner and x.program_id=p.id for update;
  if b.learner_id is null or least(b.limit_shannons,50000000)-b.held-b.settled<required then
    return jsonb_build_object('error','budget_exceeded'); end if;
  if q.market_budget_authorized_at is distinct from b.authorized_at
    then return jsonb_build_object('error','quote_stale'); end if;
  if required>p.global_cap-p.global_held-p.global_settled or not lessonlatch.pudge_room(required)
    then return jsonb_build_object('error','global_limit'); end if;
  insert into lessonlatch.intents(quote_id,learner_id,program_id,course_id,idempotency_key)
    values(q.id,learner,p.id,q.course_id,request_key::text) returning id into result;
  update lessonlatch.budgets set held=held+required where learner_id=learner and program_id=p.id;
  update lessonlatch.programs set global_held=global_held+required where id=p.id;
  insert into lessonlatch.reservations values(result,q.principal,q.fee_cap);
  insert into lessonlatch.attempts(intent_id,merchant_identity,payer_identity,genesis)
    values(result,p.merchant_identity,p.payer_identity,p.genesis);
  insert into lessonlatch.jobs(intent_id) values(result);
  return lessonlatch.market_purchase(learner,result);
end $$;

create function public.market_purchase_status(purchase uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select lessonlatch.market_purchase(auth.uid(),i.id) from lessonlatch.intents i
  where i.id=purchase and i.learner_id=auth.uid() and i.program_id=(lessonlatch.market_program()).id
    and lessonlatch.market_active(auth.uid())
$$;
create function public.market_checkout_available(course uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select lessonlatch.market_offer(auth.uid(),course) and exists(
    select from lessonlatch.market_control m join lessonlatch.programs p on p.id=m.program_id
    where m.payment_open and p.checkout_enabled and p.id=(lessonlatch.market_program()).id
      and exists(select from lessonlatch.market_worker_readiness r join lessonlatch.workers w on w.id=r.worker_id
        where w.program_id=p.id and w.enabled and r.observed_at between now()-interval '15 seconds' and now()
          and r.local_shannons>p.global_held+p.liquidity_floor))
$$;

revoke execute on function lessonlatch.market_throttle(uuid,text,int),lessonlatch.market_program(),
  lessonlatch.market_offer(uuid,uuid),lessonlatch.market_purchase(uuid,uuid),public.market_learning_budget(),public.market_authorize_budget(bigint,boolean),
  public.market_quote(uuid,uuid),public.market_confirm(uuid,uuid,boolean),public.market_purchase_status(uuid),
  public.market_checkout_available(uuid) from public,anon,authenticated;
grant execute on function public.market_learning_budget(),public.market_authorize_budget(bigint,boolean),
  public.market_quote(uuid,uuid),public.market_confirm(uuid,uuid,boolean),public.market_purchase_status(uuid),
  public.market_checkout_available(uuid) to authenticated;

create function public.market_receipt(receipt uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'receiptId',r.intent_id,'purchaseId',r.intent_id,'courseId',r.course_id,
    'title',c.title,'settledAt',r.merchant_paid_at,
    'kind',case when q.target_checkpoint is not null then 'checkpoint'
      when r.reference_cents=v.full_cents and r.principal=v.full_shannons then 'full_course' else 'upgrade' end,
    'mode',case when r.genesis='simulation-network' then 'simulation' else 'pudge' end,'currency','Fibt','paymentHash',r.payment_hash,
    'referencePriceCents',r.reference_cents::text,'principalShannons',r.principal::text,
    'feeState',case when r.payer_fee is null then 'pending' else 'final' end,'feeShannons',r.payer_fee::text,
    'commissionReferenceCents',r.commission_cents::text,'commissionShannons',r.commission_shannons::text)
  from lessonlatch.receipts r
  join lessonlatch.intents i on i.id=r.intent_id
  join lessonlatch.quotes q on q.id=i.quote_id
  join lessonlatch.price_versions v on v.id=r.price_version_id
  join lessonlatch.courses c on c.id=r.course_id
  where r.intent_id=receipt and r.learner_id=(select auth.uid()) and i.program_id=(lessonlatch.market_program()).id and lessonlatch.market_active(auth.uid());
$$;

create function public.market_purchase_activity() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(x.view order by x.confirmed_at desc,x.id desc),'[]'::jsonb)
  from (
    select i.id,i.confirmed_at,lessonlatch.market_purchase(i.learner_id,i.id)||jsonb_build_object(
      'title',c.title,'slug',c.slug,'checkpointId',q.target_checkpoint,'item',coalesce(k.title,c.title)) as view
    from lessonlatch.intents i join lessonlatch.quotes q on q.id=i.quote_id
    join lessonlatch.courses c on c.id=i.course_id
    left join lessonlatch.checkpoints k on k.id=q.target_checkpoint
    where i.learner_id=auth.uid() and i.program_id=(lessonlatch.market_program()).id
      and lessonlatch.market_active(auth.uid())
    order by (i.status='pending') desc,i.confirmed_at desc,i.id desc limit 100
  ) x;
$$;
revoke execute on function public.market_receipt(uuid),public.market_purchase_activity() from public,anon,authenticated;
grant execute on function public.market_receipt(uuid),public.market_purchase_activity() to authenticated;
