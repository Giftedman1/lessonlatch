-- Phase 4E proposal. Apply only as one reviewed transaction following migration 011.
select pg_catalog.pg_advisory_xact_lock(60421301);

create function lessonlatch.pudge_upgrade_credit(learner uuid) returns boolean
language sql stable set search_path='' as $$
  select learner='714b3c03-e924-47d7-a304-b85d8f14ab54' and exists(
    select 1 from lessonlatch.pudge_slots s
    join lessonlatch.intents i on i.id=s.intent_id and i.learner_id=s.learner_id and i.program_id=s.program_id
    join lessonlatch.quotes q on q.id=i.quote_id
    join lessonlatch.receipts r on r.intent_id=i.id
    join lessonlatch.attempts a on a.intent_id=i.id
    join lessonlatch.jobs j on j.intent_id=i.id
    join lessonlatch.pudge_issue_identities h on h.intent_id=i.id
    join lessonlatch.entitlements e on e.receipt_id=r.intent_id and e.learner_id=r.learner_id
    where s.program_id='50000000-0000-4000-8000-000000000003'
      and s.slot=1 and s.learner_id=learner and i.status='fulfilled'
      and j.finished and a.state='settled' and r.learner_id=learner
      and r.course_id='20000000-0000-4000-8000-000000000001'
      and r.price_version_id='40000000-0000-4000-8000-000000000001'
      and q.target_checkpoint='30000000-0000-4000-8000-000000000002'
      and e.checkpoint_id=q.target_checkpoint
      and r.reference_cents=300 and r.principal=3000000 and r.payer_fee=0
      and r.genesis=a.genesis and r.merchant_identity=a.merchant_identity
      and r.payment_hash='0xc7376e016cf6845dfad25e16911a8016f0b0b76b1e2caf409c779f6f118f6612'
      and r.payment_hash=a.invoice_hash and r.payment_hash=h.expected_hash
  );
$$;
revoke all on function lessonlatch.pudge_upgrade_credit(uuid) from public,anon,authenticated,lessonlatch_app;

do $$
begin
  if not lessonlatch.pudge_upgrade_credit('714b3c03-e924-47d7-a304-b85d8f14ab54')
    or not exists(select 1 from lessonlatch.programs
      where id='50000000-0000-4000-8000-000000000003' and global_cap=3001000
        and global_settled=3000000 and global_held=0)
    or (select count(*) from lessonlatch.intents where program_id='50000000-0000-4000-8000-000000000003')<>1
    or not exists(select 1 from lessonlatch.budgets
      where program_id='50000000-0000-4000-8000-000000000003'
        and learner_id='714b3c03-e924-47d7-a304-b85d8f14ab54'
        and limit_shannons=15000000 and held=0 and settled=3000000)
    or exists(select 1 from lessonlatch.programs where mode='pudge' and checkout_enabled)
    or exists(select 1 from lessonlatch.pudge_window where armed_until>clock_timestamp())
    or (select amount from lessonlatch.pudge_exposure where single) is distinct from 6001000::bigint
  then raise exception 'Phase 4E requires the exact disarmed Phase 4D baseline';
  end if;
end $$;

alter table lessonlatch.pudge_slots drop constraint pudge_scoped_slot;
alter table lessonlatch.pudge_slots add constraint pudge_scoped_slot check (
  program_id='50000000-0000-4000-8000-000000000002'
  or (program_id='50000000-0000-4000-8000-000000000003' and (
    slot=1 or (slot=2 and learner_id='714b3c03-e924-47d7-a304-b85d8f14ab54')
  )));

update lessonlatch.programs set global_cap=12001000
where id='50000000-0000-4000-8000-000000000003';

-- The pinned validators below retain migration 011 semantics for both existing routes.

create or replace function lessonlatch.pudge_program(program uuid) returns lessonlatch.programs
language sql stable set search_path='' as $$
  select p from lessonlatch.programs p where p.id=program and (
    p.id=(lessonlatch.pudge_program()).id or (
      p.id='50000000-0000-4000-8000-000000000003' and p.mode='pudge'
      and p.genesis='0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606'
      and p.payer_identity='03090829a9507477e6c6fd52ffebe64a6482c91cf0cbd554ef81f4ca42b4837eff'
      and p.merchant_identity='02dcbbc83e613b8e37e93a4d891b2f7d4de3f2f25433e72a23257fa092e8594719'
      and p.channel_id='0x7ee9ce0e88ff2d20019d65ad7cb0cecc8d20eced3a2ca270f46d6a6d05b68b63'
      and p.fee_cap=1000 and p.suggested_budget=15000000 and p.maximum_budget=15000000
      and p.global_cap=12001000 and p.liquidity_floor=500000000
      and p.invoice_seconds=600 and p.quote_seconds=120 and p.review_seconds=300
    ));
$$;

create or replace function lessonlatch.pudge_armed(program uuid) returns boolean
language sql volatile set search_path='' as $$
  select coalesce((lessonlatch.pudge_program(program)).checkout_enabled,false)
    and exists(select 1 from lessonlatch.pudge_window w where w.program_id=program and w.armed_until>clock_timestamp())
    and (select count(*) from lessonlatch.pudge_slots s where s.program_id=program)
      = case when program=(lessonlatch.pudge_program()).id then 3 else 2 end;
$$;

create or replace function lessonlatch.pudge_scope(q lessonlatch.quotes) returns smallint
language sql stable set search_path='' as $$
  select s.slot from lessonlatch.pudge_next(q.program_id) s where s.learner_id=q.learner_id
    and (lessonlatch.pudge_program(q.program_id)).id is not null
    and q.course_id='20000000-0000-4000-8000-000000000001'
    and q.fee_cap=1000 and (
      (s.slot=1 and q.target_checkpoint='30000000-0000-4000-8000-000000000002'
        and q.coverage=array[q.target_checkpoint] and q.principal=3000000 and q.reference_cents=300)
      or (q.program_id='50000000-0000-4000-8000-000000000003' and s.slot=2
        and q.price_version_id='40000000-0000-4000-8000-000000000001'
        and q.target_checkpoint is null and q.principal=9000000 and q.reference_cents=900
        and q.coverage=array['30000000-0000-4000-8000-000000000003'::uuid,'30000000-0000-4000-8000-000000000004'::uuid]
        and lessonlatch.pudge_upgrade_credit(q.learner_id))
      or (q.program_id=(lessonlatch.pudge_program()).id and (
        (s.slot=2 and q.target_checkpoint is null and q.principal=9000000 and q.reference_cents=900 and cardinality(q.coverage)=2)
        or (s.slot=3 and q.target_checkpoint is null and q.principal=12000000 and q.reference_cents=1200 and cardinality(q.coverage)=3)
      ))
    );
$$;

insert into lessonlatch.pudge_slots(program_id,slot,learner_id)
values ('50000000-0000-4000-8000-000000000003',2,'714b3c03-e924-47d7-a304-b85d8f14ab54');
