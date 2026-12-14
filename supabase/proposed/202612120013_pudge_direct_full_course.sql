-- Phase 4F proposal. Apply only as one reviewed transaction following migration 012.
-- The approved Auth UUID must be explicitly supplied by the migration operator.
select pg_catalog.pg_advisory_xact_lock(60421301);

create function lessonlatch.pudge_full_course_new_learner(learner uuid) returns boolean
language sql stable set search_path='' as $$
  select learner is not null
    and not exists(select 1 from lessonlatch.simulation_members m where m.learner_id=learner)
    and not exists(select 1 from lessonlatch.intents i where i.learner_id=learner)
    and not exists(select 1 from lessonlatch.receipts r where r.learner_id=learner)
    and not exists(select 1 from lessonlatch.entitlements e where e.learner_id=learner);
$$;
revoke all on function lessonlatch.pudge_full_course_new_learner(uuid)
  from public,anon,authenticated,lessonlatch_app;

do $$
declare
  fixture uuid := nullif(current_setting('lessonlatch.phase4f_learner',true),'')::uuid;
begin
  if not exists(select 1 from auth.users u where u.id=fixture
    and lower(u.email)='lessonlatch-pudge-full-course@example.invalid'
    and u.email_confirmed_at is not null)
    or not lessonlatch.pudge_full_course_new_learner(fixture)
    or exists(select 1 from lessonlatch.pudge_slots where learner_id=fixture)
    or exists(select 1 from lessonlatch.budgets where learner_id=fixture)
    or exists(select 1 from lessonlatch.learner_price_versions where learner_id=fixture)
  then raise exception 'Phase 4F requires the approved confirmed and unused Auth identity'; end if;

  if (select count(*) from lessonlatch.programs where mode='pudge'
      and not checkout_enabled and not lessonlatch.pudge_armed(id))<>2
    or exists(select 1 from lessonlatch.pudge_window where armed_until>clock_timestamp())
    or (select amount from lessonlatch.pudge_exposure where single) is distinct from 15001000::bigint
    or (select count(*) from lessonlatch.pudge_slots where program_id='50000000-0000-4000-8000-000000000003')<>2
    or not exists(select 1 from lessonlatch.programs where id='50000000-0000-4000-8000-000000000003'
      and global_cap=12001000 and global_held=0 and global_settled=12000000)
    or (select count(*) from lessonlatch.pudge_slots s
      join lessonlatch.intents i on i.id=s.intent_id and i.learner_id=s.learner_id
      join lessonlatch.receipts r on r.intent_id=i.id
      join lessonlatch.pudge_issue_identities h on h.intent_id=i.id and h.expected_hash=r.payment_hash
      join lessonlatch.attempts a on a.intent_id=i.id and a.invoice_hash=r.payment_hash
      join lessonlatch.jobs j on j.intent_id=i.id
      where s.program_id='50000000-0000-4000-8000-000000000003'
        and s.slot in (1,2) and s.learner_id='714b3c03-e924-47d7-a304-b85d8f14ab54'
        and a.state='settled' and j.finished and i.status='fulfilled' and r.payer_fee=0
        and ((s.slot=1 and r.principal=3000000) or (s.slot=2 and r.principal=9000000)))<>2
    or not exists(select 1 from lessonlatch.price_versions v
      join lessonlatch.courses c on c.id=v.course_id
      where v.id='40000000-0000-4000-8000-000000000001'
        and c.id='20000000-0000-4000-8000-000000000001'
        and v.published and c.published and v.full_cents=1200 and v.full_shannons=12000000)
  then raise exception 'Phase 4F requires the disarmed Phase 4E settlement and price baseline'; end if;
end $$;

alter table lessonlatch.pudge_slots drop constraint pudge_scoped_slot;
alter table lessonlatch.pudge_slots add constraint pudge_scoped_slot check (
  program_id='50000000-0000-4000-8000-000000000002'
  or (program_id='50000000-0000-4000-8000-000000000003' and (
    slot=1 or (slot=2 and learner_id='714b3c03-e924-47d7-a304-b85d8f14ab54')
    or (slot=3 and learner_id<>'714b3c03-e924-47d7-a304-b85d8f14ab54')
  )));

-- Existing settled principal plus precisely one fee-inclusive purchase.
-- The shared 1,000,000,000-shannon guard is unchanged.
update lessonlatch.programs set global_cap=24001000
where id='50000000-0000-4000-8000-000000000003';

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
      and p.global_cap=24001000 and p.liquidity_floor=500000000
      and p.invoice_seconds=600 and p.quote_seconds=120 and p.review_seconds=300
    ));
$$;

create or replace function lessonlatch.pudge_armed(program uuid) returns boolean
language sql volatile set search_path='' as $$
  select coalesce((lessonlatch.pudge_program(program)).checkout_enabled,false)
    and exists(select 1 from lessonlatch.pudge_window w where w.program_id=program and w.armed_until>clock_timestamp())
    and (select count(*) from lessonlatch.pudge_slots s where s.program_id=program)
      = 3;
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
      or (q.program_id='50000000-0000-4000-8000-000000000003' and s.slot=3
        and q.price_version_id='40000000-0000-4000-8000-000000000001'
        and q.target_checkpoint is null and q.principal=12000000 and q.reference_cents=1200
        and q.coverage=array['30000000-0000-4000-8000-000000000002'::uuid,
          '30000000-0000-4000-8000-000000000003'::uuid,'30000000-0000-4000-8000-000000000004'::uuid]
        and lessonlatch.pudge_full_course_new_learner(q.learner_id))
      or (q.program_id=(lessonlatch.pudge_program()).id and (
        (s.slot=2 and q.target_checkpoint is null and q.principal=9000000 and q.reference_cents=900 and cardinality(q.coverage)=2)
        or (s.slot=3 and q.target_checkpoint is null and q.principal=12000000 and q.reference_cents=1200 and cardinality(q.coverage)=3)
      ))
    );
$$;

insert into lessonlatch.pudge_slots(program_id,slot,learner_id)
values ('50000000-0000-4000-8000-000000000003',3,
  current_setting('lessonlatch.phase4f_learner')::uuid);

insert into lessonlatch.learner_price_versions(learner_id,course_id,price_version_id)
values (current_setting('lessonlatch.phase4f_learner')::uuid,
  '20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001');
