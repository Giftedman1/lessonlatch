-- Disposable proof. The merchant and payer observations below are fixtures, not Fiber evidence.
create temp table fixture_job(key text primary key, value text not null);
grant all on fixture_job to lessonlatch_market_worker,lessonlatch_market_merchant_gateway,lessonlatch_market_payer_gateway;
insert into fixture_job values ('worker','70000000-0000-4000-8000-000000000006'),
 ('instance','70000000-0000-4000-8000-000000000007'),
 ('replacement','70000000-0000-4000-8000-000000000008'),
 ('hash','0x'||repeat('c',64));
insert into fixture_job
select 'intent',i.id::text from lessonlatch.intents i join lessonlatch.market_control m on m.program_id=i.program_id
where i.learner_id='70000000-0000-4000-8000-000000000004' and i.status='pending';

set local role lessonlatch_market_worker;
do $$
declare w uuid:=(select value::uuid from fixture_job where key='worker');
  s uuid:=(select value::uuid from fixture_job where key='instance');
  i uuid:=(select value::uuid from fixture_job where key='intent');
  p text:='0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606';
  h text:=(select value from fixture_job where key='hash');
  job jsonb; f bigint;
begin
  if lessonlatch.market_worker_heartbeat(w,s,'wrong','test-payer','test-merchant','test-channel',10000000000)
    then raise exception 'Worker accepted wrong network'; end if;
  if not lessonlatch.market_worker_heartbeat(w,s,p,'test-payer','test-merchant','test-channel',10000000000)
    then raise exception 'Scoped worker did not bind'; end if;
  if lessonlatch.market_worker_claim(gen_random_uuid(),s) is not null
    then raise exception 'Unregistered worker claimed job'; end if;
  job:=lessonlatch.market_worker_claim(w,s);
  f:=(job->>'generation')::bigint;
  if job->>'action' is distinct from 'issue' or job->>'jobId' is distinct from i::text
    then raise exception 'Unexpected issue lease: %',job; end if;
  if lessonlatch.market_worker_permit(w,s,i,f,'issue',null,null) is not null
    then raise exception 'Issue permit granted without write-ahead identity'; end if;
  if not lessonlatch.market_prepare_issue(w,s,i,f,h) then raise exception 'Expected identity not persisted'; end if;
  if lessonlatch.market_prepare_issue(w,s,i,f,'0x'||repeat('d',64))
    then raise exception 'Expected hash mutated within fence'; end if;
  if lessonlatch.market_worker_permit(w,s,i,f,'issue',null,null) is null then raise exception 'Issue permit missing'; end if;
  if lessonlatch.market_worker_permit(w,s,i,f,'issue',null,null) is not null then raise exception 'Duplicate issuance permit'; end if;
end $$;
reset role;
set local role lessonlatch_market_merchant_gateway;
do $$
declare w uuid:=(select value::uuid from fixture_job where key='worker');
  s uuid:=(select value::uuid from fixture_job where key='instance');
  i uuid:=(select value::uuid from fixture_job where key='intent');
  h text:=(select value from fixture_job where key='hash');
begin
  if lessonlatch.market_take_issue(w,s,i,1,'issue',h,2000001,null)
    then raise exception 'Changed principal invocation admitted'; end if;
  if not lessonlatch.market_take_issue(w,s,i,1,'issue',h,2000000,null)
    then raise exception 'Valid bound invocation denied'; end if;
  if lessonlatch.market_take_issue(w,s,i,1,'issue',h,2000000,null)
    then raise exception 'Gateway invocation replay admitted'; end if;
  if has_function_privilege('lessonlatch_market_merchant_gateway','lessonlatch.market_worker_claim(uuid,uuid)','execute')
    or has_function_privilege('lessonlatch_market_merchant_gateway','lessonlatch.market_take_send(uuid,uuid,uuid,bigint,text,text,bigint,bigint)','execute')
    or has_function_privilege('lessonlatch_market_payer_gateway','lessonlatch.market_take_issue(uuid,uuid,uuid,bigint,text,text,bigint,bigint)','execute')
    or has_function_privilege('lessonlatch_market_worker','lessonlatch.market_take_invocation(uuid,uuid,uuid,bigint,text,text,bigint,bigint)','execute')
    then raise exception 'Worker and gateway scope overlap'; end if;
