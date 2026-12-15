-- Phase 7B. Apply only to a separately approved marketplace environment.
create table lessonlatch.learner_profiles (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  suspended_at timestamptz,
  created_at timestamptz not null default now()
);
alter table lessonlatch.learner_profiles enable row level security;
revoke all on lessonlatch.learner_profiles from public, anon, authenticated;
grant select on lessonlatch.learner_profiles to authenticated;
create policy learner_profiles_own on lessonlatch.learner_profiles
  for select to authenticated using ((select auth.uid()) = auth_user_id);

create function lessonlatch.provision_learner() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.is_anonymous is false then
    insert into lessonlatch.learner_profiles (auth_user_id) values (new.id)
    on conflict (auth_user_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function lessonlatch.provision_learner() from public, anon, authenticated;
create trigger lessonlatch_registered_learner
  after insert or update of is_anonymous on auth.users
  for each row execute function lessonlatch.provision_learner();

create function public.create_my_educator_profile(display_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  educator uuid;
  normalized_name text := pg_catalog.btrim(display_name);
begin
  if caller is null or not exists (
    select 1 from auth.users u where u.id = caller
      and u.is_anonymous is false
      and (u.banned_until is null or u.banned_until <= now())
      and u.deleted_at is null and not exists (select 1 from lessonlatch.learner_profiles lp where lp.auth_user_id=u.id and lp.suspended_at is not null)
  ) then
    raise exception 'Active account required' using errcode = '42501';
  end if;
  if normalized_name is null or char_length(normalized_name) not between 2 and 100
     or normalized_name ~ '[[:cntrl:]]' then
    raise exception 'Invalid display name' using errcode = '22023';
  end if;
  insert into lessonlatch.learner_profiles (auth_user_id) values (caller)
    on conflict (auth_user_id) do nothing;
  insert into lessonlatch.educators (auth_user_id, name)
    values (caller, normalized_name) on conflict (auth_user_id) do nothing;
  select id into strict educator from lessonlatch.educators where auth_user_id = caller;
  return educator;
end;
$$;
revoke all on function public.create_my_educator_profile(text) from public, anon, authenticated;
grant execute on function public.create_my_educator_profile(text) to authenticated;
