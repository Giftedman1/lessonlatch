-- Own-account RPCs and private Storage access checks.
create function public.demo_catalog() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'slug',c.slug,'title',c.title,'summary',c.summary,'educator',e.name,
    'learnToOwn',c.learn_to_own,'fullCents',v.full_cents::text,'fullShannons',v.full_shannons::text,
    'checkpoints',(select jsonb_agg(jsonb_build_object(
      'id',k.id,'title',k.title,'summary',k.summary,'preview',k.is_preview,
      'cents',coalesce(p.cents,0)::text,'shannons',coalesce(p.shannons,0)::text,
      'guidance',coalesce((select jsonb_agg(r.guidance order by r.prerequisite_id)
        from lessonlatch.prerequisites r where r.checkpoint_id=k.id),'[]'::jsonb)
    ) order by k.ordinal) from lessonlatch.checkpoints k
      left join lessonlatch.checkpoint_prices p on p.checkpoint_id=k.id and p.price_version_id=v.id
      where k.course_id=c.id)
  ) order by c.slug),'[]'::jsonb)
  from lessonlatch.courses c join lessonlatch.educators e on e.id=c.educator_id
  join lessonlatch.price_versions v on v.course_id=c.id and v.published
  where c.published;
$$;

create function public.my_budget() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('authorized',b.authorized_at is not null,'maximum',p.maximum_budget::text,
    'suggested',p.suggested_budget::text,'limit',b.limit_shannons::text,
    'held',coalesce(b.held,0)::text,'settled',coalesce(b.settled,0)::text)
  from lessonlatch.programs p left join lessonlatch.budgets b on b.program_id=p.id and b.learner_id=(select auth.uid())
  where p.name='Pudge demonstration' and (select auth.uid()) is not null;
$$;

create function public.authorize_budget(limit_shannons bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  learner uuid := auth.uid();
  requested alias for $1;
  program lessonlatch.programs;
begin
  if learner is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  select * into strict program from lessonlatch.programs where name='Pudge demonstration' for update;
  if requested is null or requested<0 or requested>program.maximum_budget then raise exception 'Budget exceeds allowed range'; end if;
  insert into lessonlatch.budgets as b(learner_id,program_id,limit_shannons,authorized_at)
    values(learner,program.id,requested,clock_timestamp())
    on conflict(learner_id,program_id) do update
      set limit_shannons=excluded.limit_shannons,authorized_at=excluded.authorized_at
      where b.held+b.settled<=excluded.limit_shannons;
  if not found then raise exception 'Budget cannot be lower than outstanding exposure'; end if;
  return public.my_budget();
end $$;

create function public.my_educator_earnings() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare educator uuid;
begin
  select id into educator from lessonlatch.educators where auth_user_id=(select auth.uid());
  if educator is null then raise exception 'Educator access required' using errcode='42501'; end if;
  return (select jsonb_build_object(
    'settlements',count(*),
    'grossCents',coalesce(sum(reference_cents),0)::text,
    'grossShannons',coalesce(sum(principal),0)::text,
    'illustrativeCommissionCents',coalesce(sum(commission_cents),0)::text,
    'illustrativeCommissionShannons',coalesce(sum(commission_shannons),0)::text,
    'hypotheticalNetCents',coalesce(sum(reference_cents-commission_cents),0)::text,
    'hypotheticalNetShannons',coalesce(sum(principal-commission_shannons),0)::text)
    from lessonlatch.receipts where educator_id=educator);
end $$;

create function public.my_learning_progress() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('checkpointId',checkpoint_id,'completed',completed)
    order by checkpoint_id),'[]'::jsonb)
  from lessonlatch.learning_progress where learner_id=(select auth.uid());
$$;

create function public.set_checkpoint_progress(checkpoint uuid, completed boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  learner uuid := auth.uid();
  done alias for $2;
begin
  if learner is null or done is null or not exists (
    select 1 from lessonlatch.checkpoints k join lessonlatch.courses c on c.id=k.course_id
    where k.id=checkpoint and ((c.published and k.is_preview) or exists(
      select 1 from lessonlatch.entitlements e where e.checkpoint_id=k.id and e.learner_id=learner
    ))) then raise exception 'Checkpoint access required' using errcode='42501'; end if;
  insert into lessonlatch.learning_progress(learner_id,checkpoint_id,completed)
  values(learner,checkpoint,done)
  on conflict(learner_id,checkpoint_id) do update set completed=excluded.completed,updated_at=clock_timestamp();
  return jsonb_build_object('checkpointId',checkpoint,'completed',done);
end $$;

create function public.can_read_lesson_asset(bucket text, object_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select bucket='lessonlatch-content' and (select auth.uid()) is not null and exists (
    select 1 from lessonlatch.assets a join lessonlatch.checkpoints k on k.id=a.checkpoint_id
      join lessonlatch.courses c on c.id=k.course_id
    where a.object_key=object_name and a.published and (
      (c.published and k.is_preview) or exists (
        select 1 from lessonlatch.entitlements e where e.learner_id=(select auth.uid()) and e.checkpoint_id=k.id
      )
    )
  );
$$;
create function public.content_location(asset uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('bucket','lessonlatch-content','key',a.object_key)
  from lessonlatch.assets a where a.id=asset and public.can_read_lesson_asset('lessonlatch-content',a.object_key);
$$;

insert into storage.buckets(id,name,public) values('lessonlatch-content','lessonlatch-content',false)
on conflict(id) do nothing;
do $$
begin
  if exists(select 1 from storage.buckets where id='lessonlatch-content' and public is distinct from false) then
    raise exception 'LessonLatch content bucket must be private';
  end if;
end $$;
create policy lessonlatch_paid_asset_reads on storage.objects
for select to authenticated using (bucket_id='lessonlatch-content'
  and public.can_read_lesson_asset(bucket_id,name));

revoke execute on function public.demo_catalog() from public, anon, authenticated;
grant execute on function public.demo_catalog() to anon, authenticated;
revoke execute on function public.my_budget(),public.authorize_budget(bigint),public.my_educator_earnings(),
  public.my_learning_progress(),public.set_checkpoint_progress(uuid,boolean),public.content_location(uuid),
  public.can_read_lesson_asset(text,text) from public, anon, authenticated;
grant execute on function public.my_budget(),public.authorize_budget(bigint),public.my_educator_earnings(),
  public.my_learning_progress(),public.set_checkpoint_progress(uuid,boolean),public.content_location(uuid),
  public.can_read_lesson_asset(text,text) to authenticated;
