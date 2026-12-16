-- Production cannot opt in through an authenticated session.
do $$
begin
  if has_column_privilege('authenticated','lessonlatch.market_control','public_checkout_until','update')
    or has_function_privilege('anon','public.market_quote(uuid,uuid)','execute')
    or lessonlatch.market_public_window()
    then raise exception 'Public checkout did not start closed'; end if;
end $$;
update lessonlatch.market_qa_window set closes_at=clock_timestamp()-interval '1 second';
update lessonlatch.market_control set public_checkout_until=clock_timestamp()+interval '10 minutes';
update lessonlatch.market_worker_readiness set observed_at=clock_timestamp();
create temp table public_qa_course as
select c.id, p.checkpoint_id from lessonlatch.courses c
join lessonlatch.price_versions v on v.course_id=c.id and v.published
join lessonlatch.checkpoint_prices p on p.price_version_id=v.id and p.shannons=2000000
where c.slug='fiction-workshop';
grant select on public_qa_course to authenticated;
do $$
begin
  if not lessonlatch.market_public_window() then raise exception 'Public window did not open'; end if;
  if exists(select from public_qa_course c where lessonlatch.market_public_offer('70000000-0000-4000-8000-000000000003',c.id))
    then raise exception 'Administrator could spend the sponsorship'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000033',true);
do $$
declare c public_qa_course; q jsonb;
begin
  select * into strict c from public_qa_course;
  q:=public.market_quote(c.id,c.checkpoint_id);
  if q->>'maxDebitShannons' is distinct from '2001000'
     or public.market_confirm((q->>'quoteId')::uuid,gen_random_uuid(),true)->>'error' is distinct from 'allowance_exceeded'
    then raise exception 'Public fee-inclusive allowance bypass'; end if;
  for i in 1..19 loop
    perform public.market_quote(c.id,c.checkpoint_id);
  end loop;
  if public.market_quote(c.id,c.checkpoint_id)->>'error' is distinct from 'rate_limited'
    then raise exception 'Public rate limit bypass'; end if;
end $$;
reset role;
update lessonlatch.market_control set public_checkout_until=clock_timestamp()-interval '1 second';
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000033',true);
do $$
declare c public_qa_course;
begin
  select * into strict c from public_qa_course;
  if public.market_checkout_available(c.id)
    or public.market_quote(c.id,c.checkpoint_id)->>'error' is distinct from 'testnet_offer_unavailable'
    then raise exception 'Expired public window permits checkout'; end if;
end $$;
reset role;
update lessonlatch.market_control set public_checkout_until=clock_timestamp()+interval '5 minutes';
