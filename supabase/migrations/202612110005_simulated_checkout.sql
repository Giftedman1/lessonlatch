-- Simulation-only server boundary. The browser Data API never receives these privileges.
do $$ begin
  if not exists (select 1 from pg_roles where rolname='lessonlatch_app') then
    create role lessonlatch_app nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
  elsif exists (select 1 from pg_roles where rolname='lessonlatch_app'
                and (rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls)) then
    raise exception 'Unexpected application role privileges';
  end if;
end $$;
grant usage on schema lessonlatch to lessonlatch_app;

alter table lessonlatch.jobs add column simulation_instance_id uuid;
alter table lessonlatch.workers add column simulation_heartbeat_at timestamptz;
create table lessonlatch.simulation_members (
  learner_id uuid primary key references auth.users(id)
);
create table lessonlatch.simulation_observations (
  intent_id uuid not null references lessonlatch.intents,
  event_id uuid not null,
  worker_id uuid not null references lessonlatch.workers,
  instance_id uuid not null,
  generation bigint not null,
  evidence jsonb not null,
  recorded_at timestamptz not null default now(),
  primary key(intent_id,event_id)
);
alter table lessonlatch.simulation_members enable row level security;
alter table lessonlatch.simulation_observations enable row level security;

create function lessonlatch.sim_program()
returns lessonlatch.programs language sql stable set search_path='' as $$
  select p from lessonlatch.programs p where p.name='Pudge demonstration'
  and p.mode='simulation' and p.genesis='simulation-network'
  and p.payer_identity='simulation-payer' and p.merchant_identity='simulation-merchant'
  and p.channel_id='simulation-channel';
$$;

