-- Apply after marketplace publication. Bundled lesson IDs are pinned to the accepted 1.0.0 releases.
create table lessonlatch.bundled_lesson_identity (
  checkpoint_id uuid not null,
  course_id uuid not null,
  lesson text not null,
  route text not null,
  primary key (checkpoint_id,lesson)
);
alter table lessonlatch.bundled_lesson_identity enable row level security;
revoke all on lessonlatch.bundled_lesson_identity from public,anon,authenticated;
insert into lessonlatch.bundled_lesson_identity values
  ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','case','/courses/customer-churn-analysis/preview'),
  ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','profile','/courses/customer-churn-analysis/learn/preparation'),
  ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','clean','/courses/customer-churn-analysis/learn/preparation'),
  ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','validate','/courses/customer-churn-analysis/learn/preparation'),
  ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','metrics','/courses/customer-churn-analysis/learn/analysis'),
  ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','segments','/courses/customer-churn-analysis/learn/analysis'),
  ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','findings','/courses/customer-churn-analysis/learn/analysis'),
  ('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','model','/courses/customer-churn-analysis/learn/dashboard'),
  ('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','report','/courses/customer-churn-analysis/learn/dashboard'),
  ('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','decision','/courses/customer-churn-analysis/learn/dashboard'),
  ('7b9ce056-ac55-4ad3-abc1-bbf152ccbcea','3d95fdd4-1357-483e-b307-4b737bbb662d','opportunity','/courses/fiber-micropayments/preview'),
  ('70388228-18b1-44df-960b-a75e34478e38','3d95fdd4-1357-483e-b307-4b737bbb662d','ckb','/courses/fiber-micropayments/learn/foundations'),
  ('70388228-18b1-44df-960b-a75e34478e38','3d95fdd4-1357-483e-b307-4b737bbb662d','channels','/courses/fiber-micropayments/learn/foundations'),
  ('b5e16e79-7c2f-4777-ad0d-e21ab9516303','3d95fdd4-1357-483e-b307-4b737bbb662d','setup','/courses/fiber-micropayments/learn/first-payment'),
  ('b5e16e79-7c2f-4777-ad0d-e21ab9516303','3d95fdd4-1357-483e-b307-4b737bbb662d','invoice','/courses/fiber-micropayments/learn/first-payment'),
  ('650cab87-eb35-4881-8103-88bb4b224ca8','3d95fdd4-1357-483e-b307-4b737bbb662d','design','/courses/fiber-micropayments/learn/application'),
  ('650cab87-eb35-4881-8103-88bb4b224ca8','3d95fdd4-1357-483e-b307-4b737bbb662d','access','/courses/fiber-micropayments/learn/application'),
  ('7353ddfa-b25d-41db-8b38-6e3660c4ba5c','3d95fdd4-1357-483e-b307-4b737bbb662d','limits','/courses/fiber-micropayments/learn/reliability'),
  ('7353ddfa-b25d-41db-8b38-6e3660c4ba5c','3d95fdd4-1357-483e-b307-4b737bbb662d','reconcile','/courses/fiber-micropayments/learn/reliability'),
  ('7353ddfa-b25d-41db-8b38-6e3660c4ba5c','3d95fdd4-1357-483e-b307-4b737bbb662d','capstone','/courses/fiber-micropayments/learn/reliability');

create table lessonlatch.lesson_progress (
  learner_id uuid not null references auth.users(id),
  checkpoint_id uuid not null,
  course_id uuid not null,
  lesson text not null,
  completed boolean not null default false,
  last_seen timestamptz not null default clock_timestamp(),
  primary key(learner_id,checkpoint_id,lesson),
  foreign key(checkpoint_id,course_id) references lessonlatch.checkpoints(id,course_id)
);
alter table lessonlatch.lesson_progress enable row level security;
revoke all on lessonlatch.lesson_progress from public,anon,authenticated;

create function lessonlatch.lesson_route(part uuid, lesson_key text) returns text
language sql stable set search_path='' as $$
  select b.route||'#'||b.lesson from lessonlatch.bundled_lesson_identity b
    join lessonlatch.checkpoints k on k.id=b.checkpoint_id and k.course_id=b.course_id
    where b.checkpoint_id=part and b.lesson=lesson_key
  union all
  select '/courses/'||c.slug||case when k.is_preview then '/preview' else '/learn/'||k.id::text end||'#'||lesson_key
    from lessonlatch.market_release_parts mp join lessonlatch.market_releases r on r.course_id=mp.course_id
    join lessonlatch.courses c on c.id=r.course_id join lessonlatch.checkpoints k on k.id=mp.checkpoint_id
    cross join lateral jsonb_array_elements(r.document->'parts') p
    cross join lateral jsonb_array_elements(p->'lessons') with ordinality as l(value,n)
    where mp.checkpoint_id=part and p->>'key'=mp.part_key::text and lesson_key='lesson-'||l.n::text
$$;

create function public.record_market_lesson(part uuid, lesson_key text, finished boolean default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare course uuid;
begin
  if not lessonlatch.market_active(auth.uid()) or not coalesce(lesson_key ~ '^[a-z0-9-]{1,100}$',false)
    or coalesce(lessonlatch.lesson_route(part,lesson_key),'')=''
    then raise exception 'Lesson unavailable' using errcode='42501'; end if;
  select course_id into course from lessonlatch.checkpoints where id=part;
  if not lessonlatch.market_can_read_part(course,part)
    then raise exception 'Lesson unavailable' using errcode='42501'; end if;
  insert into lessonlatch.lesson_progress as p(learner_id,checkpoint_id,course_id,lesson,completed)
    values(auth.uid(),part,course,lesson_key,coalesce(finished,false))
    on conflict(learner_id,checkpoint_id,lesson) do update
      set completed=coalesce(finished,p.completed),last_seen=clock_timestamp();
  return true;
end $$;

create function public.market_lesson_progress(part uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('checkpointId',p.checkpoint_id,'courseId',p.course_id,
    'lesson',p.lesson,'completed',p.completed,'href',lessonlatch.lesson_route(p.checkpoint_id,p.lesson),
    'title',c.title,'checkpointTitle',k.title) order by p.last_seen desc,p.lesson),'[]'::jsonb)
  from lessonlatch.lesson_progress p join lessonlatch.courses c on c.id=p.course_id
  join lessonlatch.checkpoints k on k.id=p.checkpoint_id
  where p.learner_id=auth.uid() and lessonlatch.market_active(auth.uid())
    and (part is null or p.checkpoint_id=part)
    and lessonlatch.market_can_read_part(p.course_id,p.checkpoint_id)
    and lessonlatch.lesson_route(p.checkpoint_id,p.lesson) is not null
$$;
revoke execute on function lessonlatch.lesson_route(uuid,text),
  public.record_market_lesson(uuid,text,boolean),public.market_lesson_progress(uuid)
  from public,anon,authenticated;
grant execute on function public.record_market_lesson(uuid,text,boolean),public.market_lesson_progress(uuid)
  to authenticated;
