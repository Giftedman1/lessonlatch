create function pg_temp.close_phase6c_collision(
  target uuid, candidate_hash text, journal_expires timestamptz,
  journal_digest text, review_emails text[]
) returns jsonb language plpgsql set search_path='' as $$
declare
  i lessonlatch.intents;
  a lessonlatch.attempts;
  j lessonlatch.jobs;
  q lessonlatch.quotes;
  r lessonlatch.reservations;
  b lessonlatch.budgets;
  p lessonlatch.programs;
  issue lessonlatch.permits;
  prior uuid;
  released bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(60421301);
  if target <> 'b00aa9b9-1aef-47dc-804a-93c948479fa6'::uuid
    or candidate_hash !~ '^0x[0-9a-f]{64}$'
    or journal_digest !~ '^[0-9a-f]{64}$'
    or journal_expires > clock_timestamp()
    or not exists(select 1 from lessonlatch.demo_setup where project_ref='ngkowcpbshepxeyvoajs')
    or exists(select 1 from lessonlatch.programs where mode <> 'simulation')
  then raise exception 'Sandbox recovery identity mismatch'; end if;

  select * into strict i from lessonlatch.intents where id=target for update;
  select * into strict a from lessonlatch.attempts where intent_id=target for update;
  select * into strict j from lessonlatch.jobs where intent_id=target for update;
  select * into strict q from lessonlatch.quotes where id=i.quote_id;
  select * into strict r from lessonlatch.reservations where intent_id=target for update;
  select * into strict b from lessonlatch.budgets where learner_id=i.learner_id and program_id=i.program_id for update;
  select * into strict p from lessonlatch.programs where id=i.program_id for update;
  select * into strict issue from lessonlatch.permits where intent_id=target and action='issue';

  if i.status <> 'pending' or i.course_id <> '3d95fdd4-1357-483e-b307-4b737bbb662d'::uuid
    or q.target_checkpoint is distinct from '70388228-18b1-44df-960b-a75e34478e38'::uuid
    or (q.principal,q.fee_cap,q.reference_cents) is distinct from (2000000::bigint,1000::bigint,200::bigint)
    or not exists(select 1 from auth.users where id=i.learner_id and email=any(review_emails))
    or not exists(select 1 from lessonlatch.simulation_members where learner_id=i.learner_id)
    or p.id is distinct from (lessonlatch.sim_program()).id or a.genesis <> 'simulation-network'
    or a.state <> 'issuance_unknown' or a.invoice_hash is not null or a.invoice_amount is not null or a.invoice_expires_at is not null
    or j.finished or j.generation <> 2 or j.worker_id is distinct from issue.worker_id
    or j.expires_at is null or j.expires_at > clock_timestamp() or j.available_at <> 'infinity'::timestamptz
    or issue.generation <> 1 or issue.execute_by > clock_timestamp()
    or journal_expires <= issue.granted_at
    or exists(select 1 from lessonlatch.workers where program_id=p.id and simulation_heartbeat_at>clock_timestamp()-interval '30 seconds')
    or exists(select 1 from lessonlatch.permits where intent_id=target and action='send')
    or exists(select 1 from lessonlatch.payer_gates where intent_id=target)
    or exists(select 1 from lessonlatch.simulation_observations where intent_id=target)
    or exists(select 1 from lessonlatch.receipts where intent_id=target)
    or exists(select 1 from lessonlatch.entitlements where learner_id=i.learner_id)
    or (r.principal_held,r.fee_held,b.limit_shannons,b.held,b.settled,p.global_held)
      is distinct from (2000000::bigint,1000::bigint,30000000::bigint,2001000::bigint,0::bigint,2001000::bigint)
  then raise exception 'Sandbox recovery preconditions changed'; end if;

  select other.intent_id into strict prior from lessonlatch.attempts other
    join lessonlatch.receipts receipt on receipt.intent_id=other.intent_id
    where other.intent_id<>target and other.genesis='simulation-network' and other.state='settled'
      and other.invoice_hash=candidate_hash and receipt.payment_hash=candidate_hash;

  released := r.principal_held+r.fee_held;
  update lessonlatch.jobs set finished=true, generation=j.generation+1,
    expires_at=null, worker_id=null, simulation_instance_id=null where intent_id=target;
  update lessonlatch.attempts set state='closed_unpaid' where intent_id=target;
  update lessonlatch.intents set status='closed_unpaid' where id=target;
  update lessonlatch.budgets set held=held-released where learner_id=i.learner_id and program_id=i.program_id;
  update lessonlatch.programs set global_held=global_held-released where id=p.id;
  update lessonlatch.reservations set principal_held=0, fee_held=0 where intent_id=target;

  insert into lessonlatch.simulation_recovery_audit
    (intent_id,operator_role,reason,prior_intent_id,journal_sha256,journal_expired_at,released_shannons,previous_generation,terminal_generation)
    values (target,current_user,'expired unbound simulator invoice with identity collision and no payer payment',prior,
      journal_digest,journal_expires,released,j.generation,j.generation+1);

  return jsonb_build_object('purchaseId',target,'releasedShannons',released,'status','closed_unpaid',
    'issuePermits',1,'sendPermits',0,'terminalGeneration',j.generation+1,'jobFinished',true);
end $$;