create function lessonlatch.sim_quote(learner uuid, course uuid, checkpoint uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p lessonlatch.programs := lessonlatch.sim_program(); q lessonlatch.quotes; quote_id uuid;
begin
  if p.id is null or not p.checkout_enabled or not exists(select 1 from lessonlatch.simulation_members m where m.learner_id=learner) then
    return null;
  end if;
  if not exists(select 1 from lessonlatch.courses c where c.id=course and c.published) then return null; end if;
  -- create_quote binds the current learner and their pricing version.
  quote_id := lessonlatch.create_quote(learner,p.id,course,checkpoint);
  select * into strict q from lessonlatch.quotes where id=quote_id;
  return jsonb_build_object('quoteId',q.id,'courseId',q.course_id,'catalogVersionId',q.price_version_id,
    'uncoveredCheckpointIds',q.coverage,'referencePriceCents',q.reference_cents::text,
    'principalShannons',q.principal::text,'feeCapShannons',q.fee_cap::text,
    'maxDebitShannons',(q.principal+q.fee_cap)::text,'expiresAt',q.expires_at,'currency','Fibt','mode','simulation');
end $$;

create function lessonlatch.sim_purchase(learner uuid, purchase uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('purchaseId',i.id,'courseId',i.course_id,'status',i.status,
    'pendingReason',case when i.status <> 'pending' then null when a.state='issuance_unknown'
      or (a.state in ('dispatching','in_flight','reconciling') and a.review_after <= now()) then 'under_review'
      when a.state in ('dispatching','in_flight','reconciling') then 'checking_payment' else 'queued' end,
    'principalShannons',q.principal::text,'referencePriceCents',q.reference_cents::text,
    'feeShannons',r.payer_fee::text,'feeState',case when r.payer_fee is not null then 'final'
      when r.intent_id is not null then 'pending' else 'not_yet_known' end,
    'receiptId',r.intent_id,'createdAt',i.confirmed_at,'mode','simulation','currency','Fibt')
  from lessonlatch.intents i
  join lessonlatch.quotes q on q.id=i.quote_id
  join lessonlatch.attempts a on a.intent_id=i.id
  left join lessonlatch.receipts r on r.intent_id=i.id
  where i.id=purchase and i.learner_id=learner and a.genesis='simulation-network'
    and i.program_id=(lessonlatch.sim_program()).id;
$$;

create function lessonlatch.sim_confirm(learner uuid, quote uuid, request_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p lessonlatch.programs := lessonlatch.sim_program(); intent uuid;
begin
  if p.id is null or not exists(select 1 from lessonlatch.simulation_members m where m.learner_id=learner)
    or not exists(select 1 from lessonlatch.quotes q where q.id=quote and q.learner_id=learner and q.program_id=p.id) then
    return null;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  if not exists(select 1 from lessonlatch.intents i where i.learner_id=learner and i.idempotency_key=request_key)
    and not exists(select 1 from lessonlatch.workers w where w.program_id=p.id and w.enabled
      and w.simulation_heartbeat_at>clock_timestamp()-interval '30 seconds') then
    raise exception 'Simulation worker offline';
  end if;
  intent := lessonlatch.confirm_purchase(learner,quote,request_key,true);
  return lessonlatch.sim_purchase(learner,intent);
end $$;

create function lessonlatch.sim_worker(worker uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from lessonlatch.workers w where w.id=worker and w.enabled
    and w.program_id=(lessonlatch.sim_program()).id);
$$;

create function lessonlatch.sim_heartbeat(worker uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update lessonlatch.workers set simulation_heartbeat_at=clock_timestamp() where id=worker and lessonlatch.sim_worker(worker);
  return found;
end $$;

create function lessonlatch.sim_claim(worker uuid, instance uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j lessonlatch.jobs; a lessonlatch.attempts; q lessonlatch.quotes;
  p lessonlatch.programs := lessonlatch.sim_program(); result jsonb; held lessonlatch.reservations;
begin
  if not lessonlatch.sim_worker(worker) then return null; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  j := lessonlatch.claim_job(worker);
  if j.intent_id is null or instance is null then return null; end if;
  update lessonlatch.jobs set simulation_instance_id=instance where intent_id=j.intent_id;
  select * into strict a from lessonlatch.attempts where intent_id=j.intent_id;
  select q1.* into strict q from lessonlatch.intents i join lessonlatch.quotes q1 on q1.id=i.quote_id where i.id=j.intent_id;
  if a.state in ('issuing','issuance_unknown') then
    update lessonlatch.attempts set state='issuance_unknown' where intent_id=j.intent_id;
    update lessonlatch.jobs set available_at='infinity',expires_at=clock_timestamp() where intent_id=j.intent_id;
    return null;
  end if;
  if a.state in ('reserved','invoice_bound') and
     (not p.checkout_enabled or (a.state='invoice_bound' and a.invoice_expires_at<=clock_timestamp())) then
    if exists(select 1 from lessonlatch.permits where intent_id=j.intent_id and action='send') then
      raise exception 'Cannot release an authorized payment';
    end if;
    select * into strict held from lessonlatch.reservations where intent_id=j.intent_id;
    update lessonlatch.budgets set held=lessonlatch.budgets.held-held.principal_held-held.fee_held
      where learner_id=q.learner_id and program_id=p.id;
    update lessonlatch.programs set global_held=global_held-held.principal_held-held.fee_held where id=p.id;
    update lessonlatch.reservations set principal_held=0,fee_held=0 where intent_id=j.intent_id;
    update lessonlatch.attempts set state='closed_unpaid' where intent_id=j.intent_id;
    update lessonlatch.intents set status='closed_unpaid' where id=j.intent_id;
    update lessonlatch.jobs set finished=true where intent_id=j.intent_id;
    return null;
  end if;
  result := jsonb_build_object('jobId',j.intent_id,'attemptId',j.intent_id,'generation',j.generation::text,
    'expiresAt',to_char(j.expires_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
  if a.state='reserved' then
    return result || jsonb_build_object('action','issue','amountShannons',q.principal::text,'invoiceSeconds',p.invoice_seconds);
  elsif a.state='invoice_bound' then
    return result || jsonb_build_object('action','send','paymentHash',a.invoice_hash,
      'amountShannons',q.principal::text,'feeCapShannons',q.fee_cap::text);
  elsif a.state in ('dispatching','in_flight','reconciling','settled') then
    return result || jsonb_build_object('action','observe','paymentHash',a.invoice_hash);
  end if;
  return null;
end $$;

create function lessonlatch.sim_permit(worker uuid, instance uuid, intent uuid, fence bigint, requested text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare expires timestamptz;
begin
  if not lessonlatch.sim_worker(worker) then return null; end if;
  -- Fixed virtual liquidity and fee belong to the simulator only.
  if not exists(select 1 from lessonlatch.jobs where intent_id=intent and simulation_instance_id=instance) then return null; end if;
  expires := lessonlatch.grant_permit(intent,worker,fence,requested,9999000000,0);
  if expires is null then return null; end if;
  return jsonb_build_object('jobId',intent,'attemptId',intent,'generation',fence::text,
    'action',requested,'executeBy',to_char(expires at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
end $$;

create function lessonlatch.sim_report(worker uuid, instance uuid, intent uuid, fence bigint, event uuid, report jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare a lessonlatch.attempts; proof jsonb; old lessonlatch.simulation_observations;
begin
  if not lessonlatch.sim_worker(worker) or report is null then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  select * into old from lessonlatch.simulation_observations where intent_id=intent and event_id=event;
  if found then
    return old.worker_id=worker and old.instance_id=instance and old.generation=fence and old.evidence=report;
  end if;
  perform lessonlatch.lock_leased_job(intent,worker,fence);
  if not exists(select 1 from lessonlatch.jobs where intent_id=intent and simulation_instance_id=instance) then return false; end if;
  select * into strict a from lessonlatch.attempts where intent_id=intent;
  if a.genesis<>'simulation-network' then return false; end if;
  case report->>'kind'
    when 'invoice' then
      proof := report->'receipt';
      if proof->>'genesis' is distinct from 'simulation-network' or proof->>'merchantIdentity' is distinct from 'simulation-merchant'
        or proof->>'currency' is distinct from 'Fibt' or (proof->>'nativeCkb')::boolean is distinct from true then
        return false;
      end if;
      if a.state='issuing' and proof->>'status'='Open' then
        perform lessonlatch.bind_invoice(intent,worker,fence,proof->>'hash',(proof->>'amountShannons')::bigint,
          proof->>'merchantIdentity',proof->>'genesis',proof->>'currency',true,
          to_timestamp((proof->>'expiresAt')::bigint/1000.0));
        update lessonlatch.jobs set expires_at=clock_timestamp(),available_at=clock_timestamp() where intent_id=intent;
      elsif proof->>'status'='Paid' then
        perform lessonlatch.record_merchant_paid(intent,worker,fence,proof->>'hash',(proof->>'amountShannons')::bigint,
          proof->>'merchantIdentity',proof->>'genesis',proof->>'currency',true,'Paid');
      elsif a.invoice_hash is distinct from (proof->>'hash') or a.invoice_amount is distinct from (proof->>'amountShannons')::bigint then
        return false;
      end if;
    when 'payer' then
      if a.invoice_hash is null or a.invoice_hash is distinct from (report->>'hash') then return false; end if;
      if a.state='settled' and report->>'state'='Success' then
        perform lessonlatch.finalize_drained_payment(intent,worker,fence,a.invoice_hash,a.payer_identity,a.genesis,
          true,0,(report->>'feeShannons')::bigint);
      elsif a.state in ('dispatching','in_flight','reconciling') then
        update lessonlatch.attempts set state=case when report->>'state' in ('Created','Inflight') then 'in_flight'
          else 'reconciling' end where intent_id=intent;
        update lessonlatch.jobs set expires_at=clock_timestamp(),available_at=clock_timestamp()+interval '1 second' where intent_id=intent;
      else return false;
      end if;
    when 'ambiguous' then
      if a.state in ('issuing','dispatching','in_flight','reconciling') and report->>'action'<>'observe' then
        perform lessonlatch.mark_uncertain(intent,worker,fence);
      end if;
    else return false;
  end case;
  insert into lessonlatch.simulation_observations values(intent,event,worker,instance,fence,report,clock_timestamp());
  return true;
end $$;

revoke execute on all functions in schema lessonlatch from public, anon, authenticated;
grant execute on function lessonlatch.sim_quote(uuid,uuid,uuid),lessonlatch.sim_confirm(uuid,uuid,text),
  lessonlatch.sim_purchase(uuid,uuid),lessonlatch.sim_heartbeat(uuid),lessonlatch.sim_claim(uuid,uuid),lessonlatch.sim_permit(uuid,uuid,uuid,bigint,text),
  lessonlatch.sim_report(uuid,uuid,uuid,bigint,uuid,jsonb) to lessonlatch_app;
