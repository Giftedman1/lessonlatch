-- The preceding concurrency fixture intentionally occupied the entire shared cap.
update lessonlatch.programs set global_settled=0 where name='Prior exposure fixture';
insert into auth.users(id,email) values
  ('70000000-0000-4000-8000-000000000041','qa-window@example.invalid'),
  ('70000000-0000-4000-8000-000000000042','qa-other@example.invalid');

insert into lessonlatch.market_qa_window(program_id, learner_id, course_id, price_version_id, checkpoint_id, closes_at)
select m.program_id, '70000000-0000-4000-8000-000000000041', c.id, v.id, p.checkpoint_id,
  clock_timestamp()+interval '2 minutes'
from lessonlatch.market_control m
join lessonlatch.courses c on c.slug='fiction-workshop'
join lessonlatch.price_versions v on v.course_id=c.id and v.published
join lessonlatch.checkpoint_prices p on p.price_version_id=v.id and p.shannons=2000000;
create temp table scope as select course_id,checkpoint_id from lessonlatch.market_qa_window;
grant select on scope to authenticated;
create temp table requests (kind text primary key, quote uuid, request uuid, purchase uuid);
grant all on requests to authenticated;

do $$
begin
  if (select count(*) from scope)<>1
    or has_table_privilege('authenticated','lessonlatch.market_qa_window','select')
    or has_table_privilege('lessonlatch_market_worker','lessonlatch.market_qa_window','update')
    or has_function_privilege('authenticated','lessonlatch.market_quote_unscoped(uuid,uuid)','execute')
    or has_function_privilege('anon','public.market_quote(uuid,uuid)','execute')
    then raise exception 'Scope or permissions incorrect'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000042',true);
do $$
declare s scope;
begin
  select * into strict s from scope;
  if public.market_checkout_available(s.course_id)
    or public.market_quote(s.course_id,s.checkpoint_id)->>'error' is distinct from 'testnet_offer_unavailable'
    then raise exception 'Unauthorized learner could quote'; end if;
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000041',true);
do $$
declare s scope; q jsonb;
begin
  select * into strict s from scope;
  if public.market_quote(s.course_id)->>'error' is distinct from 'testnet_offer_unavailable'
    or public.market_quote(gen_random_uuid(),s.checkpoint_id)->>'error' is distinct from 'testnet_offer_unavailable'
    or public.market_quote(s.course_id,gen_random_uuid())->>'error' is distinct from 'testnet_offer_unavailable'
    then raise exception 'Another course, checkpoint or bundle could quote'; end if;
  for n in 1..3 loop
    q:=public.market_quote(s.course_id,s.checkpoint_id);
    if q->>'maxDebitShannons' is distinct from '2001000' then
      raise exception 'Bounded quote failed: %',q;
    end if;
    insert into requests values(n::text,(q->>'quoteId')::uuid,gen_random_uuid(),null);
  end loop;
end $$;
reset role;
update lessonlatch.market_qa_window set closes_at=clock_timestamp()-interval '1 second';
set local role authenticated;
do $$
declare a requests;
begin
  select * into strict a from requests where kind='1';
  if public.market_confirm(a.quote,a.request,true)->>'error' is distinct from 'testnet_offer_unavailable'
    then raise exception 'Expired scope admitted checkout'; end if;
end $$;
reset role;
update lessonlatch.market_qa_window set closes_at=clock_timestamp()+interval '2 minutes';
update lessonlatch.quotes set principal=2000001 where id=(select quote from requests where kind='3');
update lessonlatch.market_worker_readiness set observed_at=clock_timestamp();
set local role authenticated;
do $$
declare a requests; b requests; bad requests; reply jsonb; rejected boolean:=false;
begin
  select * into strict a from requests where kind='1';
  select * into strict b from requests where kind='2';
  select * into strict bad from requests where kind='3';
  begin
    perform public.market_confirm(bad.quote,bad.request,true);
  exception when insufficient_privilege then rejected:=true;
  end;
  if not rejected then raise exception 'Altered quote admitted'; end if;
  reply:=public.market_confirm(a.quote,a.request,true);
  if reply->>'status' is distinct from 'pending' or public.market_confirm(a.quote,a.request,true) is distinct from reply
    then raise exception 'First confirmation or duplicate idempotency failed: %',reply; end if;
  update requests set purchase=(reply->>'purchaseId')::uuid where kind='1';
  if public.market_checkout_available((select course_id from scope))
    or public.market_quote((select course_id from scope),(select checkpoint_id from scope))->>'error'
      is distinct from 'testnet_offer_unavailable'
    or public.market_confirm(b.quote,b.request,true)->>'error' is distinct from 'coverage_busy'
    then raise exception 'Consumed scope permits a new charge'; end if;
end $$;
reset role;
do $$
declare w lessonlatch.market_qa_window;
begin
  select * into strict w from lessonlatch.market_qa_window;
  if w.intent_id is distinct from (select purchase from requests where kind='1')
    or (select count(*) from lessonlatch.intents where learner_id=w.learner_id)<>1
    or not exists(select from lessonlatch.reservations where intent_id=w.intent_id and principal_held=2000000 and fee_held=1000)
    or not lessonlatch.market_offer(w.learner_id,w.course_id)
    or exists(select from lessonlatch.receipts where intent_id=w.intent_id)
    then raise exception 'Consumption, worker access, or reservation incorrect'; end if;
end $$;
