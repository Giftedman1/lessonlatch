-- Single-use hosted acceptance scope. An empty table keeps marketplace offers closed.
create table lessonlatch.market_qa_window (
  singleton boolean primary key default true check (singleton),
  program_id uuid not null references lessonlatch.programs,
  learner_id uuid not null references auth.users,
  course_id uuid not null references lessonlatch.courses,
  price_version_id uuid not null,
  checkpoint_id uuid not null,
  closes_at timestamptz not null,
  intent_id uuid unique references lessonlatch.intents deferrable initially deferred,
  foreign key (price_version_id, course_id)
    references lessonlatch.price_versions(id, course_id),
  foreign key (checkpoint_id, course_id)
    references lessonlatch.checkpoints(id, course_id)
);
alter table lessonlatch.market_qa_window enable row level security;
revoke all on lessonlatch.market_qa_window from public, anon, authenticated,
  lessonlatch_app, lessonlatch_market_worker, lessonlatch_market_gateway,
  lessonlatch_market_payer_gateway, lessonlatch_market_merchant_gateway;

create or replace function lessonlatch.market_offer(learner uuid, course uuid)
returns boolean language sql stable set search_path='' as $$
  select lessonlatch.market_active(learner) and exists (
    select from lessonlatch.market_qa_window w
    join lessonlatch.market_control m on m.program_id=w.program_id and m.payment_open
    join lessonlatch.courses c on c.id=w.course_id
    join lessonlatch.educators e on e.id=c.educator_id
    join lessonlatch.market_releases r on r.course_id=c.id
    join lessonlatch.price_versions v on v.id=w.price_version_id and v.published
    where w.learner_id=learner and w.course_id=course
      and w.closes_at>statement_timestamp()
      and c.published and not r.sales_suspended
      and e.auth_user_id is distinct from learner
  )
$$;

alter function public.market_quote(uuid,uuid) set schema lessonlatch;
alter function lessonlatch.market_quote(uuid,uuid) rename to market_quote_unscoped;
revoke execute on function lessonlatch.market_quote_unscoped(uuid,uuid)
  from public, anon, authenticated, lessonlatch_app;
create function public.market_quote(course uuid, checkpoint uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  -- Serialize the scope check with market_confirm, including the one-use fence.
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  perform pg_catalog.pg_advisory_xact_lock(7130718);
  if not exists (
    select from lessonlatch.market_qa_window w
    where w.learner_id=auth.uid() and w.course_id=course
      and w.checkpoint_id=checkpoint and w.intent_id is null
      and w.closes_at>clock_timestamp()
  ) then return jsonb_build_object('error','testnet_offer_unavailable'); end if;
  return lessonlatch.market_quote_unscoped(course,checkpoint);
end $$;
revoke execute on function public.market_quote(uuid,uuid) from public, anon, authenticated;
grant execute on function public.market_quote(uuid,uuid) to authenticated;

create or replace function public.market_checkout_available(course uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select lessonlatch.market_offer(auth.uid(),course) and exists (
    select from lessonlatch.market_qa_window w
    join lessonlatch.programs p on p.id=w.program_id
    where w.course_id=course and w.learner_id=auth.uid() and w.intent_id is null
      and p.checkout_enabled and p.id=(lessonlatch.market_program()).id
      and exists(select from lessonlatch.market_worker_readiness r join lessonlatch.workers worker on worker.id=r.worker_id
        where worker.program_id=p.id and worker.enabled and r.observed_at between now()-interval '15 seconds' and now()
          and r.local_shannons>p.global_held+p.liquidity_floor))
$$;

create or replace function lessonlatch.market_admission() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select from lessonlatch.market_releases r where r.course_id=new.course_id)
    or exists(select from lessonlatch.market_control m where m.program_id=new.program_id) then
    perform pg_catalog.pg_advisory_xact_lock(7130718);
    if (lessonlatch.market_program()).id is distinct from new.program_id
      or not exists(select from lessonlatch.programs p where p.id=new.program_id and p.checkout_enabled)
      or not lessonlatch.market_offer(new.learner_id,new.course_id) then
      raise exception 'Marketplace checkout is closed' using errcode='42501';
    end if;
    if tg_table_name='quotes' then
      if exists (
        select from lessonlatch.market_qa_window w
        where w.intent_id is null and w.closes_at>clock_timestamp()
          and w.program_id=new.program_id and w.learner_id=new.learner_id and w.course_id=new.course_id
          and w.price_version_id=new.price_version_id and w.checkpoint_id=new.target_checkpoint
          and new.coverage=array[w.checkpoint_id] and new.reference_cents=200
          and new.principal=2000000 and new.fee_cap between 0 and 1000
      ) then return new; end if;
      raise exception 'Marketplace QA quote is unavailable' using errcode='42501';
    end if;
    update lessonlatch.market_qa_window w set intent_id=new.id
      from lessonlatch.quotes q
      where w.intent_id is null and w.closes_at>clock_timestamp()
        and w.program_id=new.program_id and w.learner_id=new.learner_id and w.course_id=new.course_id
        and q.id=new.quote_id and q.program_id=w.program_id and q.learner_id=w.learner_id
        and q.course_id=w.course_id and q.price_version_id=w.price_version_id
        and q.target_checkpoint=w.checkpoint_id and q.coverage=array[w.checkpoint_id]
        and q.market_purchase_only and q.expires_at>clock_timestamp()
        and q.reference_cents=200 and q.principal=2000000 and q.fee_cap between 0 and 1000;
    if not found then
      raise exception 'Marketplace QA purchase is unavailable' using errcode='42501';
    end if;
  end if;
  return new;
end $$;
