-- Apply only to the reviewed marketplace target after 202612120022.
do $$
begin
  if not exists (select from storage.buckets where id='lessonlatch-marketplace' and not public)
    or to_regprocedure('storage.allow_only_operation(text)') is null then
    raise exception 'Private marketplace bucket and operation-aware Storage required';
  end if;
end $$;

-- A permit authorizes a single new object at a canonical path, for a specific
-- owner and draft revision. Storage never grants edit, delete or signing.
create table lessonlatch.market_uploads (
  file_id uuid primary key,
  draft_id uuid not null references lessonlatch.market_drafts,
  actor uuid not null references auth.users(id) on delete cascade,
  revision int not null,
  slot text not null,
  filename text not null,
  mime text not null,
  bytes int not null,
  checksum text not null,
  object_key text not null unique,
  created_at timestamptz not null default clock_timestamp(),
  attached boolean not null default false
);
alter table lessonlatch.market_uploads enable row level security;
revoke all on lessonlatch.market_uploads from public, anon, authenticated;
create index market_uploads_actor_time on lessonlatch.market_uploads(actor, created_at);

create function public.market_prepare_upload(draft uuid, expected int, file uuid, slot text, filename text, mime text, size int, checksum text)
returns text language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); educator uuid; item lessonlatch.market_drafts; path text;
begin
  if not lessonlatch.market_active(caller) then raise exception 'Active account required' using errcode='42501'; end if;
  select id into educator from lessonlatch.educators where auth_user_id=caller;
  if educator is null then raise exception 'Educator access required' using errcode='42501'; end if;
  -- Serialize the per-educator limit across drafts.
  perform pg_catalog.pg_advisory_xact_lock(7130723, pg_catalog.hashtext(caller::text));
  item:=lessonlatch.market_lock(draft,expected,educator,array['draft','rejected']);
  if file is null or not coalesce(
    $7 between 1 and 512000 and $8 ~ '^[a-f0-9]{64}$'
    and $5 ~ '^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$'
    and (($4='cover' and $6='image/png' and $5 ~* '[.]png$')
      or ($4<>'cover' and $6='text/plain' and $5 ~* '[.]txt$' and exists(
        select from jsonb_array_elements(case when jsonb_typeof(item.document->'parts')='array'
          then item.document->'parts' else '[]'::jsonb end) p where p->>'key'=$4
      ))),false) then
    raise exception 'Invalid file' using errcode='22023';
  end if;
  if (select count(*) from lessonlatch.market_uploads p where p.actor=caller
    and p.created_at > statement_timestamp()-interval '1 hour') >= 60 then
    raise exception 'Upload limit reached' using errcode='22023';
  end if;
  path:=draft::text||'/'||file::text||'/'||$8||'-'||$7::text||case when $4='cover' then '.png' else '.txt' end;
  if exists(select from lessonlatch.market_files f where f.id=file or f.object_key=path)
    or exists(select from storage.objects o where o.bucket_id='lessonlatch-marketplace' and o.name=path) then
    raise exception 'Object already exists' using errcode='22023';
  end if;
  insert into lessonlatch.market_uploads(file_id,draft_id,actor,revision,slot,filename,mime,bytes,checksum,object_key)
    values(file,draft,caller,expected,$4,$5,$6,$7,$8,path);
  return path;
end $$;

create or replace function public.market_attach(draft uuid, expected int, file uuid, slot text, filename text, mime text, size int, checksum text)
returns void language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); educator uuid; permit lessonlatch.market_uploads;
begin
  if not lessonlatch.market_active(caller) then raise exception 'Active account required' using errcode='42501'; end if;
  select id into educator from lessonlatch.educators where auth_user_id=caller;
  if educator is null then raise exception 'Educator access required' using errcode='42501'; end if;
  perform lessonlatch.market_lock(draft,expected,educator,array['draft','rejected']);
  select * into permit from lessonlatch.market_uploads p
    where p.file_id=file and p.draft_id=draft and p.actor=caller and p.revision=expected
      and (p.slot,p.filename,p.mime,p.bytes,p.checksum)=($4,$5,$6,$7,$8)
      and not p.attached and p.created_at > statement_timestamp()-interval '5 minutes';
  if permit.file_id is null or not exists(
    select from storage.objects o where o.bucket_id='lessonlatch-marketplace' and o.name=permit.object_key
      and o.owner_id=caller::text and o.metadata->>'mimetype'=permit.mime
      and o.metadata->'size'=to_jsonb(permit.bytes)
  ) then raise exception 'Verified upload required' using errcode='22023'; end if;
  if $4='cover' then delete from lessonlatch.market_files f where f.draft_id=draft and f.slot='cover'; end if;
  if (select count(*) from lessonlatch.market_files f where f.draft_id=draft)>=40 then
    raise exception 'Resource limit reached' using errcode='22023';
  end if;
  insert into lessonlatch.market_files(id,draft_id,slot,name,object_key,mime,bytes,sha256)
    values(file,draft,permit.slot,permit.filename,permit.object_key,permit.mime,permit.bytes,permit.checksum);
  update lessonlatch.market_uploads p set attached=true where p.file_id=file;
  update lessonlatch.market_drafts set revision=revision+1 where id=draft;
