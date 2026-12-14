-- The harness runs this file in one transaction on an isolated database.
insert into auth.users(id,email) values
 ('61000000-0000-4000-8000-000000000001','learner-a@example.invalid'),
 ('61000000-0000-4000-8000-000000000002','learner-b@example.invalid'),
 ('61000000-0000-4000-8000-000000000003','educator@example.invalid'),
 ('61000000-0000-4000-8000-000000000004','other-educator@example.invalid');
update lessonlatch.educators set auth_user_id='61000000-0000-4000-8000-000000000003'
  where id='10000000-0000-4000-8000-000000000001';
-- Baseline subtracts settled development purchases when this file runs inside
-- the hosted rollback-only transaction.
select set_config('lessonlatch_test.educator_baseline',
  (select jsonb_build_object('gross',coalesce(sum(principal),0),
    'commission',coalesce(sum(commission_shannons),0),
    'netCents',coalesce(sum(reference_cents-commission_cents),0))::text
   from lessonlatch.receipts where educator_id='10000000-0000-4000-8000-000000000001'),true);
insert into lessonlatch.educators(auth_user_id,name) values('61000000-0000-4000-8000-000000000004','Other educator');
insert into lessonlatch.assets(id,checkpoint_id,object_key,published)
values('71000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','fixture/paid.txt',true);
insert into storage.objects(bucket_id,name) values('lessonlatch-content','fixture/paid.txt');

set local role anon;
do $$ begin
  if jsonb_array_length(public.demo_catalog()) <> 1 then raise exception 'Anonymous catalog failed'; end if;
  if has_function_privilege(current_user,'public.my_budget()','EXECUTE')
    or has_function_privilege(current_user,'public.my_learning_library()','EXECUTE')
    or has_function_privilege(current_user,'public.my_purchase_receipt(uuid)','EXECUTE') then
    raise exception 'Anonymous private account access';
  end if;
end $$;
reset role;

do $$
declare
  learner_a uuid := '61000000-0000-4000-8000-000000000001';
  learner_b uuid := '61000000-0000-4000-8000-000000000002';
  program uuid := '50000000-0000-4000-8000-000000000001';
  course uuid := '20000000-0000-4000-8000-000000000001';
  checkpoint uuid := '30000000-0000-4000-8000-000000000002';
  worker_a uuid := '81000000-0000-4000-8000-000000000001';
  worker_b uuid := '81000000-0000-4000-8000-000000000002';
  expected_hash text := '0x'||repeat('b',64);
  quote_a uuid;
  quote_b uuid;
  upgrade uuid;
  purchase uuid;
  lease lessonlatch.jobs;
  baseline lessonlatch.programs;
