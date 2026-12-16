-- This flag is service-controlled and closed by default. The existing atomic
-- per-learner and shared Pudge ledgers still authorize every actual purchase.
alter table lessonlatch.market_control add column public_checkout_until timestamptz;

create function lessonlatch.market_public_window() returns boolean
language sql volatile set search_path='' as $$
  select exists (
    select from lessonlatch.market_control m join lessonlatch.programs p on p.id=m.program_id
    where m.payment_open and m.public_checkout_until>clock_timestamp() and p.checkout_enabled
      and p.id=(lessonlatch.market_program()).id and p.fee_cap<=1000 and p.global_cap=1000000000
  )
$$;

create function lessonlatch.market_public_offer(learner uuid, course uuid) returns boolean
language sql volatile set search_path='' as $$
  select lessonlatch.market_public_window() and lessonlatch.market_active(learner)
    and not exists(select from lessonlatch.market_admins a where a.user_id=learner)
    and exists (
      select from lessonlatch.courses c join lessonlatch.educators e on e.id=c.educator_id
      left join lessonlatch.market_releases r on r.course_id=c.id
      where c.id=course and c.published and not coalesce(r.sales_suspended,false)
        and c.slug not like 'qa-%' and e.auth_user_id is distinct from learner
        and (r.course_id is not null or exists(select from lessonlatch.bundled_lesson_identity b where b.course_id=c.id))
        and exists(select from lessonlatch.price_versions v where v.course_id=c.id and v.published)
    )
$$;
revoke execute on function lessonlatch.market_public_window(),lessonlatch.market_public_offer(uuid,uuid)
  from public,anon,authenticated,lessonlatch_app,lessonlatch_market_worker,lessonlatch_market_gateway,
  lessonlatch_market_payer_gateway,lessonlatch_market_merchant_gateway;

alter function lessonlatch.market_offer(uuid,uuid) rename to market_qa_offer;
create function lessonlatch.market_offer(learner uuid, course uuid) returns boolean
language sql volatile set search_path='' as $$
  select case when lessonlatch.market_public_window() then lessonlatch.market_public_offer(learner,course)
    else lessonlatch.market_qa_offer(learner,course) end
$$;
revoke execute on function lessonlatch.market_offer(uuid,uuid) from public,anon,authenticated;

alter function public.market_quote(uuid,uuid) set schema lessonlatch;
alter function lessonlatch.market_quote(uuid,uuid) rename to market_quote_qa;
revoke execute on function lessonlatch.market_quote_qa(uuid,uuid) from public,anon,authenticated,lessonlatch_app;
create function public.market_quote(course uuid, checkpoint uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  perform pg_catalog.pg_advisory_xact_lock(7130718);
  if lessonlatch.market_public_window() then
    if not lessonlatch.market_public_offer(auth.uid(),course)
      then return jsonb_build_object('error','testnet_offer_unavailable'); end if;
    return lessonlatch.market_quote_unscoped(course,checkpoint);
  end if;
  return lessonlatch.market_quote_qa(course,checkpoint);
end $$;
revoke execute on function public.market_quote(uuid,uuid) from public,anon,authenticated;
grant execute on function public.market_quote(uuid,uuid) to authenticated;

create or replace function public.market_checkout_available(course uuid)
returns boolean language sql volatile security definer set search_path='' as $$
  select lessonlatch.market_offer(auth.uid(),course) and exists (
    select from lessonlatch.market_control m join lessonlatch.programs p on p.id=m.program_id
    where m.payment_open and p.checkout_enabled and p.id=(lessonlatch.market_program()).id
      and (lessonlatch.market_public_window() or exists (
        select from lessonlatch.market_qa_window w where w.program_id=p.id and w.course_id=course
          and w.learner_id=auth.uid() and w.intent_id is null and w.closes_at>statement_timestamp()
      ))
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
    if lessonlatch.market_public_window() then
      if tg_table_name='intents' and not exists (
        select from lessonlatch.budgets b
        where b.learner_id=new.learner_id and b.program_id=new.program_id
          and b.limit_shannons<=15000000
      ) then raise exception 'Invalid sponsored allowance' using errcode='42501'; end if;
      return new;
    end if;
    if tg_table_name='quotes' then
      if exists (
        select from lessonlatch.market_qa_window w
        where w.intent_id is null and w.closes_at>clock_timestamp()
          and w.program_id=new.program_id and w.learner_id=new.learner_id and w.course_id=new.course_id
          and w.price_version_id=new.price_version_id and new.coverage=array[w.checkpoint_id]
          and new.target_checkpoint is not distinct from (case when not w.upgrade then w.checkpoint_id end)
          and new.reference_cents=(case when w.upgrade then 300 else 200 end)
          and new.principal=(case when w.upgrade then 3000000 else 2000000 end)
          and new.fee_cap between 0 and 1000 and lessonlatch.market_qa_credit(w)
      ) then return new; end if;
      raise exception 'Marketplace QA quote is unavailable' using errcode='42501';
    end if;
    update lessonlatch.market_qa_window w set intent_id=new.id
      from lessonlatch.quotes q
      where w.intent_id is null and w.closes_at>clock_timestamp()
        and w.program_id=new.program_id and w.learner_id=new.learner_id and w.course_id=new.course_id
        and q.id=new.quote_id and q.program_id=w.program_id and q.learner_id=w.learner_id
        and q.course_id=w.course_id and q.price_version_id=w.price_version_id
        and q.target_checkpoint is not distinct from (case when not w.upgrade then w.checkpoint_id end)
        and q.coverage=array[w.checkpoint_id] and q.market_purchase_only and q.expires_at>clock_timestamp()
        and q.reference_cents=(case when w.upgrade then 300 else 200 end)
        and q.principal=(case when w.upgrade then 3000000 else 2000000 end)
        and q.fee_cap between 0 and 1000 and lessonlatch.market_qa_credit(w);
    if not found then
      raise exception 'Marketplace QA purchase is unavailable' using errcode='42501';
    end if;
  end if;
  return new;
end $$;
