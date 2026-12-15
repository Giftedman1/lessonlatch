-- Use only in the disconnected restored clone. Roll back every synthetic row and policy change.
begin;
set local statement_timeout='15s';
do $$
begin
  if not exists(select from pg_roles where rolname='lessonlatch_demo') then
    create role lessonlatch_demo nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
  end if;
end $$;
alter role lessonlatch_demo nologin;
revoke usage on schema lessonlatch from lessonlatch_demo;
revoke execute on all functions in schema lessonlatch from lessonlatch_demo;

create temp table recovery_fixture(key text primary key, value bigint);
insert into recovery_fixture values
  ('private_assets',(select count(*) from storage.objects)),
  ('historical_receipts',(select count(*) from lessonlatch.receipts where genesis='simulation-network')),
  ('historical_entitlements',(select count(*) from lessonlatch.entitlements));
create temp table fixture_paid_resource as
  select distinct a.object_key from lessonlatch.assets a
  join lessonlatch.checkpoints k on k.id=a.checkpoint_id where not k.is_preview and a.published;
grant select on fixture_paid_resource to authenticated;
do $$
begin
  if (select value from recovery_fixture where key='private_assets')<>59
    or (select value from recovery_fixture where key='historical_receipts')<>10
    or (select value from recovery_fixture where key='historical_entitlements')<>25
    then raise exception 'Restored sandbox data does not match preservation baseline'; end if;
  if (select rolcanlogin from pg_roles where rolname='lessonlatch_demo')
    or has_schema_privilege('lessonlatch_demo','lessonlatch','usage')
    or has_function_privilege('lessonlatch_demo','lessonlatch.sim_report(uuid,uuid,uuid,bigint,uuid,jsonb)','execute')
    or has_function_privilege('lessonlatch_market_worker','lessonlatch.sim_claim(uuid,uuid)','execute')
    or has_function_privilege('authenticated','lessonlatch.market_worker_claim(uuid,uuid)','execute')
    then raise exception 'Simulator or payment role crossed its expected boundary'; end if;
  if exists(select from lessonlatch.market_admins)
    or exists(select from lessonlatch.market_control where payment_open or program_id is not null)
    then raise exception 'Migration armed or seeded privileged access'; end if;
end $$;
-- Existing identities are retained under local quarantine. Public registration creates separate profiles.
insert into lessonlatch.learner_profiles(auth_user_id,suspended_at)
  select id,clock_timestamp() from auth.users on conflict(auth_user_id)
  do update set suspended_at=excluded.suspended_at;
insert into auth.users(id,email) values
 ('a2000000-0000-4000-8000-000000000001','new-learner@fixture.invalid'),
 ('a2000000-0000-4000-8000-000000000002','founder-admin@fixture.invalid');
insert into lessonlatch.market_admins values('a2000000-0000-4000-8000-000000000002');

insert into lessonlatch.programs(name,mode,genesis,payer_identity,merchant_identity,channel_id)
values('Marketplace sponsored Pudge','pudge','0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606',
  'dummy-payer','dummy-merchant','dummy-channel');
update lessonlatch.market_control set program_id=(select id from lessonlatch.programs where name='Marketplace sponsored Pudge');

set local role anon;
do $$
begin
  if exists(select from storage.objects) then raise exception 'Anonymous private Storage access'; end if;
  if public.demo_catalog() is null then raise exception 'Public catalogue unavailable'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000001',true);
do $$
begin
  if exists(select from storage.objects o join fixture_paid_resource f on f.object_key=o.name
    where o.bucket_id='lessonlatch-content') or public.market_purchase_activity()<>'[]'::jsonb
    then raise exception 'Fresh learner can see archived protected data'; end if;
  if public.market_workspace('role')->>'admin' is distinct from 'false'
    then raise exception 'Public registration produced administrator access'; end if;
  if public.market_quote('20000000-0000-4000-8000-000000000001')->>'error' is distinct from 'checkout_paused'
    then raise exception 'Unarmed program accepted purchase quote'; end if;
end $$;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000002',true);
do $$
begin
  if public.market_workspace('role')->>'admin' is distinct from 'true'
    then raise exception 'Verified administrator unavailable'; end if;
  perform public.market_moderate('stop_payments',null,null,'Disposable recovery containment verification');
end $$;
reset role;
rollback;
select 'combined_transition_verified';
