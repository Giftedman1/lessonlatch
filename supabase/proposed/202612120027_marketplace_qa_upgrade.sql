-- Preserve the consumed checkpoint authorization. Allow at most one upgrade slot.
alter table lessonlatch.market_qa_window
  add column upgrade boolean not null default false,
  drop constraint market_qa_window_pkey,
  add primary key (singleton, upgrade);

create function lessonlatch.market_qa_credit(w lessonlatch.market_qa_window)
returns boolean language sql stable set search_path='' as $$
  select not w.upgrade or exists (
    select from lessonlatch.market_qa_window original
    join lessonlatch.receipts r on r.intent_id=original.intent_id
    join lessonlatch.entitlements e on e.receipt_id=r.intent_id and e.checkpoint_id=original.checkpoint_id
    where not original.upgrade and original.program_id=w.program_id and original.learner_id=w.learner_id
      and original.course_id=w.course_id and original.price_version_id=w.price_version_id
      and r.learner_id=w.learner_id and r.course_id=w.course_id and r.price_version_id=w.price_version_id
      and r.reference_cents=200 and r.principal=2000000 and original.checkpoint_id<>w.checkpoint_id
      and e.learner_id=w.learner_id and e.course_id=w.course_id
      and not exists (
        select from lessonlatch.entitlements extra where extra.course_id=w.course_id and extra.learner_id=w.learner_id
          and extra.checkpoint_id<>original.checkpoint_id
      )
  )
$$;
revoke execute on function lessonlatch.market_qa_credit(lessonlatch.market_qa_window)
  from public,anon,authenticated,lessonlatch_app,lessonlatch_market_worker;

create or replace function public.market_quote(course uuid, checkpoint uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  perform pg_catalog.pg_advisory_xact_lock(7130718);
  if not exists (
    select from lessonlatch.market_qa_window w
    where w.learner_id=auth.uid() and w.course_id=course and w.intent_id is null
      and w.closes_at>clock_timestamp() and lessonlatch.market_qa_credit(w)
      and checkpoint is not distinct from (case when not w.upgrade then w.checkpoint_id end)
  ) then return jsonb_build_object('error','testnet_offer_unavailable'); end if;
  return lessonlatch.market_quote_unscoped(course,checkpoint);
end $$;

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
