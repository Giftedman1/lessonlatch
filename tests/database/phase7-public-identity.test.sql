insert into auth.users (id,email,email_confirmed_at,raw_user_meta_data)
values ('70000000-0000-4000-8000-000000000001','learner1@example.invalid',null,'{"role":"admin"}'),
       ('70000000-0000-4000-8000-000000000002','learner2@example.invalid',null,'{}');
do $$
begin
  if (select count(*) from lessonlatch.learner_profiles)<>2 then
    raise exception 'Learner profiles must not depend on email ownership';
  end if;
  if has_function_privilege('anon','public.create_my_educator_profile(text)','execute')
    then raise exception 'Anonymous educator provisioning'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);
do $$
declare linked uuid;
begin
  if (select count(*) from lessonlatch.learner_profiles)<>1 then raise exception 'Profile isolation failed'; end if;
  linked:=public.create_my_educator_profile('Teacher One');
  if public.create_my_educator_profile('Attempted rename')<>linked then raise exception 'Duplicate educator'; end if;
  if (public.market_workspace('role')->>'admin')::boolean then raise exception 'User metadata conferred admin'; end if;
end $$;
reset role;
do $$
begin
  if (select name from lessonlatch.educators where auth_user_id='70000000-0000-4000-8000-000000000001')<>'Teacher One'
    or exists(select from lessonlatch.educators where auth_user_id='70000000-0000-4000-8000-000000000002')
    then raise exception 'Educator isolation failed'; end if;
  if exists(select from lessonlatch.pudge_slots where learner_id in (
    '70000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002'))
    then raise exception 'Registration conferred payment authority'; end if;
end $$;
