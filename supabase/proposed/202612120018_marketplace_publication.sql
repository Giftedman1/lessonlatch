-- Atomic exact-revision publication and scoped read/admission boundary.
create function public.market_moderate(operation text, target uuid default null, expected int default null, reason text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare item lessonlatch.market_drafts; new_course uuid; new_version uuid; new_part uuid;
  part jsonb; ordinal int:=0; total_cents bigint; total_shannons bigint; slug text;
begin
  if not lessonlatch.market_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if coalesce(char_length(btrim(reason)),0) not between 4 and 2000 then
    raise exception 'A review reason is required' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(7130718);
  if operation in ('approve','reject') then
    item:=lessonlatch.market_lock(target,expected,null,array['submitted']);
    if exists(select from lessonlatch.educators e where e.id=item.educator_id and e.auth_user_id=auth.uid()) then
      raise exception 'Review requires a separate administrator' using errcode='42501';
    end if;
    if operation='reject' then
      update lessonlatch.market_drafts set stage='rejected',feedback=btrim(reason),revision=revision+1 where id=item.id;
    else
      if not lessonlatch.market_snapshot_valid(item.document) or not exists(
        select from lessonlatch.market_files where draft_id=item.id and slot='cover'
      ) then raise exception 'Invalid submitted snapshot' using errcode='22023'; end if;
      slug:=item.document->>'slug';
      if item.supersedes is not null then
        update lessonlatch.courses c set published=false where c.id=item.supersedes and c.published
          and c.educator_id=item.educator_id;
        if not found then raise exception 'Prior release is no longer current' using errcode='40001'; end if;
        update lessonlatch.market_releases set sales_suspended=true where course_id=item.supersedes;
      end if;
      insert into lessonlatch.courses(educator_id,slug,title,summary)
        values(item.educator_id,slug,item.document->>'title',item.document->>'summary') returning id into new_course;
      select sum((p->>'cents')::bigint),sum((p->>'shannons')::bigint) into total_cents,total_shannons
        from jsonb_array_elements(item.document->'parts') p;
      insert into lessonlatch.price_versions(course_id,full_cents,full_shannons,commission_bps)
        values(new_course,total_cents,total_shannons,1200) returning id into new_version;
      insert into lessonlatch.market_releases(course_id,draft_id,revision,document)
        values(new_course,item.id,item.revision,item.document);
      for part in select value from jsonb_array_elements(item.document->'parts') loop
        ordinal:=ordinal+1;
        insert into lessonlatch.checkpoints as checkpoint(course_id,ordinal,title,summary,is_preview)
          values(new_course,ordinal,part->>'title',part->>'summary',(part->>'preview')::boolean) returning checkpoint.id into new_part;
        if not (part->>'preview')::boolean then
          insert into lessonlatch.checkpoint_prices(price_version_id,course_id,checkpoint_id,cents,shannons)
            values(new_version,new_course,new_part,(part->>'cents')::bigint,(part->>'shannons')::bigint);
        end if;
        insert into lessonlatch.market_release_parts values(new_course,new_part,(part->>'key')::uuid);
        insert into lessonlatch.market_release_files(file_id,course_id,checkpoint_id)
          select f.id,new_course,new_part from lessonlatch.market_files f where f.draft_id=item.id and f.slot=part->>'key';
        insert into lessonlatch.assets(id,checkpoint_id,object_key,published)
          select f.id,new_part,f.object_key,true from lessonlatch.market_files f where f.draft_id=item.id and f.slot=part->>'key';
      end loop;
      insert into lessonlatch.market_release_files(file_id,course_id,checkpoint_id)
        select id,new_course,null from lessonlatch.market_files where draft_id=item.id and slot='cover';
      update lessonlatch.price_versions set published=true where id=new_version;
      update lessonlatch.market_drafts set stage='published',feedback=btrim(reason) where id=item.id;
      update lessonlatch.courses set published=true where id=new_course;
    end if;
  elsif operation in ('delist','suspend_sales') then
    update lessonlatch.market_releases set sales_suspended=true where course_id=target;
    if not found then raise exception 'Course unavailable' using errcode='22023'; end if;
    if operation='delist' then update lessonlatch.courses set published=false where id=target; end if;
  elsif operation='suspend_account' then
    if target=auth.uid() or exists(select from lessonlatch.market_admins where user_id=target) then
      raise exception 'Administrator changes require founder action' using errcode='42501';
    end if;
    update lessonlatch.learner_profiles set suspended_at=coalesce(suspended_at,clock_timestamp()) where auth_user_id=target;
    if not found then raise exception 'Account unavailable' using errcode='22023'; end if;
  elsif operation='stop_payments' then
    update lessonlatch.market_control set payment_open=false;
  else raise exception 'Invalid operation' using errcode='22023'; end if;
  insert into lessonlatch.market_audit(actor,action,target,revision,reason)
    values(auth.uid(),operation,target,expected,btrim(reason));
  return jsonb_build_object('courseId',new_course,'slug',slug);
end $$;

create function lessonlatch.market_freeze() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_table_name='market_releases' and tg_op='UPDATE'
    and (to_jsonb(old)-'sales_suspended')=(to_jsonb(new)-'sales_suspended') then return new; end if;
  raise exception 'Published market releases are immutable' using errcode='55000';
end $$;
create trigger market_release_immutable before update or delete on lessonlatch.market_releases
  for each row execute function lessonlatch.market_freeze();
create trigger market_parts_immutable before update or delete on lessonlatch.market_release_parts
  for each row execute function lessonlatch.market_freeze();
create trigger market_files_immutable before update or delete on lessonlatch.market_release_files
  for each row execute function lessonlatch.market_freeze();
create trigger market_audit_immutable before update or delete on lessonlatch.market_audit
  for each row execute function lessonlatch.market_freeze();
create function lessonlatch.market_freeze_object() returns trigger language plpgsql set search_path='' as $$
begin
  if exists(select from lessonlatch.market_files f join lessonlatch.market_release_files r on r.file_id=f.id where f.id=old.id) then
    raise exception 'Published file references are immutable' using errcode='55000';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger market_object_immutable before update or delete on lessonlatch.market_files
  for each row execute function lessonlatch.market_freeze_object();

create function lessonlatch.market_can_read_part(course uuid, checkpoint uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from lessonlatch.courses c join lessonlatch.checkpoints k on k.course_id=c.id
    where c.id=course and k.id=checkpoint and ((c.published and k.is_preview) or
      (lessonlatch.market_active(auth.uid()) and exists(select from lessonlatch.entitlements e
        where e.learner_id=auth.uid() and e.course_id=course and e.checkpoint_id=checkpoint))))
$$;
create function public.market_content(slug text, part uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare item record; doc jsonb; found_part record; include_private boolean:=false;
begin
  select c.id,c.title,c.summary,c.slug,c.published,r.document,r.sales_suspended,e.name,e.bio,e.expertise
    into item from lessonlatch.courses c join lessonlatch.market_releases r on r.course_id=c.id
    join lessonlatch.educators e on e.id=c.educator_id where c.slug=$1;
  if not found then return null; end if;
  if part is not null then
    select m.part_key,k.id,k.title,k.is_preview into found_part
      from lessonlatch.market_release_parts m join lessonlatch.checkpoints k on k.id=m.checkpoint_id
      where m.course_id=item.id and k.id=part;
    if not found or not lessonlatch.market_can_read_part(item.id,part) then return null; end if;
    include_private:=true;
  elsif not item.published then return null; end if;
  if include_private then
    select p into doc from jsonb_array_elements(item.document->'parts') p where p->>'key'=found_part.part_key::text;
    return jsonb_build_object('title',item.title,'slug',item.slug,'partTitle',found_part.title,'preview',found_part.is_preview,
      'lessons',doc->'lessons','files',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'name',f.name))
        from lessonlatch.market_release_files rf join lessonlatch.market_files f on f.id=rf.file_id
        where rf.course_id=item.id and rf.checkpoint_id=part),'[]'::jsonb));
  end if;
  return jsonb_build_object('id',item.id,'title',item.title,'summary',item.summary,'slug',item.slug,
    'category',item.document->>'category','difficulty',item.document->>'difficulty','objectives',item.document->>'objectives',
    'educator',item.name,'bio',item.bio,'expertise',item.expertise,'salesSuspended',item.sales_suspended,
    'cover',(select f.file_id from lessonlatch.market_release_files f where f.course_id=item.id and f.checkpoint_id is null),
    'parts',(select jsonb_agg(jsonb_build_object('id',k.id,'title',k.title,'summary',k.summary,'preview',k.is_preview,
        'cents',coalesce(cp.cents,0)::text,'shannons',coalesce(cp.shannons,0)::text) order by k.ordinal)
      from lessonlatch.checkpoints k left join lessonlatch.checkpoint_prices cp on cp.checkpoint_id=k.id where k.course_id=item.id));
