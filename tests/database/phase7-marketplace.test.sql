-- Disposable schema only. Ledger rows below are synthetic authorization fixtures.
insert into auth.users(id,email) values ('70000000-0000-4000-8000-000000000003','admin@example.invalid');
insert into lessonlatch.market_admins values('70000000-0000-4000-8000-000000000003');

create temporary table fixture_state(key text primary key,value text not null);
grant all on fixture_state to authenticated,anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);
select public.market_author('profile',null,null,'{"name":"Teacher One","bio":"An independent teacher.","expertise":"Writing"}');
insert into fixture_state values('draft',(public.market_author('new')->>'id'));
select public.market_author('save',(select value::uuid from fixture_state where key='draft'),1,
  '{"slug":"fiction-workshop","title":"Fiction workshop","summary":"Write a short story for a portfolio.","category":"Creative writing","difficulty":"Beginner","objectives":"Draft a convincing character and scene.","parts":[
    {"key":"71000000-0000-4000-8000-000000000001","title":"Introduction","summary":"Set a writing goal.","preview":true,"cents":"0","shannons":"0","lessons":[{"title":"Welcome","body":"Start with a character and a goal."}]},
    {"key":"71000000-0000-4000-8000-000000000002","title":"First scene","summary":"Draft the opening.","preview":false,"cents":"200","shannons":"2000000","lessons":[{"title":"Draft a scene","body":"PRIVATE SCENE EXERCISE"}]},
    {"key":"71000000-0000-4000-8000-000000000003","title":"Revision","summary":"Revise the opening.","preview":false,"cents":"300","shannons":"3000000","lessons":[{"title":"Revise a scene","body":"PRIVATE REVISION EXERCISE"}]}]}');
do $$
begin
  begin perform public.market_moderate('approve',(select value::uuid from fixture_state where key='draft'),2,'Self approval');
    raise exception 'Educator approved their own draft'; exception when insufficient_privilege then null; end;
  begin perform public.market_author('submit',(select value::uuid from fixture_state where key='draft'),2);
    raise exception 'Missing cover accepted'; exception when invalid_parameter_value then null; end;
end $$;
reset role;
insert into storage.objects(bucket_id,name)
select 'lessonlatch-marketplace',value||'/72000000-0000-4000-8000-000000000001/'||repeat('a',64)||'-100.png' from fixture_state where key='draft'
union all
select 'lessonlatch-marketplace',value||'/72000000-0000-4000-8000-000000000002/'||repeat('b',64)||'-100.txt' from fixture_state where key='draft';
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000002',true);
do $$
begin
  begin perform public.market_workspace('draft',(select value::uuid from fixture_state where key='draft'));
    raise exception 'Another learner accessed a draft'; exception when insufficient_privilege then null; end;
  begin perform public.market_attach((select value::uuid from fixture_state where key='draft'),2,
    '72000000-0000-4000-8000-000000000001','cover','cover.png','image/png',100,repeat('a',64));
    raise exception 'Another learner attached a resource'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);
select public.market_attach((select value::uuid from fixture_state where key='draft'),2,
    '72000000-0000-4000-8000-000000000001','cover','cover.png','image/png',100,repeat('a',64));
select public.market_attach((select value::uuid from fixture_state where key='draft'),3,
    '72000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000002','exercise.txt','text/plain',100,repeat('b',64));
select public.market_author('submit',(select value::uuid from fixture_state where key='draft'),4);
do $$
begin
  begin perform public.market_author('save',(select value::uuid from fixture_state where key='draft'),5,'{}');
    raise exception 'A pending revision was changed'; exception when serialization_failure then null; end;
  if public.market_file('72000000-0000-4000-8000-000000000002',false) is not null then raise exception 'Unpublished file leaked'; end if;
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000003',true);
do $$
begin
  if jsonb_array_length(public.market_workspace('admin')->'queue')<>1 then raise exception 'Empty admin queue'; end if;
  if public.market_workspace('draft',(select value::uuid from fixture_state where key='draft')) is null then raise exception 'Missing admin preview'; end if;
  begin perform public.market_moderate('approve',(select value::uuid from fixture_state where key='draft'),4,'Stale approval');
    raise exception 'Stale approval succeeded'; exception when serialization_failure then null; end;
end $$;
select public.market_moderate('reject',(select value::uuid from fixture_state where key='draft'),5,'Please confirm the scope.');
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);
select public.market_author('save',(select value::uuid from fixture_state where key='draft'),6,
  (public.market_workspace('draft',(select value::uuid from fixture_state where key='draft'))->'document')||'{"summary":"Write a short story for a portfolio in two steps."}');
select public.market_author('submit',(select value::uuid from fixture_state where key='draft'),7);
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000003',true);
insert into fixture_state values('course',public.market_moderate('approve',(select value::uuid from fixture_state where key='draft'),8,'Revision reviewed.')->>'courseId');
reset role;
insert into fixture_state select case when is_preview then 'preview' else 'paid' end,id::text
  from lessonlatch.checkpoints where course_id=(select value::uuid from fixture_state where key='course') and ordinal<3;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$
