-- Apply only on the separately approved marketplace target after 202612120016.
alter table lessonlatch.educators
  add column bio text not null default '' check (char_length(bio)<=2000),
  add column expertise text not null default '' check (char_length(expertise)<=300);

create table lessonlatch.market_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table lessonlatch.market_drafts (
  id uuid primary key default gen_random_uuid(),
  educator_id uuid not null references lessonlatch.educators,
  revision integer not null default 1,
  stage text not null default 'draft' check (stage in ('draft','submitted','rejected','published')),
  document jsonb not null default '{}' check (jsonb_typeof(document)='object' and octet_length(document::text)<=240000),
  feedback text not null default '',
  supersedes uuid unique references lessonlatch.courses,
  submitted_at timestamptz
);
create table lessonlatch.market_files (
  id uuid primary key,
  draft_id uuid not null references lessonlatch.market_drafts,
  slot text not null,
  name text not null,
  object_key text not null unique,
  mime text not null check (mime in ('image/png','text/plain')),
  bytes integer not null check (bytes between 1 and 512000),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$')
);
create table lessonlatch.market_releases (
  course_id uuid primary key references lessonlatch.courses,
  draft_id uuid unique not null references lessonlatch.market_drafts,
  revision integer not null,
  document jsonb not null,
  sales_suspended boolean not null default false,
  published_at timestamptz not null default clock_timestamp()
);
create table lessonlatch.market_release_parts (
  course_id uuid not null references lessonlatch.market_releases,
  checkpoint_id uuid primary key references lessonlatch.checkpoints,
  part_key uuid not null,
  unique (course_id,part_key)
);
create table lessonlatch.market_release_files (
  file_id uuid primary key references lessonlatch.market_files,
  course_id uuid not null references lessonlatch.market_releases,
  checkpoint_id uuid references lessonlatch.checkpoints
);
create table lessonlatch.market_control (
  singleton boolean primary key default true check (singleton),
  program_id uuid references lessonlatch.programs,
  payment_open boolean not null default false check (not payment_open or program_id is not null)
);
insert into lessonlatch.market_control default values;
create table lessonlatch.market_audit (
  id bigint generated always as identity primary key,
  actor uuid not null,
  action text not null,
  target uuid,
  revision integer,
  reason text not null,
  recorded_at timestamptz not null default clock_timestamp()
);

do $$
declare t text;
begin
  foreach t in array array['market_admins','market_drafts','market_files','market_releases',
    'market_release_parts','market_release_files','market_control','market_audit'] loop
    execute format('alter table lessonlatch.%I enable row level security',t);
    execute format('revoke all on lessonlatch.%I from public,anon,authenticated',t);
  end loop;
end $$;

insert into storage.buckets(id,name,public) values('lessonlatch-marketplace','lessonlatch-marketplace',false);
-- No anon/authenticated object policies are granted. A server-side verified upload and
-- an application download route mediate access. Block broad pre-existing policies too.
create policy market_no_direct_auth on storage.objects as restrictive for all to anon,authenticated
  using(bucket_id <> 'lessonlatch-marketplace') with check(bucket_id <> 'lessonlatch-marketplace');

create function lessonlatch.market_active(account uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from auth.users u join lessonlatch.learner_profiles p on p.auth_user_id=u.id
    where u.id=account and not u.is_anonymous and u.deleted_at is null and p.suspended_at is null
      and (u.banned_until is null or u.banned_until<=now()))
$$;
create function lessonlatch.market_admin() returns boolean language sql stable set search_path='' as $$
  select lessonlatch.market_active(auth.uid()) and exists(select from lessonlatch.market_admins where user_id=auth.uid())
