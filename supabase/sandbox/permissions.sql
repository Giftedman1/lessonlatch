create role lessonlatch_demo login nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema lessonlatch to lessonlatch_demo;

-- Restrict budget authorization to a current simulation member. Lock the
-- membership until the existing budget routine has recorded the consent.
create function lessonlatch.demo_member(learner uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from lessonlatch.simulation_members m where m.learner_id=learner)
    and lessonlatch.learner_program(learner)=(lessonlatch.sim_program()).id;
$$;

create function lessonlatch.demo_authorize_budget(learner uuid, requested bigint)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform 1 from lessonlatch.simulation_members where learner_id=learner for key share;
  if not found or lessonlatch.demo_member(learner) is distinct from true then
    raise exception 'Demo membership required' using errcode='42501';
  end if;
  perform lessonlatch.authorize_budget_for_learner(learner,requested);
end $$;

revoke all on function lessonlatch.demo_member(uuid),lessonlatch.demo_authorize_budget(uuid,bigint)
  from public,anon,authenticated;
grant execute on function lessonlatch.demo_member(uuid),lessonlatch.demo_authorize_budget(uuid,bigint),
  lessonlatch.sim_quote_details(uuid,uuid,uuid),lessonlatch.sim_confirm(uuid,uuid,text),
  lessonlatch.sim_purchase(uuid,uuid),lessonlatch.sim_heartbeat(uuid),lessonlatch.sim_claim(uuid,uuid),
  lessonlatch.sim_permit(uuid,uuid,uuid,bigint,text),lessonlatch.sim_report(uuid,uuid,uuid,bigint,uuid,jsonb)
  to lessonlatch_demo;

-- The schema lineage contains Pudge compatibility functions used by existing
-- read models. Sandbox provisioning removes the inactive Pudge program.
delete from lessonlatch.programs where mode='pudge' and not checkout_enabled;
