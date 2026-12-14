-- Learner-facing read models. They depend on settled receipts and entitlements, not a live payer.
create function public.my_learning_library() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'courseId',c.id,
    'title',c.title,
    'catalogVersionId',v.id,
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

create function public.my_purchase_receipt(receipt uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'receiptId',r.intent_id,'purchaseId',r.intent_id,'courseId',r.course_id,
    'title',c.title,'settledAt',r.merchant_paid_at,
    'kind',case when q.target_checkpoint is not null then 'checkpoint'
      when r.reference_cents=v.full_cents and r.principal=v.full_shannons then 'full_course' else 'upgrade' end,
    'mode','simulation','currency','Fibt','paymentHash',r.payment_hash,
    'referencePriceCents',r.reference_cents::text,'principalShannons',r.principal::text,
    'feeState',case when r.payer_fee is null then 'pending' else 'final' end,'feeShannons',r.payer_fee::text,
    'commissionReferenceCents',r.commission_cents::text,'commissionShannons',r.commission_shannons::text)
  from lessonlatch.receipts r
  join lessonlatch.intents i on i.id=r.intent_id
  join lessonlatch.quotes q on q.id=i.quote_id
  join lessonlatch.price_versions v on v.id=r.price_version_id
  join lessonlatch.courses c on c.id=r.course_id
  where r.intent_id=receipt and r.learner_id=(select auth.uid()) and r.genesis='simulation-network';
$$;

revoke execute on function public.my_learning_library(),public.my_purchase_receipt(uuid)
from public, anon, authenticated;
grant execute on function public.my_learning_library(),public.my_purchase_receipt(uuid) to authenticated;

create function lessonlatch.sim_quote_details(learner uuid, course uuid, checkpoint uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare base jsonb; q lessonlatch.quotes; v lessonlatch.price_versions; cents bigint; shannons bigint;
begin
  base := lessonlatch.sim_quote(learner,course,checkpoint);
  if base is null then return null; end if;
  select * into strict q from lessonlatch.quotes where id=(base->>'quoteId')::uuid;
  select * into strict v from lessonlatch.price_versions where id=q.price_version_id;
  select coalesce(sum(r.reference_cents),0),coalesce(sum(r.principal),0) into cents,shannons
  from lessonlatch.receipts r where r.learner_id=learner and r.course_id=course and r.price_version_id=v.id;
  return base || jsonb_build_object(
    'kind',case when checkpoint is not null then 'checkpoint'
      when q.reference_cents=v.full_cents and q.principal=v.full_shannons then 'full_course' else 'upgrade' end,
    'referenceFullCents',v.full_cents::text,'referenceCreditCents',cents::text,
    'settlementCreditShannons',shannons::text);
end $$;
revoke execute on function lessonlatch.sim_quote_details(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function lessonlatch.sim_quote_details(uuid,uuid,uuid) to lessonlatch_app;