end $$;

create function public.market_owned_routes() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('courseId',c.id,'slug',c.slug,'checkpointId',e.checkpoint_id)),'[]'::jsonb)
  from lessonlatch.entitlements e join lessonlatch.courses c on c.id=e.course_id
    join lessonlatch.market_releases r on r.course_id=c.id
  where e.learner_id=auth.uid() and lessonlatch.market_active(auth.uid())
$$;

create function public.market_file(file uuid, draft_preview boolean default false) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('key',f.object_key,'name',f.name,'mime',f.mime,'bytes',f.bytes,'sha256',f.sha256)
  from lessonlatch.market_files f join lessonlatch.market_drafts d on d.id=f.draft_id
  left join lessonlatch.market_release_files rf on rf.file_id=f.id
  left join lessonlatch.courses c on c.id=rf.course_id
  where f.id=file and (
    (not draft_preview and ((rf.course_id is not null and rf.checkpoint_id is null and c.published) or
      lessonlatch.market_can_read_part(c.id,rf.checkpoint_id))) or
    (draft_preview and lessonlatch.market_active(auth.uid()) and
      ((d.stage='submitted' and lessonlatch.market_admin()) or exists(
        select from lessonlatch.educators e where e.id=d.educator_id and e.auth_user_id=auth.uid()
      )))
  )
