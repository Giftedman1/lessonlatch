-- Learner-facing read models. They depend on settled receipts and entitlements, not a live payer.
create or replace function public.my_learning_library() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'courseId',c.id,
    'title',c.title,
    'catalogVersionId',v.id,'fullCents',v.full_cents::text,'fullShannons',v.full_shannons::text,
    'referenceCreditCents',coalesce((select sum(r.reference_cents)::text from lessonlatch.receipts r
      where r.learner_id=p.learner_id and r.course_id=c.id and r.price_version_id=v.id),'0'),
    'settlementCreditShannons',coalesce((select sum(r.principal)::text from lessonlatch.receipts r
      where r.learner_id=p.learner_id and r.course_id=c.id and r.price_version_id=v.id),'0'),
    'fullCoverage',not exists(
      select 1 from lessonlatch.checkpoint_prices cp where cp.price_version_id=v.id and not exists(
        select 1 from lessonlatch.entitlements e where e.learner_id=p.learner_id and e.checkpoint_id=cp.checkpoint_id)),
    'checkpoints',coalesce((select jsonb_agg(jsonb_build_object(
        'id',k.id,'title',k.title,
        'assetIds',coalesce((select jsonb_agg(a.id order by a.id) from lessonlatch.assets a
          where a.checkpoint_id=k.id and a.published),'[]'::jsonb))
      order by k.ordinal) from lessonlatch.entitlements e join lessonlatch.checkpoints k on k.id=e.checkpoint_id
      where e.learner_id=p.learner_id and e.course_id=c.id),'[]'::jsonb),
    'receipts',coalesce((select jsonb_agg(r.intent_id order by r.merchant_paid_at,r.intent_id)
      from lessonlatch.receipts r where r.learner_id=p.learner_id and r.course_id=c.id),'[]'::jsonb)
  ) order by c.slug),'[]'::jsonb)
  from lessonlatch.learner_price_versions p
  join lessonlatch.courses c on c.id=p.course_id
  join lessonlatch.price_versions v on v.id=p.price_version_id
  where p.learner_id=(select auth.uid()) and exists (select 1 from lessonlatch.entitlements e
    where e.learner_id=p.learner_id and e.course_id=c.id);
$$;

create or replace function public.my_educator_earnings() returns jsonb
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
    from lessonlatch.receipts r join lessonlatch.intents i on i.id=r.intent_id join lessonlatch.quotes q on q.id=i.quote_id join lessonlatch.price_versions v on v.id=r.price_version_id where r.educator_id=educator and r.genesis='simulation-network');
end $$;

-- Owner-scoped checkout recovery and purchase history. No wallet or evidence fields.
create function public.my_purchase_activity() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(x.view order by x.confirmed_at desc,x.id desc),'[]'::jsonb) from (
    select i.id,i.confirmed_at,
      lessonlatch.sim_purchase(i.learner_id,i.id) || jsonb_build_object(
        'title',c.title,'slug',c.slug,'checkpointId',q.target_checkpoint,
        'item',coalesce(k.title,c.title)) as view
    from lessonlatch.intents i
    join lessonlatch.quotes q on q.id=i.quote_id
    join lessonlatch.courses c on c.id=i.course_id
    left join lessonlatch.checkpoints k on k.id=q.target_checkpoint
    where i.learner_id=(select auth.uid()) and i.program_id=(lessonlatch.sim_program()).id
    order by (i.status='pending') desc,i.confirmed_at desc,i.id desc limit 100
  ) x;
$$;
revoke execute on function public.my_purchase_activity() from public,anon,authenticated;
grant execute on function public.my_purchase_activity() to authenticated;