begin
  select * into strict baseline from lessonlatch.programs where id=program;
  quote_a := lessonlatch.create_quote(learner_a,program,course,checkpoint);
  quote_b := lessonlatch.create_quote(learner_b,program,course,null);

  begin
    perform lessonlatch.confirm_purchase(learner_a,quote_a,'original',true);
    raise exception 'ASSERT checkout started by default';
  exception when raise_exception then
    if sqlerrm <> 'Checkout disabled' then raise; end if;
  end;
  update lessonlatch.programs set checkout_enabled=true where id=program;
  begin
    perform lessonlatch.confirm_purchase(learner_a,quote_a,'original',true);
    raise exception 'ASSERT unauthorized budget consumed';
  exception when raise_exception then
    if sqlerrm <> 'Authorized budget unavailable' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',learner_a::text,true);
  perform public.authorize_budget(15000000);
  perform set_config('request.jwt.claim.sub',learner_b::text,true);
  perform public.authorize_budget(15000000);
  purchase := lessonlatch.confirm_purchase(learner_a,quote_a,'original',true);
  if lessonlatch.confirm_purchase(learner_a,quote_a,'original',true)<>purchase then raise exception 'Idempotency failed'; end if;
  begin
    perform lessonlatch.confirm_purchase(learner_a,lessonlatch.create_quote(learner_a,program,course,null),'overlap',true);
    raise exception 'ASSERT overlapping purchase accepted';
  exception when unique_violation then null;
  end;
  update lessonlatch.programs set global_cap=baseline.global_settled+baseline.global_held+15001000 where id=program;
  begin
    perform lessonlatch.confirm_purchase(learner_b,quote_b,'over-cap',true);
    raise exception 'ASSERT fee ignored at global cap';
  exception when raise_exception then
    if sqlerrm <> 'Authorized budget unavailable' then raise; end if;
  end;
  update lessonlatch.programs set global_cap=baseline.global_cap where id=program;
  insert into lessonlatch.workers values(worker_a,program,true),(worker_b,program,true);
  lease := lessonlatch.claim_job(worker_a);
  if lease.intent_id is distinct from purchase or lessonlatch.grant_permit(purchase,worker_a,lease.generation,'issue') is null
    or lessonlatch.grant_permit(purchase,worker_a,lease.generation,'issue') is not null then
    raise exception 'Issue permit must be one-time';
  end if;
  perform lessonlatch.bind_invoice(purchase,worker_a,lease.generation,expected_hash,3000000,
    'simulation-merchant','simulation-network','Fibt',true,clock_timestamp()+interval '600 seconds');
  if lessonlatch.grant_permit(purchase,worker_a,lease.generation,'send',503000999,0) is not null then
    raise exception 'Payer liquidity floor ignored';
  end if;
  if lessonlatch.grant_permit(purchase,worker_a,lease.generation,'send',503001000,0) is null then
    raise exception 'Send permit missing';
  end if;
  perform lessonlatch.mark_uncertain(purchase,worker_a,lease.generation);
  if not exists(select 1 from lessonlatch.programs where id=program and global_held=baseline.global_held+3001000) then
    raise exception 'Uncertain send released principal or fee';
  end if;
  -- Advance the fixture clock state without sleeping or contacting a provider.
  update lessonlatch.jobs set available_at=clock_timestamp() where intent_id=purchase;
  lease := lessonlatch.claim_job(worker_b);
  if lease.generation<>2 or lessonlatch.grant_permit(purchase,worker_b,lease.generation,'send',503001000,0) is not null then
    raise exception 'Reclaimed job authorized a second send';
  end if;
  begin
    perform lessonlatch.record_merchant_paid(purchase,worker_a,1,expected_hash,3000000,'simulation-merchant','simulation-network','Fibt',true,'Paid');
    raise exception 'ASSERT stale worker wrote';
  exception when raise_exception then
    if sqlerrm <> 'Stale worker lease' then raise; end if;
  end;
  begin
    perform lessonlatch.record_merchant_paid(purchase,worker_b,2,expected_hash,3000000,'wrong-merchant','simulation-network','Fibt',true,'Paid');
    raise exception 'ASSERT wrong merchant accepted';
  exception when raise_exception then
    if sqlerrm <> 'Merchant settlement evidence mismatch' then raise; end if;
  end;
  perform lessonlatch.record_merchant_paid(purchase,worker_b,2,expected_hash,3000000,'simulation-merchant','simulation-network','Fibt',true,'Paid');
  perform lessonlatch.record_merchant_paid(purchase,worker_b,2,expected_hash,3000000,'simulation-merchant','simulation-network','Fibt',true,'Paid');
  if (select count(*) from lessonlatch.receipts where intent_id=purchase)<>1
    or (select count(*) from lessonlatch.entitlements where receipt_id=purchase)<>1
    or not exists(select 1 from lessonlatch.reservations where intent_id=purchase and principal_held=0 and fee_held=1000)
    or exists(select 1 from lessonlatch.learning_progress where learner_id=learner_a) then
    raise exception 'Settlement replay, fee hold, or independent progress failed';
  end if;
  perform lessonlatch.finalize_drained_payment(purchase,worker_b,2,expected_hash,'simulation-payer','simulation-network',true,0,19);
  if not exists(select 1 from lessonlatch.programs where id=program and global_settled=baseline.global_settled+3000019 and global_held=baseline.global_held)
    or exists (select 1 from lessonlatch.payer_gates where intent_id=purchase) then
    raise exception 'Drained fee reconciliation failed';
  end if;
  upgrade := lessonlatch.create_quote(learner_a,program,course,null);
  if not exists(select 1 from lessonlatch.quotes where id=upgrade and principal=9000000 and reference_cents=900
    and cardinality(coverage)=2) then raise exception 'Remaining-price or eligible coverage failed'; end if;
  raise notice 'PASS reservations, idempotency, coverage, caps, leases, one-time permits, settlement, upgrade and fees';