begin
  if public.market_content('fiction-workshop') is null or public.market_content('fiction-workshop')::text like '%PRIVATE SCENE%' then raise exception 'Public manifest failed or leaked paid text'; end if;
  if public.demo_catalog()::text not like '%fiction-workshop%' then raise exception 'New course did not appear dynamically'; end if;
  if public.market_content('fiction-workshop',(select value::uuid from fixture_state where key='preview')) is null then raise exception 'Free preview hidden'; end if;
  if public.market_file('72000000-0000-4000-8000-000000000001',false) is null then raise exception 'Cover inaccessible'; end if;
  if public.market_content('fiction-workshop',(select value::uuid from fixture_state where key='paid')) is not null or
    public.market_file('72000000-0000-4000-8000-000000000002',false) is not null then raise exception 'Paid content leaked'; end if;
end $$;
reset role;

do $$
declare course uuid:=(select value::uuid from fixture_state where key='course'); cp uuid:=(select value::uuid from fixture_state where key='paid');
  learner uuid:='70000000-0000-4000-8000-000000000002'; v uuid; e uuid; p uuid; q uuid; purchase uuid;
begin
  select id into v from lessonlatch.price_versions where course_id=course;
  select educator_id into e from lessonlatch.courses where id=course;
  insert into lessonlatch.programs(name,mode,checkout_enabled,genesis,payer_identity,merchant_identity,channel_id)
    values('Marketplace authorization fixture','pudge',true,'test-genesis','test-payer','test-merchant','test-channel') returning id into p;
  insert into lessonlatch.learner_price_versions(learner_id,course_id,price_version_id) values(learner,course,v);
  begin
    insert into lessonlatch.quotes(learner_id,program_id,course_id,price_version_id,target_checkpoint,coverage,reference_cents,principal,fee_cap,expires_at)
      values(learner,p,course,v,cp,array[cp],200,2000000,1000,now()+interval '5 minutes');
    raise exception 'Unarmed marketplace admitted a quote'; exception when insufficient_privilege then null;
  end;
  update lessonlatch.market_control set program_id=p,payment_open=true;
  insert into lessonlatch.budgets(learner_id,program_id,limit_shannons,authorized_at) values(learner,p,9000000,now());
  insert into lessonlatch.quotes(learner_id,program_id,course_id,price_version_id,target_checkpoint,coverage,reference_cents,principal,fee_cap,expires_at)
    values(learner,p,course,v,cp,array[cp],200,2000000,1000,now()+interval '5 minutes') returning id into q;
  insert into lessonlatch.intents(quote_id,learner_id,program_id,course_id,idempotency_key,status)
    values(q,learner,p,course,'fixture-owned','fulfilled') returning id into purchase;
  insert into lessonlatch.receipts(intent_id,learner_id,course_id,educator_id,price_version_id,genesis,payment_hash,
      merchant_identity,reference_cents,principal,commission_cents,commission_shannons,payer_fee)
    values(purchase,learner,course,e,v,'test-genesis','0x'||repeat('a',64),'test-merchant',200,2000000,24,240000,0);
  insert into lessonlatch.entitlements(learner_id,checkpoint_id,course_id,receipt_id) values(learner,cp,course,purchase);
  begin update lessonlatch.market_releases set revision=99 where course_id=course;
    raise exception 'Published version mutated'; exception when object_not_in_prerequisite_state then null; end;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000003',true);
select public.market_moderate('stop_payments',null,null,'Exercise platform stop.');
select public.market_moderate('suspend_sales',(select value::uuid from fixture_state where key='course'),null,'Exercise sales suspension.');
select public.market_moderate('delist',(select value::uuid from fixture_state where key='course'),null,'Exercise course delisting.');
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000002',true);
do $$
begin
  if public.market_content('fiction-workshop') is not null then raise exception 'Delisted overview remains public'; end if;
  if jsonb_array_length(public.market_owned_routes())<>1 or
    public.market_content('fiction-workshop',(select value::uuid from fixture_state where key='paid')) is null or
    public.market_file('72000000-0000-4000-8000-000000000002',false) is null then raise exception 'Delisting revoked ownership'; end if;
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);
do $$
begin
  if public.market_content('fiction-workshop',(select value::uuid from fixture_state where key='paid')) is not null
    then raise exception 'Cross-account paid content exposed'; end if;
  if public.market_educator_earnings()->>'grossCents'<>'200' or public.market_educator_earnings()->>'illustrativeCommissionCents'<>'24' or public.market_educator_earnings()->>'hypotheticalNetCents'<>'176' then raise exception 'Marketplace earnings attribution failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000003',true);
select public.market_moderate('suspend_account','70000000-0000-4000-8000-000000000002',null,'Exercise account suspension.');
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000002',true);
do $$
begin
  if public.market_file('72000000-0000-4000-8000-000000000002',false) is not null then raise exception 'Suspended account downloaded'; end if;
end $$;
reset role;
do $$
begin
  if (select count(*) from lessonlatch.market_audit)<>8 or not exists(
    select from lessonlatch.entitlements where learner_id='70000000-0000-4000-8000-000000000002'
  ) then raise exception 'Audit or retained entitlement failed'; end if;
end $$;