end $$;
reset role;
update lessonlatch.jobs set expires_at=clock_timestamp()-interval '1 second' where intent_id=(select value::uuid from fixture_job where key='intent');
update lessonlatch.market_control set payment_open=false;

set local role lessonlatch_market_worker;
do $$
declare w uuid:=(select value::uuid from fixture_job where key='worker');
  s uuid:=(select value::uuid from fixture_job where key='replacement');
  i uuid:=(select value::uuid from fixture_job where key='intent');
  p text:='0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606';
  h text:=(select value from fixture_job where key='hash');
  proof jsonb; job jsonb; f bigint;
begin
  job:=lessonlatch.market_worker_claim(w,s);
  f:=(job->>'generation')::bigint;
  if job->>'action' is distinct from 'recover_issue' or job->>'paymentHash' is distinct from h
    then raise exception 'Recovery did not use durable hash: %',job; end if;
  if lessonlatch.market_worker_permit(w,s,i,f,'issue',null,null) is not null
    then raise exception 'Issued again while closed'; end if;
  proof:=jsonb_build_object('kind','invoice','receipt',jsonb_build_object(
    'hash',h,'status','Open','amountShannons','2000000','genesis',p,'merchantIdentity','test-merchant',
    'currency','Fibt','nativeCkb',true,'hashAlgorithm','sha256','expiresAt',
    floor(extract(epoch from(clock_timestamp()+interval '5 minutes'))*1000)::bigint));
  if not lessonlatch.market_worker_report(w,s,i,f,gen_random_uuid(),proof)
    then raise exception 'Expected hash recovery could not bind'; end if;
end $$;
reset role;
do $$
declare i uuid:=(select value::uuid from fixture_job where key='intent');
begin
  if exists(select from lessonlatch.receipts where intent_id=i)
    or not exists(select from lessonlatch.reservations where intent_id=i and principal_held=2000000 and fee_held=1000)
    then raise exception 'Recovery changed charge or entitlement state'; end if;
  if has_function_privilege('authenticated','lessonlatch.market_worker_claim(uuid,uuid)','execute')
    or has_function_privilege('lessonlatch_app','lessonlatch.market_worker_permit(uuid,uuid,uuid,bigint,text,bigint,bigint)','execute')
    or has_function_privilege('lessonlatch_market_worker','lessonlatch.pudge_claim(uuid,uuid)','execute')
    or has_function_privilege('lessonlatch_market_worker','lessonlatch.sim_claim(uuid,uuid)','execute')
    then raise exception 'Worker privilege crossed a program boundary'; end if;
end $$;

update lessonlatch.market_control set payment_open=true;
set local role lessonlatch_market_worker;
do $$
declare w uuid:=(select value::uuid from fixture_job where key='worker');
  s uuid:=(select value::uuid from fixture_job where key='replacement');
  i uuid:=(select value::uuid from fixture_job where key='intent');
  p text:='0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606';
  h text:=(select value from fixture_job where key='hash');
  proof jsonb; job jsonb; f bigint;
begin
  perform lessonlatch.market_worker_heartbeat(w,s,p,'test-payer','test-merchant','test-channel',10000000000);
  job:=lessonlatch.market_worker_claim(w,s);
  f:=(job->>'generation')::bigint;
  if job->>'action' is distinct from 'send' then raise exception 'Expected send lease: %',job; end if;
  if lessonlatch.market_worker_permit(w,s,i,f,'send',10000000000,1001) is not null
    then raise exception 'Fee cap bypass'; end if;
  if lessonlatch.market_worker_permit(w,s,i,f,'send',10000000000,0) is null
    then raise exception 'Expected send permit'; end if;
  if lessonlatch.market_worker_permit(w,s,i,f,'send',10000000000,0) is not null
    then raise exception 'Duplicate send permit'; end if;
  insert into fixture_job values('send_fence',f::text);
