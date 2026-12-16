-- Sponsored marketplace checkout only. Existing orders, holds and limits are preserved.
alter table lessonlatch.quotes add column market_purchase_only boolean not null default false;

create or replace function public.market_quote(course uuid, checkpoint uuid default null) returns jsonb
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
    update lessonlatch.quotes set market_purchase_only=true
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

create or replace function public.market_confirm(quote uuid, request_key uuid, accepted boolean) returns jsonb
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
  if not q.market_purchase_only or q.expires_at<=clock_timestamp()
    or q.fee_cap<>p.fee_cap or not exists (
      select from lessonlatch.price_versions v where v.id=q.price_version_id and v.published
    ) or exists(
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
  if required>coalesce(least(b.limit_shannons,p.maximum_budget)-b.held-b.settled,
      least(p.maximum_budget,15000000)) then
    return jsonb_build_object('error','allowance_exceeded'); end if;
  if required>p.global_cap-p.global_held-p.global_settled or not lessonlatch.pudge_room(required)
    then return jsonb_build_object('error','global_limit'); end if;
  -- The timestamp is the ledger initialization time for new sponsored rows.
  -- Only accepted confirmation of this exact quote can initialize a row.
  if b.learner_id is null then
    insert into lessonlatch.budgets(learner_id,program_id,limit_shannons,authorized_at)
    values(learner,p.id,least(p.maximum_budget,15000000),clock_timestamp());
  end if;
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

revoke execute on function public.market_authorize_budget(bigint,boolean)
  from public,anon,authenticated;
