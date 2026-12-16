-- Run after the existing marketplace settlement and earnings fixtures.
insert into auth.users(id,email) values
  ('70000000-0000-4000-8000-000000000031','fixed-first@example.invalid'),
  ('70000000-0000-4000-8000-000000000032','fixed-full@example.invalid'),
  ('70000000-0000-4000-8000-000000000033','fixed-limited@example.invalid');
create temporary table fixed_course as
select c.id, (select k.id from lessonlatch.checkpoints k
  where k.course_id=c.id and not k.is_preview order by k.ordinal limit 1) as paid
from lessonlatch.courses c where c.slug='fiction-workshop';
grant select on fixed_course to authenticated;
create temporary table fixed_quotes(kind text primary key,id uuid,request_key uuid,purchase uuid);
grant all on fixed_quotes to authenticated;
insert into lessonlatch.budgets(learner_id,program_id,limit_shannons,authorized_at)
select '70000000-0000-4000-8000-000000000033',program_id,2000000,clock_timestamp()
from lessonlatch.market_control;
update lessonlatch.market_worker_readiness set observed_at=clock_timestamp();

set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000031',true);
do $$
declare c fixed_course; q jsonb;
begin
  select * into strict c from fixed_course;
  q:=public.market_quote(c.id,c.paid);
  if q->>'kind' is distinct from 'checkpoint' or q->>'maxDebitShannons' is distinct from '2001000'
    then raise exception 'Incorrect checkpoint quote: %',q; end if;
  insert into fixed_quotes values('checkpoint',(q->>'quoteId')::uuid,gen_random_uuid(),null),
    ('expired',(public.market_quote(c.id,c.paid)->>'quoteId')::uuid,gen_random_uuid(),null),
    ('old',(public.market_quote(c.id,c.paid)->>'quoteId')::uuid,gen_random_uuid(),null),
    ('price',(public.market_quote(c.id,c.paid)->>'quoteId')::uuid,gen_random_uuid(),null);
end $$;
reset role;
update lessonlatch.quotes set expires_at=clock_timestamp()-interval '1 second'
  where id=(select id from fixed_quotes where kind='expired');
update lessonlatch.quotes set market_purchase_only=false
  where id=(select id from fixed_quotes where kind='old');
do $$
declare rejected boolean:=false;
begin
  begin
    update lessonlatch.price_versions set published=false
      where id=(select q.price_version_id from lessonlatch.quotes q join fixed_quotes x on x.id=q.id where x.kind='price');
  exception when raise_exception then
    rejected:=sqlerrm='Published prices are frozen';
  end;
  if not rejected then raise exception 'Published price was not immutable'; end if;
end $$;
update lessonlatch.programs set fee_cap=999 where id=(select program_id from lessonlatch.market_control);
set local role authenticated;
do $$
declare x fixed_quotes; code text;
begin
  select * into strict x from fixed_quotes where kind='price';
  code:=public.market_confirm(x.id,x.request_key,true)->>'error';
  if code is distinct from 'quote_stale'
    then raise exception 'Changed publication admitted an old price'; end if;
end $$;
reset role;
update lessonlatch.programs set fee_cap=1000 where id=(select program_id from lessonlatch.market_control);
do $$
begin
  if exists(select from lessonlatch.budgets where learner_id='70000000-0000-4000-8000-000000000031')
    or has_function_privilege('authenticated','public.market_authorize_budget(bigint,boolean)','execute')
    or has_function_privilege('anon','public.market_confirm(uuid,uuid,boolean)','execute')
    then raise exception 'Quote initialized allowance or unauthorized privilege retained'; end if;
end $$;
set local role authenticated;
do $$
declare x fixed_quotes; reply jsonb;
begin
  for x in select * from fixed_quotes where kind in ('expired','old') loop
    if public.market_confirm(x.id,x.request_key,true)->>'error' is distinct from 'quote_stale'
      then raise exception 'Stale quote admitted'; end if;
  end loop;
  select * into strict x from fixed_quotes where kind='checkpoint';
  if public.market_confirm(x.id,x.request_key,false)->>'error' is distinct from 'invalid_confirmation'
    then raise exception 'Missing explicit confirmation admitted'; end if;
  reply:=public.market_confirm(x.id,x.request_key,true);
  if reply->>'status' is distinct from 'pending' or
    public.market_confirm(x.id,x.request_key,true) is distinct from reply or
    public.market_confirm(x.id,gen_random_uuid(),true)->>'error' is distinct from 'coverage_busy'
    then raise exception 'Checkpoint or idempotency regression: %',reply; end if;
  update fixed_quotes set purchase=(reply->>'purchaseId')::uuid where kind='checkpoint';
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000032',true);
do $$
declare c fixed_course; q jsonb; reply jsonb;
begin
  select * into strict c from fixed_course;
  if public.market_confirm((select id from fixed_quotes where kind='checkpoint'),gen_random_uuid(),true)->>'error'
    is distinct from 'quote_stale' then raise exception 'Cross-account quote admitted'; end if;
  q:=public.market_quote(c.id);
  if q->>'kind' is distinct from 'full_course' or q->>'principalShannons' is distinct from '5000000'
    then raise exception 'Incorrect full quote: %',q; end if;
  reply:=public.market_confirm((q->>'quoteId')::uuid,gen_random_uuid(),true);
  if reply->>'status' is distinct from 'pending' then raise exception 'Full course admission failed: %',reply; end if;
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000033',true);
do $$
declare c fixed_course; q jsonb;
begin
  select * into strict c from fixed_course;
  q:=public.market_quote(c.id,c.paid);
  if public.market_confirm((q->>'quoteId')::uuid,gen_random_uuid(),true)->>'error'
    is distinct from 'allowance_exceeded' then raise exception 'Fee-inclusive existing allowance bypass'; end if;
end $$;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000004',true);
do $$
declare q jsonb:=public.market_quote((select id from fixed_course));
begin
  if q->>'kind' is distinct from 'upgrade' or q->>'referenceCreditCents' is distinct from '200'
    or q->>'principalShannons' is distinct from '3000000'
    then raise exception 'Historical credit incorrectly quoted: %',q; end if;
  if public.market_confirm((q->>'quoteId')::uuid,gen_random_uuid(),true)->>'status' is distinct from 'pending'
    then raise exception 'Upgrade admission failed'; end if;
end $$;
reset role;
do $$
declare i uuid:=(select purchase from fixed_quotes where kind='checkpoint');
begin
  if not exists(select from lessonlatch.budgets
    where learner_id='70000000-0000-4000-8000-000000000031' and limit_shannons=15000000 and held=2001000 and settled=0)
    or not exists(select from lessonlatch.reservations where intent_id=i and principal_held=2000000 and fee_held=1000)
    or exists(select from lessonlatch.receipts where intent_id=i)
    or exists(select from lessonlatch.permits where intent_id=i)
    then raise exception 'Admission changed settlement or entitlement evidence'; end if;
end $$;