end $$;
reset role;
set local role lessonlatch_market_payer_gateway;
do $$
declare w uuid:=(select value::uuid from fixture_job where key='worker');
  s uuid:=(select value::uuid from fixture_job where key='replacement');
  i uuid:=(select value::uuid from fixture_job where key='intent');
  h text:=(select value from fixture_job where key='hash');
  f bigint:=(select value::bigint from fixture_job where key='send_fence');
begin
  if lessonlatch.market_take_send(w,s,i,f,'send',h,2000000,999)
    or not lessonlatch.market_take_send(w,s,i,f,'send',h,2000000,1000)
    or lessonlatch.market_take_send(w,s,i,f,'send',h,2000000,1000)
    then raise exception 'Send invocation was not exactly fee-bound and one-time'; end if;
end $$;
reset role;
set local role lessonlatch_market_worker;
do $$
declare w uuid:=(select value::uuid from fixture_job where key='worker');
  s uuid:=(select value::uuid from fixture_job where key='replacement');
  i uuid:=(select value::uuid from fixture_job where key='intent');
  p text:='0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606';
  h text:=(select value from fixture_job where key='hash');
  f bigint:=(select value::bigint from fixture_job where key='send_fence');
  proof jsonb;
begin
  proof:=jsonb_build_object('kind','invoice','receipt',jsonb_build_object(
    'hash',h,'status','Paid','amountShannons','2000000','genesis',p,'merchantIdentity','test-merchant',
    'currency','Fibt','nativeCkb',true,'hashAlgorithm','sha256'));
  if lessonlatch.market_worker_report(w,s,i,f,gen_random_uuid(),jsonb_set(proof,'{receipt,merchantIdentity}','"unexpected"'))
    then raise exception 'Wrong merchant settled'; end if;
  if not lessonlatch.market_worker_report(w,s,i,f,gen_random_uuid(),proof)
    then raise exception 'Verified fixture merchant settlement failed'; end if;
  if not lessonlatch.market_worker_report(w,s,i,f,gen_random_uuid(),
    jsonb_build_object('kind','payer','hash',h,'state','Success','drained',true,'feeShannons','0'))
    then raise exception 'Final fee reconciliation failed'; end if;
  if lessonlatch.market_worker_offline(w,'70000000-0000-4000-8000-000000000007')
    then raise exception 'Stale worker revoked replacement readiness'; end if;
  if not lessonlatch.market_worker_offline(w,s)
    then raise exception 'Graceful shutdown did not clear readiness'; end if;
end $$;
reset role;
insert into lessonlatch.market_worker_readiness(worker_id,observed_at,local_shannons)
  values('70000000-0000-4000-8000-000000000006',clock_timestamp(),10000000000);
do $$
declare i uuid:=(select value::uuid from fixture_job where key='intent');
begin
  if (select count(*) from lessonlatch.permits where intent_id=i)<>2
    or (select count(*) from lessonlatch.receipts where intent_id=i and principal=2000000 and payer_fee=0)<>1
    or (select count(*) from lessonlatch.entitlements where receipt_id=i)<>1
    or not exists(select from lessonlatch.reservations where intent_id=i and principal_held=0 and fee_held=0)
    then raise exception 'Settlement, entitlement or fee result differs'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);
do $$
declare earnings jsonb:=public.market_educator_earnings();
begin
  if earnings->>'grossCents' is distinct from '400' or earnings->>'illustrativeCommissionCents' is distinct from '48'
    or earnings->>'hypotheticalNetCents' is distinct from '352' or earnings->>'settlements' is distinct from '2'
    then raise exception 'Marketplace fixture earnings or attribution differs: %',earnings; end if;
end $$;
reset role;