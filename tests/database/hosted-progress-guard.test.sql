
-- Run after the foundational schema and proposed hosted progress guard.
insert into auth.users(id,email) values
  ('61a00000-0000-4000-8000-000000000001','progress-test@example.invalid');

set local role authenticated;
select set_config('request.jwt.claim.sub','61a00000-0000-4000-8000-000000000001',true);
do $$
begin
  begin
    perform public.set_checkpoint_progress('30000000-0000-4000-8000-000000000001',true);
    raise exception 'A signed-in client can still mutate progress';
  exception when insufficient_privilege then null;
  end;
  if has_function_privilege(current_user,'lessonlatch.set_checkpoint_progress_for_learner(uuid,uuid)','execute')
    or has_function_privilege('anon','public.set_checkpoint_progress(uuid,boolean)','execute')
    or has_table_privilege(current_user,'lessonlatch.learning_progress','insert,update,delete')
  then raise exception 'Progress write grants are too broad'; end if;
  if public.my_learning_progress() <> '[]'::jsonb then raise exception 'Denied write changed progress'; end if;
end $$;
reset role;

set local role lessonlatch_app;
do $$
declare
  learner constant uuid := '61a00000-0000-4000-8000-000000000001';
  preview constant uuid := '30000000-0000-4000-8000-000000000001';
  paid constant uuid := '30000000-0000-4000-8000-000000000002';
begin
  if not (lessonlatch.set_checkpoint_progress_for_learner(learner,preview)->>'completed')::boolean
    then raise exception 'Trusted preview write did not complete'; end if;
  perform lessonlatch.set_checkpoint_progress_for_learner(learner,preview);
  begin
    perform lessonlatch.set_checkpoint_progress_for_learner(learner,paid);
    raise exception 'Trusted write bypassed missing entitlement';
  exception when insufficient_privilege then null;
  end;
  begin
    perform lessonlatch.set_checkpoint_progress_for_learner(null,preview);
    raise exception 'Anonymous trusted write was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role authenticated;
do $$
begin
  if jsonb_array_length(public.my_learning_progress()) <> 1
  then raise exception 'Trusted preview progress did not persist exactly once'; end if;
end $$;
reset role;
