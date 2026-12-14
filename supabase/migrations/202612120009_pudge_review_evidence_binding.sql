-- Qualify the operator evidence reference without modifying the applied migration.
create or replace function lessonlatch.pudge_review(intent uuid, expected bigint, action text, reason text, evidence uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare j lessonlatch.jobs; a lessonlatch.attempts; i lessonlatch.intents; r lessonlatch.reservations; released bigint;
begin
  if action not in ('hold','resume','close_unissued') or reason is null or length(trim(reason)) not between 12 and 400 then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  select * into i from lessonlatch.intents where id=intent and program_id=(lessonlatch.pudge_program()).id;
  if not found then return false; end if;
  select * into strict j from lessonlatch.jobs where intent_id=intent for update;
  select * into strict a from lessonlatch.attempts where intent_id=intent;
  if j.finished or j.generation<>expected or (j.expires_at is not null and j.expires_at>clock_timestamp())
    or (evidence is not null and not exists(select 1 from lessonlatch.pudge_observations o where o.intent_id=intent and o.event_id=$5)) then return false; end if;
  if action='hold' then
    update lessonlatch.jobs set available_at='infinity',generation=generation+1,expires_at=null where intent_id=intent;
  elsif action='resume' then
    if a.invoice_hash is null or a.state not in ('dispatching','in_flight','reconciling','settled') then return false; end if;
    update lessonlatch.jobs set available_at=clock_timestamp(),generation=generation+1,expires_at=null where intent_id=intent;
  else
    -- No issuance or send invocation could have been authorized for this intent.
    if a.state<>'reserved' or exists(select 1 from lessonlatch.permits where intent_id=intent) then return false; end if;
    select * into strict r from lessonlatch.reservations where intent_id=intent;
    released:=r.principal_held+r.fee_held;
    update lessonlatch.budgets set held=held-released where learner_id=i.learner_id and program_id=i.program_id;
    update lessonlatch.programs set global_held=global_held-released,checkout_enabled=false where id=i.program_id;
    update lessonlatch.reservations set principal_held=0,fee_held=0 where intent_id=intent;
    update lessonlatch.attempts set state='closed_unpaid' where intent_id=intent;
    update lessonlatch.intents set status='closed_unpaid' where id=intent;
    update lessonlatch.jobs set finished=true,generation=generation+1 where intent_id=intent;
  end if;
  insert into lessonlatch.pudge_operator_audit(intent_id,actor,action,reason,evidence_event,previous_generation)
  values(intent,session_user,action,trim(reason),evidence,expected);
  return true;
end $$;
