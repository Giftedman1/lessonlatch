-- Preserve the existing per-learner budget rules behind the trusted app role.
create function lessonlatch.authorize_budget_for_learner(learner uuid, requested bigint)
returns void language plpgsql security definer set search_path='' as $$
declare
  program lessonlatch.programs;
begin
  if learner is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  select * into strict program from lessonlatch.programs where id=lessonlatch.learner_program(learner) for update;
  if requested is null or requested<0 or requested>program.maximum_budget then raise exception 'Budget exceeds allowed range'; end if;
  insert into lessonlatch.budgets as b(learner_id,program_id,limit_shannons,authorized_at)
    values(learner,program.id,requested,clock_timestamp())
    on conflict(learner_id,program_id) do update
      set limit_shannons=excluded.limit_shannons,authorized_at=excluded.authorized_at
      where b.held+b.settled<=excluded.limit_shannons;
  if not found then raise exception 'Budget cannot be lower than outstanding exposure'; end if;
end $$;

revoke all on function lessonlatch.authorize_budget_for_learner(uuid,bigint)
  from public,anon,authenticated;
grant execute on function lessonlatch.authorize_budget_for_learner(uuid,bigint)
  to lessonlatch_app;

revoke execute on function public.authorize_budget(bigint)
  from public,anon,authenticated;