$$;
create function lessonlatch.market_text(value jsonb, minimum int, maximum int) returns boolean
language sql immutable set search_path='' as $$
  select coalesce(jsonb_typeof(value)='string' and
    char_length(btrim(value#>>'{}')) between minimum and maximum,false)
$$;
create function lessonlatch.market_snapshot_valid(doc jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare part jsonb; entry jsonb; keys uuid[] := '{}'; key uuid; previews int:=0; paid int:=0;
begin
  if not lessonlatch.market_text(doc->'title',2,120) or not lessonlatch.market_text(doc->'summary',10,4000)
    or not lessonlatch.market_text(doc->'category',2,80) or not lessonlatch.market_text(doc->'objectives',5,4000)
    or coalesce(doc->>'slug','') !~ '^[a-z0-9]{2,24}(-[a-z0-9]{1,24}){0,4}$'
    or length(doc->>'slug')>70 or coalesce(doc->>'difficulty','') not in ('Beginner','Intermediate','Advanced')
    or coalesce(jsonb_typeof(doc->'parts'),'null') <> 'array' then return false; end if;
  if jsonb_array_length(doc->'parts') not between 2 and 12 then return false; end if;
  for part in select value from jsonb_array_elements(doc->'parts') loop
    if coalesce(part->>'key','') !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
      or not lessonlatch.market_text(part->'title',2,120) or not lessonlatch.market_text(part->'summary',2,1200)
      or coalesce(jsonb_typeof(part->'preview'),'null') <> 'boolean'
      or coalesce(jsonb_typeof(part->'lessons'),'null') <> 'array' then return false; end if;
    key := (part->>'key')::uuid;
    if key=any(keys) or jsonb_array_length(part->'lessons') not between 1 and 12 then return false; end if;
    keys:=array_append(keys,key);
    if (part->>'preview')::boolean then
      previews:=previews+1;
      if part->>'cents' is distinct from '0' or part->>'shannons' is distinct from '0' then return false; end if;
    else
      paid:=paid+1;
      if coalesce(part->>'cents','') !~ '^[1-9][0-9]{0,5}$'
        or coalesce(part->>'shannons','') !~ '^[1-9][0-9]{0,14}$' then return false; end if;
    end if;
    for entry in select value from jsonb_array_elements(part->'lessons') loop
      if not lessonlatch.market_text(entry->'title',2,120) or not lessonlatch.market_text(entry->'body',5,16000)
      then return false; end if;
    end loop;
  end loop;
  return previews=1 and paid>=1;
end $$;

create function lessonlatch.market_lock(draft uuid, expected int, owner_id uuid, stages text[])
returns lessonlatch.market_drafts language plpgsql set search_path='' as $$
declare item lessonlatch.market_drafts;
begin
  select * into item from lessonlatch.market_drafts d where d.id=draft and (owner_id is null or d.educator_id=owner_id) for update;
  if item.id is null then raise exception 'Draft access required' using errcode='42501'; end if;
  if item.revision is distinct from expected or not (item.stage=any(stages)) then
    raise exception 'Reload the current revision' using errcode='40001';
  end if;
  return item;
end $$;

create function public.market_workspace(kind text, target uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=auth.uid(); educator uuid; is_admin boolean; item lessonlatch.market_drafts; result jsonb;
begin
  if not lessonlatch.market_active(caller) then raise exception 'Active account required' using errcode='42501'; end if;
  is_admin:=lessonlatch.market_admin();
  select id into educator from lessonlatch.educators where auth_user_id=caller;
  if kind='role' then return jsonb_build_object('admin',is_admin,'educator',educator is not null); end if;
  if kind='educator' and educator is not null then
    return jsonb_build_object(
      'profile',(select jsonb_build_object('name',name,'bio',bio,'expertise',expertise) from lessonlatch.educators where id=educator),
      'drafts',coalesce((select jsonb_agg(x.entry) from (
        select jsonb_build_object('id',d.id,'revision',d.revision,'stage',d.stage,'feedback',d.feedback,
          'title',d.document->>'title','slug',c.slug,'listed',c.published,'salesSuspended',r.sales_suspended) entry
        from lessonlatch.market_drafts d left join lessonlatch.market_releases r on r.draft_id=d.id
        left join lessonlatch.courses c on c.id=r.course_id where d.educator_id=educator order by d.id limit 100
      ) x),'[]'::jsonb));
  end if;
  if kind='admin' and is_admin then
    return jsonb_build_object(
      'queue',coalesce((select jsonb_agg(x.entry) from (select jsonb_build_object('id',d.id,'revision',d.revision,
        'title',d.document->>'title','educator',e.name) entry from lessonlatch.market_drafts d
        join lessonlatch.educators e on e.id=d.educator_id where d.stage='submitted' order by d.submitted_at limit 100) x),'[]'::jsonb),
      'releases',coalesce((select jsonb_agg(x.entry) from (select jsonb_build_object('id',r.course_id,'title',c.title,
        'listed',c.published,'salesSuspended',r.sales_suspended) entry from lessonlatch.market_releases r
        join lessonlatch.courses c on c.id=r.course_id order by r.published_at desc limit 100) x),'[]'::jsonb),
      'accounts',coalesce((select jsonb_agg(x.entry) from (select jsonb_build_object('id',u.id,'email',u.email,
        'suspended',p.suspended_at is not null,'admin',exists(select from lessonlatch.market_admins a where a.user_id=u.id)) entry
        from lessonlatch.learner_profiles p join auth.users u on u.id=p.auth_user_id
        order by p.created_at desc limit 100) x),'[]'::jsonb),
      'exceptions',coalesce((select jsonb_agg(x.entry) from (select jsonb_build_object('id',i.id,'course',c.title,
        'status',i.status,'principal',q.principal::text,'feeCap',q.fee_cap::text) entry
        from lessonlatch.intents i join lessonlatch.courses c on c.id=i.course_id join lessonlatch.quotes q on q.id=i.quote_id
        join lessonlatch.market_control a on a.program_id=i.program_id
        where i.status='pending' order by i.confirmed_at desc limit 100) x),'[]'::jsonb),
      'paymentOpen',(select payment_open from lessonlatch.market_control));
  end if;
  if kind='draft' then
    select * into item from lessonlatch.market_drafts d where d.id=target
      and (d.educator_id=educator or (is_admin and d.stage='submitted'));
    if item.id is not null then
      select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'slot',f.slot,'name',f.name,'mime',f.mime) order by f.name),'[]'::jsonb)
        into result from lessonlatch.market_files f where f.draft_id=item.id;
      return to_jsonb(item)||jsonb_build_object('files',result);
    end if;
  end if;
  raise exception 'Workspace access required' using errcode='42501';
end $$;

create function public.market_author(operation text, draft uuid default null, expected int default null, input jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare educator uuid; item lessonlatch.market_drafts; prior uuid;
begin
  if not lessonlatch.market_active(auth.uid()) then raise exception 'Active account required' using errcode='42501'; end if;
  select id into educator from lessonlatch.educators where auth_user_id=auth.uid();
  if educator is null then raise exception 'Educator access required' using errcode='42501'; end if;
  if operation='profile' then
    if not lessonlatch.market_text(input->'name',2,100) or not lessonlatch.market_text(input->'bio',0,2000)
      or not lessonlatch.market_text(input->'expertise',0,300) or input->>'name' ~ '[[:cntrl:]]'
    then raise exception 'Invalid educator profile' using errcode='22023'; end if;
    update lessonlatch.educators set name=btrim(input->>'name'), bio=input->>'bio',expertise=input->>'expertise'
      where id=educator;
    return '{}'::jsonb;
  elsif operation='new' then
    insert into lessonlatch.market_drafts(educator_id) values(educator) returning * into item;
  elsif operation='revise' then
    item:=lessonlatch.market_lock(draft,expected,educator,array['published']);
    select r.course_id into strict prior from lessonlatch.market_releases r join lessonlatch.courses c
      on c.id=r.course_id where r.draft_id=item.id and c.published;
    insert into lessonlatch.market_drafts(educator_id,document,supersedes)
      values(educator,item.document||jsonb_build_object('slug',''),prior) returning * into item;
  else
    item:=lessonlatch.market_lock(draft,expected,educator,array['draft','rejected']);
    if operation='save' then
      if jsonb_typeof(input)<>'object' or octet_length(input::text)>240000 then
        raise exception 'Invalid draft' using errcode='22023';
      end if;
      update lessonlatch.market_drafts set document=input, revision=revision+1
        where id=item.id returning * into item;
    elsif operation='remove_file' then
      delete from lessonlatch.market_files f where f.draft_id=item.id and f.id::text=input->>'file';
      if not found then raise exception 'Resource unavailable' using errcode='22023'; end if;
      update lessonlatch.market_drafts set revision=revision+1 where id=item.id returning * into item;
    elsif operation='submit' then
      if not lessonlatch.market_snapshot_valid(item.document) or not exists(
        select from lessonlatch.market_files f where f.draft_id=item.id and f.slot='cover'
      ) or exists(select from lessonlatch.courses where slug=item.document->>'slug') then
        raise exception 'Complete curriculum, unique URL and cover required' using errcode='22023';
      end if;
      update lessonlatch.market_drafts set stage='submitted',submitted_at=clock_timestamp(),
        revision=revision+1 where id=item.id returning * into item;
      insert into lessonlatch.market_audit(actor,action,target,revision,reason)
        values(auth.uid(),'submit',item.id,item.revision,'Educator submitted revision');
    else raise exception 'Invalid operation' using errcode='22023'; end if;
  end if;
  return jsonb_build_object('id',item.id,'revision',item.revision);
end $$;

create function public.market_attach(draft uuid, expected int, file uuid, slot text, filename text, mime text, size int, checksum text)
returns void language plpgsql security definer set search_path='' as $$
declare educator uuid; item lessonlatch.market_drafts; path text;
begin
  if not lessonlatch.market_active(auth.uid()) then raise exception 'Active account required' using errcode='42501'; end if;
  select id into educator from lessonlatch.educators where auth_user_id=auth.uid();
  if educator is null then raise exception 'Educator access required' using errcode='42501'; end if;
  item:=lessonlatch.market_lock(draft,expected,educator,array['draft','rejected']);
  if $7 not between 1 and 512000 or coalesce($8,'') !~ '^[a-f0-9]{64}$'
    or coalesce($5,'') !~ '^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$'
    or not (($4='cover' and $6='image/png' and $5 ~* '[.]png$') or
      ($4<>'cover' and $6='text/plain' and $5 ~* '[.]txt$' and exists(
        select from jsonb_array_elements(case when jsonb_typeof(item.document->'parts')='array'
          then item.document->'parts' else '[]'::jsonb end) p where p->>'key'=$4
      ))) then raise exception 'Invalid file' using errcode='22023'; end if;
  path:=draft::text||'/'||file::text||'/'||checksum||'-'||size::text||case when $4='cover' then '.png' else '.txt' end;
  if not exists(select from storage.objects o where o.bucket_id='lessonlatch-marketplace' and o.name=path)
    then raise exception 'Verified upload required' using errcode='22023'; end if;
  if $4='cover' then delete from lessonlatch.market_files f where f.draft_id=draft and f.slot='cover'; end if;
  if (select count(*) from lessonlatch.market_files f where f.draft_id=draft)>=40
    then raise exception 'Resource limit reached' using errcode='22023'; end if;
  insert into lessonlatch.market_files(id,draft_id,slot,name,object_key,mime,bytes,sha256)
    values(file,draft,$4,$5,path,$6,$7,$8);
  update lessonlatch.market_drafts set revision=revision+1 where id=item.id;
end $$;

revoke execute on function lessonlatch.market_active(uuid),lessonlatch.market_admin(),
  lessonlatch.market_text(jsonb,int,int),lessonlatch.market_snapshot_valid(jsonb),
  lessonlatch.market_lock(uuid,int,uuid,text[]) from public,anon,authenticated;
revoke execute on function public.market_workspace(text,uuid),public.market_author(text,uuid,int,jsonb),
  public.market_attach(uuid,int,uuid,text,text,text,int,text) from public,anon,authenticated;
grant execute on function public.market_workspace(text,uuid),public.market_author(text,uuid,int,jsonb),
  public.market_attach(uuid,int,uuid,text,text,text,int,text) to authenticated;
