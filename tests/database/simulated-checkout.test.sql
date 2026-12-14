-- Runs on the isolated DB after foundation.test.sql has created Auth fixtures.
insert into lessonlatch.simulation_members values('61000000-0000-4000-8000-000000000002');

do $$
declare
  learner_a uuid := '61000000-0000-4000-8000-000000000001';
  learner_b uuid := '61000000-0000-4000-8000-000000000002';
  course uuid := '20000000-0000-4000-8000-000000000001';
  checkpoint uuid := '30000000-0000-4000-8000-000000000003';
  worker uuid := '81000000-0000-4000-8000-000000000001';
  replacement uuid := '81000000-0000-4000-8000-000000000002';
  instance uuid := gen_random_uuid();
  restarted uuid := gen_random_uuid();
  invoice_hash text := '0x'||repeat('c',64);
  purchase uuid;
  quote jsonb;
  job jsonb;
  observed jsonb;
  event uuid;
begin
  if lessonlatch.sim_quote(learner_a,course,checkpoint) is not null then raise exception 'Simulation cohort leak'; end if;
  quote := lessonlatch.sim_quote(learner_b,course,checkpoint);
  if quote->>'principalShannons' is distinct from '4000000' then raise exception 'Wrong simulation quote'; end if;
  begin
    perform lessonlatch.sim_confirm(learner_b,(quote->>'quoteId')::uuid,'phase2-test');
    raise exception 'ASSERT offline worker accepted a new reservation';
  exception when raise_exception then
    if sqlerrm <> 'Simulation worker offline' then raise; end if;
  end;
  if not lessonlatch.sim_heartbeat(worker) then raise exception 'Heartbeat rejected'; end if;
  purchase := (lessonlatch.sim_confirm(learner_b,(quote->>'quoteId')::uuid,'phase2-test')->>'purchaseId')::uuid;
  if purchase is null or lessonlatch.sim_purchase(learner_a,purchase) is not null then raise exception 'Purchase ownership failure'; end if;
  if (lessonlatch.sim_confirm(learner_b,(quote->>'quoteId')::uuid,'phase2-test')->>'purchaseId')::uuid is distinct from purchase
    then raise exception 'Simulation confirmation replay failed'; end if;
  job := lessonlatch.sim_claim(worker,instance);
  if job->>'action' is distinct from 'issue' or (job->>'jobId')::uuid is distinct from purchase then
    raise exception 'Unexpected issue claim';
  end if;
  if lessonlatch.sim_permit(worker,restarted,purchase,1,'issue') is not null then raise exception 'Wrong worker boot received permit'; end if;
  if lessonlatch.sim_permit(worker,instance,purchase,1,'issue') is null then raise exception 'Expected issue permit'; end if;
  if lessonlatch.sim_permit(worker,instance,purchase,1,'issue') is not null then raise exception 'Duplicate issue permit'; end if;
  observed := jsonb_build_object('kind','invoice','receipt',jsonb_build_object(
    'hash',invoice_hash,'merchantIdentity','simulation-merchant','genesis','simulation-network',
    'status','Open','currency','Fibt','nativeCkb',true,'amountShannons','4000000',
    'expiresAt',(extract(epoch from clock_timestamp()+interval '600 seconds')*1000)::bigint));
  event := gen_random_uuid();
  if not lessonlatch.sim_report(worker,instance,purchase,1,event,observed)
     or not lessonlatch.sim_report(worker,instance,purchase,1,event,observed) then
    raise exception 'Issue report retry failed';
  end if;
  job := lessonlatch.sim_claim(worker,instance);
  if job->>'action' is distinct from 'send' or job->>'paymentHash' is distinct from invoice_hash then
    raise exception 'Send claim must bound the original hash';
  end if;
  if lessonlatch.sim_permit(worker,instance,purchase,2,'send') is null then raise exception 'Expected send permit'; end if;
  -- Observe delayed and uncertain states before the replacement gets a read-only lease.
  if lessonlatch.sim_purchase(learner_b,purchase)->>'status' is distinct from 'pending'
    or exists (select 1 from lessonlatch.receipts where intent_id=purchase) then
    raise exception 'Delayed payment prematurely fulfilled';
  end if;
  update lessonlatch.attempts set review_after=now()-interval '1 second' where intent_id=purchase;
  if lessonlatch.sim_purchase(learner_b,purchase)->>'pendingReason' is distinct from 'under_review' then
    raise exception 'Uncertain result not marked for review';
  end if;
  -- Lease expires after a send permit with no report.
  update lessonlatch.jobs set expires_at=clock_timestamp()-interval '1 second' where intent_id=purchase;
  job := lessonlatch.sim_claim(replacement,restarted);
  if job->>'action' is distinct from 'observe' or job->>'paymentHash' is distinct from invoice_hash
    or lessonlatch.sim_permit(replacement,restarted,purchase,3,'send') is not null then
    raise exception 'Replacement received mutation capability';
  end if;
  if not exists (select 1 from lessonlatch.reservations where intent_id=purchase and principal_held=4000000 and fee_held=1000) then
    raise exception 'Lease expiry released funding holds';
  end if;
  event:=gen_random_uuid();
  observed:=jsonb_set(observed,'{receipt,status}','"Paid"');
  if not lessonlatch.sim_report(replacement,restarted,purchase,3,event,observed) then raise exception 'Merchant settlement report failed'; end if;
  if lessonlatch.sim_purchase(learner_b,purchase)->>'feeState' is distinct from 'pending' then raise exception 'Fee hold was released early'; end if;
  if not lessonlatch.sim_report(replacement,restarted,purchase,3,gen_random_uuid(),
    jsonb_build_object('kind','payer','hash',invoice_hash,'state','Success','feeShannons','0')) then
    raise exception 'Payer terminal reported incorrectly';
  end if;
  if lessonlatch.sim_purchase(learner_b,purchase)->>'status' is distinct from 'fulfilled'
     or lessonlatch.sim_purchase(learner_b,purchase)->>'feeState' is distinct from 'final'
     or not lessonlatch.sim_report(replacement,restarted,purchase,3,event,observed) then
    raise exception 'Receipt, fee or completed event replay failed';
  end if;
  raise notice 'PASS simulated quote, ownership, confirmation, fenced worker boot, rollout, uncertainty, merchant and payer reconciliation';
end $$;

-- Hosted postgres can inspect privileges without impersonating a custom LOGIN role.
do $$ begin
  if has_table_privilege('lessonlatch_app','lessonlatch.receipts','SELECT') or
     has_function_privilege('lessonlatch_app','lessonlatch.confirm_purchase(uuid,uuid,text,boolean)','EXECUTE') or
     not has_function_privilege('lessonlatch_app','lessonlatch.sim_claim(uuid,uuid)','EXECUTE') then
    raise exception 'Least privilege application role failed';
  end if;
end $$;