$$;

create function lessonlatch.market_admission() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select from lessonlatch.market_releases r where r.course_id=new.course_id)
    or exists(select from lessonlatch.market_control s where s.program_id=new.program_id) then
    perform pg_catalog.pg_advisory_xact_lock(7130718);
    if not lessonlatch.market_active(new.learner_id) or not exists(
      select from lessonlatch.market_control s join lessonlatch.programs p on p.id=s.program_id
      join lessonlatch.market_releases r on r.course_id=new.course_id
      join lessonlatch.courses c on c.id=r.course_id
      where s.payment_open and p.mode='pudge' and p.id=new.program_id and p.checkout_enabled
        and c.published and not r.sales_suspended
    ) then raise exception 'Marketplace checkout is closed' using errcode='42501'; end if;
  end if;
  return new;
end $$;
create trigger market_quote_admission before insert on lessonlatch.quotes
  for each row execute function lessonlatch.market_admission();
create trigger market_intent_admission before insert on lessonlatch.intents
  for each row execute function lessonlatch.market_admission();

revoke execute on function lessonlatch.market_freeze(),lessonlatch.market_freeze_object(),
  lessonlatch.market_can_read_part(uuid,uuid),lessonlatch.market_admission() from public,anon,authenticated;
revoke execute on function public.market_moderate(text,uuid,int,text),public.market_content(text,uuid),
  public.market_file(uuid,boolean),public.market_owned_routes() from public,anon,authenticated;
grant execute on function public.market_content(text,uuid),public.market_file(uuid,boolean) to anon,authenticated;
grant execute on function public.market_moderate(text,uuid,int,text),public.market_owned_routes() to authenticated;

create function public.market_educator_earnings() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare educator uuid;
begin
  select id into educator from lessonlatch.educators where auth_user_id=auth.uid();
  if educator is null or not lessonlatch.market_active(auth.uid()) then
    raise exception 'Educator access required' using errcode='42501';
  end if;
  return (select jsonb_build_object(
    'settlements',count(*),'uniqueLearners',count(distinct r.learner_id),
    'checkpointPurchases',count(*) filter (where q.target_checkpoint is not null),
    'fullCoursePurchases',count(*) filter (where q.target_checkpoint is null and r.reference_cents=v.full_cents and r.principal=v.full_shannons),
    'upgrades',count(*) filter (where q.target_checkpoint is null and (r.reference_cents<>v.full_cents or r.principal<>v.full_shannons)),
    'courses',(select coalesce(jsonb_agg(jsonb_build_object('title',c.title,'slug',c.slug) order by c.title),'[]'::jsonb)
        from lessonlatch.market_releases m join lessonlatch.courses c on c.id=m.course_id where c.educator_id=educator),
    'grossCents',coalesce(sum(r.reference_cents),0)::text,'grossShannons',coalesce(sum(r.principal),0)::text,
    'illustrativeCommissionCents',coalesce(sum(r.commission_cents),0)::text,
    'illustrativeCommissionShannons',coalesce(sum(r.commission_shannons),0)::text,
    'hypotheticalNetCents',coalesce(sum(r.reference_cents-r.commission_cents),0)::text,
    'hypotheticalNetShannons',coalesce(sum(r.principal-r.commission_shannons),0)::text)
    from lessonlatch.receipts r join lessonlatch.intents i on i.id=r.intent_id
    join lessonlatch.quotes q on q.id=i.quote_id join lessonlatch.price_versions v on v.id=r.price_version_id
    join lessonlatch.market_control s on s.program_id=i.program_id
    join lessonlatch.programs p on p.id=i.program_id and p.mode='pudge'
    join lessonlatch.market_releases m on m.course_id=r.course_id
    where r.educator_id=educator and i.status='fulfilled');
end $$;
revoke execute on function public.market_educator_earnings() from public,anon,authenticated;
grant execute on function public.market_educator_earnings() to authenticated;