end $$;

create function lessonlatch.market_storage_upload(path text) returns boolean
language sql stable security definer set search_path='' as $$
  select lessonlatch.market_active(auth.uid()) and exists(
    select from lessonlatch.market_uploads p
    join lessonlatch.market_drafts d on d.id=p.draft_id
    join lessonlatch.educators e on e.id=d.educator_id
    where p.object_key=path and p.actor=auth.uid() and e.auth_user_id=auth.uid()
      and d.stage in ('draft','rejected') and d.revision=p.revision
      and not p.attached and p.created_at > statement_timestamp()-interval '5 minutes'
  )
$$;

-- Reuse the catalogue's entitlement and review rules. The exact key comes
-- from authoritative file metadata, including legacy objects without an owner.
create function lessonlatch.market_storage_read(path text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select from lessonlatch.market_files f where f.object_key=path
      and (public.market_file(f.id,false) is not null or public.market_file(f.id,true) is not null)
  )
$$;

revoke execute on function public.market_prepare_upload(uuid,int,uuid,text,text,text,int,text),
  public.market_attach(uuid,int,uuid,text,text,text,int,text),
  lessonlatch.market_storage_upload(text),lessonlatch.market_storage_read(text)
  from public, anon, authenticated;
grant execute on function public.market_prepare_upload(uuid,int,uuid,text,text,text,int,text),
  public.market_attach(uuid,int,uuid,text,text,text,int,text),lessonlatch.market_storage_upload(text)
  to authenticated;
grant execute on function lessonlatch.market_storage_read(text) to anon,authenticated;

update storage.buckets set file_size_limit=512000,allowed_mime_types=array['image/png','text/plain']
  where id='lessonlatch-marketplace';

drop policy market_no_direct_auth on storage.objects;
-- Restrictive policies fence off any broader Storage policies already present
-- in the project. The permissive policies only open the exact normal operations.
create policy market_read_fence on storage.objects as restrictive for select to anon,authenticated
  using (bucket_id <> 'lessonlatch-marketplace' or
    (storage.allow_only_operation('storage.object.get_authenticated') and lessonlatch.market_storage_read(name)));
create policy market_read_object on storage.objects for select to anon,authenticated
  using (bucket_id='lessonlatch-marketplace');
create policy market_no_anon_upload on storage.objects as restrictive for insert to anon
  with check (bucket_id <> 'lessonlatch-marketplace');
create policy market_upload_fence on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'lessonlatch-marketplace' or
    (storage.allow_only_operation('storage.object.upload') and lessonlatch.market_storage_upload(name)));
create policy market_upload_object on storage.objects for insert to authenticated
  with check (bucket_id='lessonlatch-marketplace');
create policy market_no_update on storage.objects as restrictive for update to anon,authenticated
  using (bucket_id <> 'lessonlatch-marketplace') with check (bucket_id <> 'lessonlatch-marketplace');
create policy market_no_delete on storage.objects as restrictive for delete to anon,authenticated
  using (bucket_id <> 'lessonlatch-marketplace');

create policy market_bucket_no_update on storage.buckets as restrictive for update to anon,authenticated
  using (id <> 'lessonlatch-marketplace') with check (id <> 'lessonlatch-marketplace');
create policy market_bucket_no_delete on storage.buckets as restrictive for delete to anon,authenticated
  using (id <> 'lessonlatch-marketplace');