end $$;

set local role authenticated;
do $$
declare result jsonb; baseline jsonb := current_setting('lessonlatch_test.educator_baseline')::jsonb; receipt uuid;
begin
  perform set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000001',true);
  if (select count(*) from lessonlatch.entitlements) <> 1 or (select count(*) from lessonlatch.budgets) <> 1
    or (select count(*) from storage.objects where name='fixture/paid.txt') <> 1 then raise exception 'Owner cannot see private records'; end if;
  result := public.my_learning_library();
  receipt := (result->0->'receipts'->>0)::uuid;
  if result->0->>'referenceCreditCents' is distinct from '300'
    or result->0->>'fullCoverage' is distinct from 'false'
    or public.my_purchase_receipt(receipt)->>'feeShannons' is distinct from '19'
    or public.my_purchase_receipt(receipt)->>'kind' is distinct from 'checkpoint' then
    raise exception 'Learner library or receipt mismatch';
  end if;
  if public.content_location('71000000-0000-4000-8000-000000000001') is null then raise exception 'Owner asset denied'; end if;
  perform public.set_checkpoint_progress('30000000-0000-4000-8000-000000000002',true);
  perform set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000002',true);
  if (select count(*) from lessonlatch.entitlements) <> 0 or (select count(*) from lessonlatch.budgets) <> 1
    or (select count(*) from lessonlatch.learning_progress) <> 0 or (select count(*) from storage.objects) <> 0 then
    raise exception 'Cross-account RLS leak';
  end if;
  if public.my_learning_library() is distinct from '[]'::jsonb or public.my_purchase_receipt(receipt) is not null then
    raise exception 'Cross-account learner history leak';
  end if;
  if public.content_location('71000000-0000-4000-8000-000000000001') is not null then
    raise exception 'Signed URL metadata leaked across accounts';
  end if;
  begin
    perform public.set_checkpoint_progress('30000000-0000-4000-8000-000000000002',true);
    raise exception 'ASSERT unowned progress wrote';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.my_educator_earnings();
    raise exception 'ASSERT learner read educator earnings';
  exception when insufficient_privilege then null;
  end;
  if has_function_privilege(current_user,'lessonlatch.claim_job(uuid)','EXECUTE')
    or has_table_privilege(current_user,'lessonlatch.entitlements','INSERT') then raise exception 'Privileged finance exposed'; end if;
  perform set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000003',true);
  result := public.my_educator_earnings();
  if (result->>'grossShannons')::bigint-(baseline->>'gross')::bigint<>3000000
    or (result->>'illustrativeCommissionShannons')::bigint-(baseline->>'commission')::bigint<>360000
    or (result->>'hypotheticalNetCents')::bigint-(baseline->>'netCents')::bigint<>264 then raise exception 'Educator earnings arithmetic failed'; end if;
  perform set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000004',true);
  if public.my_educator_earnings()->>'grossShannons'<>'0' then raise exception 'Educator cross-account earnings leak'; end if;
  raise notice 'PASS anonymous restrictions, learner RLS, separate progress, educator isolation, and Storage RLS';
end $$;
reset role;
