insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('70000000-0000-4000-8000-000000000001', 'learner1@example.invalid', null, '{"role":"admin"}'),
  ('70000000-0000-4000-8000-000000000002', 'learner2@example.invalid', now(), '{}');

do $$
begin
  if (select count(*) from lessonlatch.learner_profiles) <> 1 then
    raise exception 'Unverified registration received a learner profile';
  end if;
  if has_function_privilege('anon', 'public.create_my_educator_profile(text)', 'execute') then
    raise exception 'Anonymous educator provisioning';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '70000000-0000-4000-8000-000000000001', true);
do $$
begin
  begin
    perform public.create_my_educator_profile('Unverified teacher');
    raise exception 'Unverified educator provisioning';
  exception when insufficient_privilege then null;
  end;
  if exists (select from lessonlatch.learner_profiles) then
    raise exception 'Cross-account learner profile exposed';
  end if;
end $$;
reset role;

update auth.users set email_confirmed_at = now()
where id = '70000000-0000-4000-8000-000000000001';

set local role authenticated;
do $$
declare first_id uuid;
begin
  if (select count(*) from lessonlatch.learner_profiles) <> 1 then
    raise exception 'Verified owner profile not visible or cross-account leak';
  end if;
  first_id := public.create_my_educator_profile('Teacher One');
  if public.create_my_educator_profile('Attempted rename') <> first_id then
    raise exception 'Duplicate educator profile';
  end if;
  perform public.my_educator_earnings();
end $$;
reset role;

do $$
begin
  if (select name from lessonlatch.educators where auth_user_id = '70000000-0000-4000-8000-000000000001') <> 'Teacher One'
     or exists (select from lessonlatch.educators where auth_user_id = '70000000-0000-4000-8000-000000000002') then
    raise exception 'Educator ownership or attribution lost';
  end if;
  if exists (select from lessonlatch.pudge_slots where learner_id in (
    '70000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002'
  )) then raise exception 'Registration granted sponsored payment authority'; end if;
end $$;
