-- Disposable authorization and accounting fixtures. No worker or Fiber RPC is invoked.
do $$
declare p uuid;
begin
  select program_id into p from lessonlatch.market_control;
  update lessonlatch.programs set name='Marketplace sponsored Pudge',
    genesis='0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606' where id=p;
  update lessonlatch.market_control set payment_open=true;
end $$;
insert into auth.users(id,email) values ('70000000-0000-4000-8000-000000000004','new-buyer@example.invalid');
create temporary table phase7e_fixture as
select c.id as authored, (select id from lessonlatch.checkpoints k where k.course_id=c.id and not k.is_preview order by k.ordinal limit 1) as paid,
  '20000000-0000-4000-8000-000000000001'::uuid as bundled
from lessonlatch.courses c where c.slug='fiction-workshop';
grant select on phase7e_fixture to authenticated;
create temporary table phase7e_quote (id uuid primary key, request_key uuid not null);
grant all on phase7e_quote to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);
do $$
begin
  if public.market_quote((select authored from phase7e_fixture))->>'error' is distinct from 'testnet_offer_unavailable'
    then raise exception 'Unavailable authored offer admitted'; end if;
end $$;
reset role;
update lessonlatch.courses set published=true where slug='fiction-workshop';
update lessonlatch.market_releases set sales_suspended=false where course_id=(select authored from phase7e_fixture);

set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);
do $$
begin
  if public.market_quote((select authored from phase7e_fixture))->>'error' is distinct from 'testnet_offer_unavailable'
    then raise exception 'Educator self-purchase admitted'; end if;
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000002',true);
do $$
begin
  if public.market_quote((select authored from phase7e_fixture))->>'error' is distinct from 'testnet_offer_unavailable'
    then raise exception 'Suspended buyer admitted'; end if;
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000004',true);
do $$
declare offer jsonb; q uuid; k uuid:=gen_random_uuid();
begin
  if public.market_authorize_budget(15000000,false)->>'error' is distinct from 'budget_rejected'
   or public.market_authorize_budget(50000001,true)->>'error' is distinct from 'budget_rejected'
   then raise exception 'Budget bypass'; end if;
  if public.market_authorize_budget(2000000,true)->>'available' is distinct from '2000000'
   then raise exception 'Explicit initial authorization failed'; end if;
  offer:=public.market_quote((select authored from phase7e_fixture),(select paid from phase7e_fixture));
  if offer->>'principalShannons' is distinct from '2000000'
   or offer->>'maxDebitShannons' is distinct from '2001000'
   then raise exception 'Incorrect authored fee-inclusive quote: %',offer; end if;
  q:=(offer->>'quoteId')::uuid;
  insert into phase7e_quote values(q,k);
  if public.market_confirm(q,k,false)->>'error' is distinct from 'invalid_confirmation'
   or public.market_confirm(q,k,true)->>'error' is distinct from 'worker_unavailable'
   then raise exception 'Confirmation or worker readiness bypass'; end if;
  if not public.record_market_lesson('30000000-0000-4000-8000-000000000001','case',true)
    then raise exception 'Bundled progress write failed'; end if;
  if public.market_lesson_progress()->0->>'completed' is distinct from 'true'
    then raise exception 'Bundled progress read failed: %',public.market_lesson_progress(); end if;
  begin
    perform public.record_market_lesson((select paid from phase7e_fixture),'lesson-1',true);
    raise exception 'Locked lesson marked complete';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

insert into lessonlatch.workers(id,program_id,enabled)
select '70000000-0000-4000-8000-000000000006',program_id,true from lessonlatch.market_control;
insert into lessonlatch.market_worker_readiness values('70000000-0000-4000-8000-000000000006',clock_timestamp(),0);

set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000004',true);
do $$
begin
  if public.market_confirm((select id from phase7e_quote),(select request_key from phase7e_quote),true)->>'error'
    is distinct from 'liquidity_unavailable' then raise exception 'Liquidity bypass'; end if;
end $$;
reset role;
update lessonlatch.market_worker_readiness set local_shannons=10000000000,observed_at=clock_timestamp();
update lessonlatch.learner_profiles set suspended_at=null where auth_user_id='70000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000002',true);
do $$
declare offer jsonb;
begin
  offer:=public.market_quote((select authored from phase7e_fixture));
  if offer->>'kind' is distinct from 'upgrade'
    or offer->>'principalShannons' is distinct from '3000000'
    or offer->>'referenceCreditCents' is distinct from '200'
    or (offer->'uncoveredCheckpointIds') ? (select paid::text from phase7e_fixture)
    then raise exception 'Authored Learn-to-Own coverage or credit wrong: %',offer; end if;
end $$;
reset role;
update lessonlatch.courses set published=false where slug='fiction-workshop';
set local role authenticated;
do $$
begin
  perform public.record_market_lesson((select paid from phase7e_fixture),'lesson-1',true);
  if public.market_lesson_progress()->0->>'href' not like '/courses/fiction-workshop/learn/%#lesson-1'
    then raise exception 'Delisted purchased lesson could not resume'; end if;
end $$;
reset role;
update lessonlatch.courses set published=true where slug='fiction-workshop';
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000004',true);
set local role authenticated;
do $$
declare q uuid; k uuid; first_result jsonb;
begin
  select id,request_key into q,k from phase7e_quote;
  if public.market_confirm(q,k,true)->>'error' is distinct from 'budget_exceeded'
    then raise exception 'Fee-free budget incorrectly admitted'; end if;
  if public.market_authorize_budget(15000000,true)->>'available' is distinct from '15000000'
    then raise exception 'Budget increase failed'; end if;
  if public.market_authorize_budget(3000000,true)->>'error' is distinct from 'budget_rejected'
    then raise exception 'Budget decrease accepted'; end if;
  if public.market_confirm(q,k,true)->>'error' is distinct from 'quote_stale'
    then raise exception 'Pre-authorization quote was not invalidated'; end if;
  q:=(public.market_quote((select authored from phase7e_fixture),(select paid from phase7e_fixture))->>'quoteId')::uuid;
  update phase7e_quote set id=q;
  first_result:=public.market_confirm(q,k,true);
  if first_result->>'status' is distinct from 'pending' or
    public.market_confirm(q,k,true) is distinct from first_result or
    public.market_confirm(q,gen_random_uuid(),true)->>'error' is distinct from 'coverage_busy'
    then raise exception 'Reservation or duplicate confirmation failed: %',first_result; end if;
  if public.market_learning_budget()->>'held' is distinct from '2001000'
    then raise exception 'Incorrect reservation'; end if;
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);
do $$
begin
  if public.market_lesson_progress()<>'[]'::jsonb
    or public.market_confirm((select id from phase7e_quote),(select request_key from phase7e_quote),true)->>'error'
    is distinct from 'quote_stale' then raise exception 'Cross-account data exposed'; end if;
end $$;
reset role;
do $$
begin
  if not exists (select from lessonlatch.reservations r join lessonlatch.intents i on i.id=r.intent_id
    where i.quote_id=(select id from phase7e_quote) and r.principal_held=2000000 and r.fee_held=1000)
    or exists(select from lessonlatch.permits)
    then raise exception 'Missing reservation or unexpected payment permit'; end if;
  if has_function_privilege('anon','public.record_market_lesson(uuid,text,boolean)','execute')
   or has_function_privilege('anon','public.market_confirm(uuid,uuid,boolean)','execute')
   or has_table_privilege('authenticated','lessonlatch.market_worker_readiness','insert')
   then raise exception 'Unexpected sensitive grant'; end if;
end $$;
