-- Route progress writes through the trusted app role, which checks read-only mode.
create function lessonlatch.set_checkpoint_progress_for_learner(learner uuid, checkpoint uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if learner is null or not exists (
    select 1 from lessonlatch.checkpoints k join lessonlatch.courses c on c.id=k.course_id
    where k.id=checkpoint and ((c.published and k.is_preview) or exists(
      select 1 from lessonlatch.entitlements e where e.checkpoint_id=k.id and e.learner_id=learner
    ))
  ) then raise exception 'Checkpoint access required' using errcode='42501'; end if;

  insert into lessonlatch.learning_progress(learner_id,checkpoint_id,completed)
  values(learner,checkpoint,true)
  on conflict(learner_id,checkpoint_id) do update set completed=excluded.completed,updated_at=clock_timestamp();
  return jsonb_build_object('checkpointId',checkpoint,'completed',true);
end $$;

revoke all on function lessonlatch.set_checkpoint_progress_for_learner(uuid,uuid)
  from public,anon,authenticated;
grant execute on function lessonlatch.set_checkpoint_progress_for_learner(uuid,uuid)
  to lessonlatch_app;
revoke execute on function public.set_checkpoint_progress(uuid,boolean)
  from public,anon,authenticated;
