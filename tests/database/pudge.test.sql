-- Disposable PostgreSQL only. Fabricated response fixtures never leave this transaction.
do $$
declare
  a uuid:='a0000000-0000-4000-8000-000000000001';
  b uuid:='a0000000-0000-4000-8000-000000000002';
  w uuid:='a0000000-0000-4000-8000-000000000003';
  instance uuid:=gen_random_uuid();
  course uuid:='20000000-0000-4000-8000-000000000001';
  cp uuid:='30000000-0000-4000-8000-000000000002';
  h text:='0x'||repeat('a',64);
  p lessonlatch.programs:=lessonlatch.pudge_program();
  cleaned jsonb;
  q jsonb;
  i uuid;
  j jsonb;
  f bigint;
begin
  insert into auth.users(id) values(a),(b);
  insert into lessonlatch.pudge_slots(slot,learner_id) values(1,a),(2,a),(3,b);
  begin
    insert into lessonlatch.simulation_members values(a);
    raise exception 'ASSERT Pudge account joined simulator';
  exception when raise_exception then
    if sqlerrm<>'Testnet learners cannot join the simulation cohort' then raise; end if;
  end;
  begin
    perform lessonlatch.pudge_quote(a,course,cp);
    raise exception 'ASSERT Testnet accepted when disabled';
  exception when raise_exception then
    if sqlerrm<>'Checkout disabled' then raise; end if;
  end;
  update lessonlatch.programs set checkout_enabled=true where id=p.id;
  insert into lessonlatch.pudge_window values(true,clock_timestamp()+interval '10 minutes');
  insert into lessonlatch.workers(id,program_id,enabled) values(w,p.id,true);
  if not lessonlatch.pudge_heartbeat(w) then raise exception 'Pudge heartbeat failed'; end if;
  if lessonlatch.pudge_quote(b,course,null) is not null or lessonlatch.pudge_quote(a,course,null) is not null then
    raise exception 'Wrong scenario admitted';
  end if;
  if lessonlatch.pudge_quote(a,'3d95fdd4-1357-483e-b307-4b737bbb662d',null) is not null
    or exists(select 1 from lessonlatch.quotes where course_id='3d95fdd4-1357-483e-b307-4b737bbb662d') then
    raise exception 'Churn-only window quoted the Fiber course';
  end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.authorize_budget(15000000);
  begin
    q:=lessonlatch.pudge_quote(a,course,cp);
    i:=(lessonlatch.pudge_confirm(a,(q->>'quoteId')::uuid,'phase4c-before-permit')->>'purchaseId')::uuid;
    j:=lessonlatch.pudge_claim(w,instance);
    f:=(j->>'generation')::bigint;
    if lessonlatch.pudge_prepare_issue(w,gen_random_uuid(),i,f,h) then
      raise exception 'Wrong worker process prepared identity';
    end if;
    if not lessonlatch.pudge_prepare_issue(w,instance,i,f,h)
      or not lessonlatch.pudge_prepare_issue(w,instance,i,f,h)
      or lessonlatch.pudge_prepare_issue(w,instance,i,f,'0x'||repeat('b',64)) then
      raise exception 'Current generation preparation is not immutable and idempotent';
    end if;
    update lessonlatch.jobs set expires_at=clock_timestamp()-interval '1 second' where intent_id=i;
    j:=lessonlatch.pudge_claim(w,instance);
    if j->>'action' is distinct from 'issue' or (j->>'generation')::bigint<=f then
      raise exception 'Unpermitted abandoned plan did not return to preparation';
    end if;
    f:=(j->>'generation')::bigint;
    if lessonlatch.pudge_permit(w,instance,i,f,'issue',null,null) is not null then
      raise exception 'Permit was granted on the old generation plan';
    end if;
    if not lessonlatch.pudge_prepare_issue(w,instance,i,f,'0x'||repeat('b',64)) then
      raise exception 'New lease could not replace unused plan';
    end if;
    if lessonlatch.pudge_permit(w,instance,i,f,'issue',null,null) is null then
      raise exception 'Fresh prepared identity was not eligible';
    end if;
    raise exception 'ROLLBACK_UNPERMITTED_PLAN';
  exception when raise_exception then
    if sqlerrm<>'ROLLBACK_UNPERMITTED_PLAN' then raise; end if;
  end;
  begin
    q:=lessonlatch.pudge_quote(a,course,cp);
    i:=(lessonlatch.pudge_confirm(a,(q->>'quoteId')::uuid,'phase4-lost-invoice')->>'purchaseId')::uuid;
    j:=lessonlatch.pudge_claim(w,instance);
    f:=(j->>'generation')::bigint;
    -- Reproduce a Phase 4 permit created before migration 010, without backfilling it.
    update lessonlatch.attempts set state='issuing' where intent_id=i;
    insert into lessonlatch.permits(intent_id,action,worker_id,generation,execute_by)
      values(i,'issue',w,f,clock_timestamp()+interval '10 seconds');
    if lessonlatch.pudge_prepare_issue(w,instance,i,f,h) then raise exception 'Legacy issue was retroactively assigned identity'; end if;
    update lessonlatch.jobs set expires_at=clock_timestamp()-interval '1 second' where intent_id=i;
    j:=lessonlatch.pudge_claim(w,gen_random_uuid());
    if j is not null
      or lessonlatch.pudge_purchase(a,i)->>'pendingReason' is distinct from 'under_review'
      or not exists(select 1 from lessonlatch.reservations where intent_id=i and principal_held=3000000 and fee_held=1000) then
      raise exception 'Lost invoice response was not held for review';
    end if;
    raise exception 'ROLLBACK_LOST_ISSUE_FIXTURE';
  exception when raise_exception then
    if sqlerrm<>'ROLLBACK_LOST_ISSUE_FIXTURE' then raise; end if;
  end;
  begin
    q:=lessonlatch.pudge_quote(a,course,cp);
    i:=(lessonlatch.pudge_confirm(a,(q->>'quoteId')::uuid,'phase4b-candidate')->>'purchaseId')::uuid;
    j:=lessonlatch.pudge_claim(w,instance);
    f:=(j->>'generation')::bigint;
    if not lessonlatch.pudge_prepare_issue(w,instance,i,f,'0x'||repeat('b',64))
      or lessonlatch.pudge_permit(w,instance,i,f,'issue',null,null) is null then
      raise exception 'Candidate fixture did not grant original issue permit';
    end if;
    if not lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),
      jsonb_build_object('kind','ambiguous','action','issue','candidateHash',h,'diagnostic','invoice_address')) then
      raise exception 'Candidate event rejected';
    end if;
    if not exists(select 1 from lessonlatch.pudge_observations where intent_id=i and evidence->>'candidateHash'=h)
      or not exists(select 1 from lessonlatch.attempts where intent_id=i and state='issuance_unknown' and invoice_hash is null)
      or not exists(select 1 from lessonlatch.reservations where intent_id=i and principal_held=3000000 and fee_held=1000)
      or exists(select 1 from lessonlatch.receipts where intent_id=i)
      or exists(select 1 from lessonlatch.payer_gates where intent_id=i)
      or exists(select 1 from lessonlatch.permits where intent_id=i and action='send') then
      raise exception 'Candidate incorrectly changed the binding or finance state';
    end if;
    if lessonlatch.pudge_review(i,f,'close_unissued','Candidate is insufficient for unpaid closure') then
      raise exception 'Closure succeeded despite issue permit';
    end if;
    if lessonlatch.pudge_quote(b,course,null) is not null then
      raise exception 'Unresolved candidate failed to block later slots';
    end if;
    raise exception 'ROLLBACK_CANDIDATE_FIXTURE';
  exception when raise_exception then
    if sqlerrm<>'ROLLBACK_CANDIDATE_FIXTURE' then raise; end if;
  end;

  q:=lessonlatch.pudge_quote(a,course,cp);
  if q->>'mode' is distinct from 'pudge' or q->>'principalShannons' is distinct from '3000000' then raise exception 'Wrong Pudge checkpoint quote'; end if;
  i:=(lessonlatch.pudge_confirm(a,(q->>'quoteId')::uuid,'phase4-fixture')->>'purchaseId')::uuid;
  if i is null or (lessonlatch.pudge_confirm(a,(q->>'quoteId')::uuid,'phase4-fixture')->>'purchaseId')::uuid<>i
    or lessonlatch.sim_purchase(a,i) is not null then raise exception 'Mode or idempotency failed'; end if;
  j:=lessonlatch.pudge_claim(w,instance);
  f:=(j->>'generation')::bigint;
  if j->>'action' is distinct from 'issue' or lessonlatch.pudge_permit(w,instance,i,f,'issue',null,null) is not null
    or not lessonlatch.pudge_prepare_issue(w,instance,i,f,h)
    or lessonlatch.pudge_permit(w,instance,i,f,'issue',null,null) is null
    or lessonlatch.pudge_permit(w,instance,i,f,'issue',null,null) is not null then raise exception 'Issue permit failed'; end if;
  cleaned:=jsonb_build_object('kind','invoice','receipt',jsonb_build_object('hash',h,'status','Open','hashAlgorithm','sha256',
    'merchantIdentity',p.merchant_identity,'genesis',p.genesis,'currency','Fibt','nativeCkb',true,
    'amountShannons','3000000','expiresAt',(extract(epoch from clock_timestamp()+interval '600 seconds')*1000)::bigint));
  if lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),jsonb_set(cleaned,'{receipt,genesis}','"simulation-network"')) then
    raise exception 'Simulator evidence accepted';
  end if;
  if lessonlatch.pudge_prepare_issue(w,instance,i,f,'0x'||repeat('b',64))
    or lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),jsonb_set(cleaned,'{receipt,hash}',to_jsonb('0x'||repeat('b',64))))
    or lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),cleaned #- '{receipt,hashAlgorithm}') then
    raise exception 'Expected hash or algorithm fence failed';
  end if;
  update lessonlatch.jobs set expires_at=clock_timestamp()-interval '1 second' where intent_id=i;
  j:=lessonlatch.pudge_claim(w,instance); f:=(j->>'generation')::bigint;
  if j->>'action' is distinct from 'recover_issue' or j->>'paymentHash' is distinct from h
    or lessonlatch.pudge_permit(w,instance,i,f,'issue',null,null) is not null
    or lessonlatch.pudge_permit(w,instance,i,f,'send',503001000,0) is not null
    or lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),jsonb_set(cleaned,'{receipt,status}','"Paid"'))
    or lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),jsonb_set(cleaned,'{receipt,status}','"Received"'))
    or not lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),'{"kind":"ambiguous","action":"recover_issue"}') then
    raise exception 'Read-only recovery admitted an unauthorized operation or rejected a missing lookup';
  end if;
  if not exists(select 1 from lessonlatch.reservations where intent_id=i and principal_held=3000000 and fee_held=1000)
    or exists(select 1 from lessonlatch.receipts where intent_id=i) then
    raise exception 'An inconclusive lookup changed financial state';
  end if;
  update lessonlatch.jobs set available_at=clock_timestamp()-interval '1 second' where intent_id=i;
  j:=lessonlatch.pudge_claim(w,instance); f:=(j->>'generation')::bigint;
  if not lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),cleaned) then raise exception 'Recovered invoice binding failed'; end if;
  j:=lessonlatch.pudge_claim(w,instance); f:=(j->>'generation')::bigint;
  if j->>'action' is distinct from 'send' or lessonlatch.pudge_permit(w,instance,i,f,'send',503000999,0) is not null
    or lessonlatch.pudge_permit(w,instance,i,f,'send',503001000,1001) is not null
    or lessonlatch.pudge_permit(w,instance,i,f,'send',503001000,1) is null
    or lessonlatch.pudge_permit(w,instance,i,f,'send',503001000,1) is not null then raise exception 'Pudge liquidity or send gate failed'; end if;
  if not lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),'{"kind":"ambiguous","action":"send","diagnostic":"cli_timeout"}') then raise exception 'Lost send handling failed'; end if;
  if not exists(select 1 from lessonlatch.pudge_observations where intent_id=i
    and evidence->>'diagnostic'='cli_timeout') then raise exception 'Sanitized worker diagnostic was not retained'; end if;
  if lessonlatch.pudge_quote(b,course,null) is not null or exists(select 1 from lessonlatch.receipts where intent_id=i) then
    raise exception 'Uncertain payment admitted next or fulfilled';
  end if;
  if not exists(select 1 from lessonlatch.reservations where intent_id=i and principal_held=3000000 and fee_held=1000) then raise exception 'Uncertain holds released'; end if;
  if not lessonlatch.pudge_review(i,f,'hold','Fixture external outcome is uncertain') then
    raise exception 'Authorized hold was rejected';
  end if;
  if lessonlatch.pudge_review(i,f,'resume','This stale operator action must fail')
    or not lessonlatch.pudge_review(i,f+1,'resume','Read the original hash without resending') then
    raise exception 'Operator generation fence failed';
  end if;
  if (select count(*) from lessonlatch.pudge_operator_audit where intent_id=i)<>2 then
    raise exception 'Operator audit or generation fence failed';
  end if;
  j:=lessonlatch.pudge_claim(w,instance); f:=(j->>'generation')::bigint;
  if j->>'action' is distinct from 'observe' or lessonlatch.pudge_permit(w,instance,i,f,'send',503001000,0) is not null then raise exception 'Replacement could send'; end if;
  perform lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),jsonb_set(cleaned,'{receipt,status}','"Received"'));
  if exists(select 1 from lessonlatch.receipts where intent_id=i) then raise exception 'Received granted access'; end if;
  perform lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),jsonb_set(cleaned,'{receipt,status}','"Paid"'));
  if public.my_purchase_receipt(i)->>'mode' is distinct from 'pudge' or
    lessonlatch.pudge_purchase(a,i)->>'feeState' is distinct from 'pending' then raise exception 'Merchant settlement or fee hold failed'; end if;
  perform lessonlatch.pudge_report(w,instance,i,f,gen_random_uuid(),jsonb_build_object('kind','payer','hash',h,'state','Success','feeShannons','1001','drained',true));
  if lessonlatch.pudge_purchase(a,i)->>'feeShannons' is distinct from '1001' or lessonlatch.pudge_armed() then
    raise exception 'Cap violation was discarded or failed to halt admission';
  end if;
  if has_function_privilege('authenticated','lessonlatch.pudge_review(uuid,bigint,text,text,uuid)','EXECUTE')
    or has_function_privilege('lessonlatch_app','lessonlatch.pudge_review(uuid,bigint,text,text,uuid)','EXECUTE')
    or not has_function_privilege('lessonlatch_pudge_operator','lessonlatch.pudge_review(uuid,bigint,text,text,uuid)','EXECUTE') then
    raise exception 'Operator role boundary failed';
  end if;
  raise notice 'PASS controlled Pudge cohort, exact slots, fee/liquidity threshold, replay, network isolation, Received, retained reservations, and excess-fee shutdown';
end $$;
