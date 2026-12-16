-- This fixture follows the existing fixed-price tests in a disposable database.
-- Use the earlier settled worker fixture and retire its unexecuted price-only order.
update lessonlatch.intents set status='closed_unpaid'
where learner_id='70000000-0000-4000-8000-000000000004' and status='pending';
delete from lessonlatch.market_qa_window;
insert into lessonlatch.market_qa_window(program_id,learner_id,course_id,price_version_id,checkpoint_id,closes_at,intent_id)
select i.program_id,i.learner_id,i.course_id,r.price_version_id,e.checkpoint_id,clock_timestamp()-interval '1 minute',i.id
from lessonlatch.receipts r join lessonlatch.intents i on i.id=r.intent_id
join lessonlatch.entitlements e on e.receipt_id=r.intent_id
where i.learner_id='70000000-0000-4000-8000-000000000004' and r.reference_cents=200;
insert into lessonlatch.market_qa_window(program_id,learner_id,course_id,price_version_id,checkpoint_id,closes_at,upgrade)
select w.program_id,w.learner_id,w.course_id,w.price_version_id,p.checkpoint_id,clock_timestamp()+interval '2 minutes',true
from lessonlatch.market_qa_window w
join lessonlatch.checkpoint_prices p on p.price_version_id=w.price_version_id and p.shannons=3000000;
create temp table upgrade_scope as select course_id,checkpoint_id from lessonlatch.market_qa_window where upgrade;
grant select on upgrade_scope to authenticated;
update lessonlatch.market_worker_readiness set observed_at=clock_timestamp();
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000041',true);
do $$
begin
  if public.market_quote((select course_id from upgrade_scope))->>'error' is distinct from 'testnet_offer_unavailable'
    then raise exception 'Wrong learner could quote an upgrade'; end if;
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000004',true);
do $$
declare s upgrade_scope; q jsonb; attempt jsonb; request uuid:=gen_random_uuid();
begin
  select * into strict s from upgrade_scope;
  if public.market_quote(s.course_id,s.checkpoint_id)->>'error' is distinct from 'testnet_offer_unavailable'
    then raise exception 'Direct checkpoint allowed in the upgrade slot'; end if;
  q:=public.market_quote(s.course_id);
  if q->>'kind' is distinct from 'upgrade' or q->>'referenceCreditCents' is distinct from '200'
    or q->>'referencePriceCents' is distinct from '300' or q->>'maxDebitShannons' is distinct from '3001000'
    then raise exception 'Upgrade quote failed: %',q; end if;
  attempt:=public.market_confirm((q->>'quoteId')::uuid,request,true);
  if attempt->>'status' is distinct from 'pending'
    or public.market_confirm((q->>'quoteId')::uuid,request,true) is distinct from attempt
    or public.market_quote(s.course_id)->>'error' is distinct from 'testnet_offer_unavailable'
    then raise exception 'Upgrade consumption or replay failed: %',attempt; end if;
end $$;
reset role;
do $$
begin
  if (select count(distinct intent_id) from lessonlatch.market_qa_window)<>2
    or not exists(select from lessonlatch.market_qa_window w join lessonlatch.reservations r on r.intent_id=w.intent_id
      where w.upgrade and r.principal_held=3000000 and r.fee_held=1000)
    or not exists(select from lessonlatch.market_qa_window w join lessonlatch.receipts r on r.intent_id=w.intent_id
      where not w.upgrade and r.reference_cents=200)
    then raise exception 'Original receipt or upgrade hold verification failed'; end if;
end $$;
