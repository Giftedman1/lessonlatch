-- These roles have no login. Provision a separate login for each service only at cutover.
do $$
begin
  if not exists(select from pg_roles where rolname='lessonlatch_market_payer_gateway') then
    create role lessonlatch_market_payer_gateway nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
  end if;
  if not exists(select from pg_roles where rolname='lessonlatch_market_merchant_gateway') then
    create role lessonlatch_market_merchant_gateway nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
  end if;
end $$;

create function lessonlatch.market_take_issue(worker uuid, instance uuid, intent uuid, fence bigint,
  requested text, payment_hash text, principal bigint, fee_cap bigint)
returns boolean language sql security definer set search_path='' as $$
  select case when requested='issue' and fee_cap is null
    then lessonlatch.market_take_invocation(worker,instance,intent,fence,'issue',payment_hash,principal,null)
    else false end
$$;

create function lessonlatch.market_take_send(worker uuid, instance uuid, intent uuid, fence bigint,
  requested text, payment_hash text, principal bigint, fee_cap bigint)
returns boolean language sql security definer set search_path='' as $$
  select case when requested='send' and fee_cap between 0 and 1000
    then lessonlatch.market_take_invocation(worker,instance,intent,fence,'send',payment_hash,principal,fee_cap)
    else false end
$$;

grant usage on schema lessonlatch to lessonlatch_market_payer_gateway,lessonlatch_market_merchant_gateway;
revoke execute on function lessonlatch.market_take_invocation(uuid,uuid,uuid,bigint,text,text,bigint,bigint)
  from lessonlatch_market_gateway;
revoke execute on function lessonlatch.market_take_issue(uuid,uuid,uuid,bigint,text,text,bigint,bigint),
  lessonlatch.market_take_send(uuid,uuid,uuid,bigint,text,text,bigint,bigint)
  from public,anon,authenticated,lessonlatch_app,lessonlatch_market_worker,lessonlatch_market_gateway;
grant execute on function lessonlatch.market_take_issue(uuid,uuid,uuid,bigint,text,text,bigint,bigint)
  to lessonlatch_market_merchant_gateway;
grant execute on function lessonlatch.market_take_send(uuid,uuid,uuid,bigint,text,text,bigint,bigint)
  to lessonlatch_market_payer_gateway;


create function lessonlatch.market_worker_offline(worker uuid, instance uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  delete from lessonlatch.market_worker_readiness r
    where r.worker_id=worker and r.instance_id=instance
      and lessonlatch.market_worker_program(worker) is not null;
  return found;
end $$;
revoke execute on function lessonlatch.market_worker_offline(uuid,uuid)
  from public,anon,authenticated,lessonlatch_app,lessonlatch_market_gateway;
grant execute on function lessonlatch.market_worker_offline(uuid,uuid) to lessonlatch_market_worker;