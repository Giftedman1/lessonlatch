-- Phase 1 catalog, ownership and spending-policy tables.
create schema lessonlatch;
revoke all on schema lessonlatch from public;
grant usage on schema lessonlatch to authenticated;

create table lessonlatch.educators (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  name text not null
);
create table lessonlatch.courses (
  id uuid primary key default gen_random_uuid(),
  educator_id uuid not null references lessonlatch.educators,
  slug text not null unique,
  title text not null,
  summary text not null,
  published boolean not null default false,
  learn_to_own boolean not null default true check (learn_to_own)
);
create table lessonlatch.checkpoints (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references lessonlatch.courses,
  ordinal smallint not null check (ordinal > 0),
  title text not null,
  summary text not null,
  is_preview boolean not null,
  unique(course_id, ordinal),
  unique(id, course_id)
);
create table lessonlatch.prerequisites (
  course_id uuid not null,
  checkpoint_id uuid not null,
  prerequisite_id uuid not null,
  guidance text not null,
  primary key(checkpoint_id, prerequisite_id),
  check(checkpoint_id <> prerequisite_id),
  foreign key(checkpoint_id, course_id) references lessonlatch.checkpoints(id, course_id),
  foreign key(prerequisite_id, course_id) references lessonlatch.checkpoints(id, course_id)
);
create table lessonlatch.price_versions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references lessonlatch.courses,
  published boolean not null default false,
  full_cents bigint not null check (full_cents > 0),
  full_shannons bigint not null check (full_shannons > 0),
  commission_bps integer not null default 1200 check (commission_bps between 0 and 10000),
  unique(id, course_id)
);
create unique index one_published_version on lessonlatch.price_versions(course_id) where published;
create table lessonlatch.checkpoint_prices (
  price_version_id uuid not null,
  course_id uuid not null,
  checkpoint_id uuid not null,
  cents bigint not null check (cents > 0),
  shannons bigint not null check (shannons > 0),
  primary key(price_version_id, checkpoint_id),
  foreign key(price_version_id, course_id) references lessonlatch.price_versions(id, course_id),
  foreign key(checkpoint_id, course_id) references lessonlatch.checkpoints(id, course_id)
);
create table lessonlatch.learner_price_versions (
  learner_id uuid not null references auth.users(id),
  course_id uuid not null,
  price_version_id uuid not null,
  pinned_at timestamptz not null default now(),
  primary key(learner_id, course_id),
  unique(learner_id, course_id, price_version_id),
  foreign key(price_version_id, course_id) references lessonlatch.price_versions(id, course_id)
);

create function lessonlatch.protect_prices() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'price_versions' then
    if old.published then raise exception 'Published prices are frozen'; end if;
    if tg_op = 'UPDATE' and new.published then
      if (select count(*) from lessonlatch.checkpoints c where c.course_id = new.course_id and not c.is_preview)
        <> (select count(*) from lessonlatch.checkpoint_prices p join lessonlatch.checkpoints c on c.id=p.checkpoint_id
            where p.price_version_id = new.id and not c.is_preview)
        or new.full_cents is distinct from (select sum(cents)::bigint from lessonlatch.checkpoint_prices where price_version_id = new.id)
        or new.full_shannons is distinct from (select sum(shannons)::bigint from lessonlatch.checkpoint_prices where price_version_id = new.id)
        or exists (select 1 from lessonlatch.checkpoint_prices p join lessonlatch.checkpoints c on c.id=p.checkpoint_id
          where p.price_version_id = new.id and c.is_preview) then
        raise exception 'Published bundle must match all paid checkpoints';
      end if;
    end if;
  else
    if tg_op <> 'INSERT' and exists (
      select 1 from lessonlatch.price_versions where id = old.price_version_id and published
    ) then raise exception 'Published prices are frozen'; end if;
    if tg_op <> 'DELETE' and exists (
      select 1 from lessonlatch.price_versions where id = new.price_version_id and published
    ) then raise exception 'Published prices are frozen'; end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger freeze_price_versions before update or delete on lessonlatch.price_versions
for each row execute function lessonlatch.protect_prices();
create trigger freeze_checkpoint_prices before insert or update or delete on lessonlatch.checkpoint_prices
for each row execute function lessonlatch.protect_prices();

create table lessonlatch.programs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  mode text not null check (mode in ('simulation','pudge')),
  checkout_enabled boolean not null default false,
  suggested_budget bigint not null default 15000000 check (suggested_budget >= 0),
  maximum_budget bigint not null default 50000000 check (maximum_budget >= suggested_budget),
  global_cap bigint not null default 1000000000 check (global_cap >= 0),
  global_held bigint not null default 0 check (global_held >= 0),
  global_settled bigint not null default 0 check (global_settled >= 0),
  liquidity_floor bigint not null default 500000000 check (liquidity_floor >= 0),
  fee_cap bigint not null default 1000 check (fee_cap >= 0),
  quote_seconds integer not null default 120 check (quote_seconds > 0),
  invoice_seconds integer not null default 600 check (invoice_seconds between 1 and 600),
  review_seconds integer not null default 300 check (review_seconds > 0),
  genesis text not null,
  payer_identity text not null,
  merchant_identity text not null,
  channel_id text not null,
  check (payer_identity <> merchant_identity)
);
create table lessonlatch.budgets (
  learner_id uuid not null references auth.users(id),
  program_id uuid not null references lessonlatch.programs,
  limit_shannons bigint not null check (limit_shannons >= 0),
  authorized_at timestamptz not null,
  held bigint not null default 0 check (held >= 0),
  settled bigint not null default 0 check (settled >= 0),
  primary key(learner_id, program_id)
);
create table lessonlatch.quotes (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null,
  program_id uuid not null references lessonlatch.programs,
  course_id uuid not null,
  price_version_id uuid not null,
  target_checkpoint uuid,
  coverage uuid[] not null check (cardinality(coverage) > 0),
  reference_cents bigint not null check (reference_cents > 0),
  principal bigint not null check (principal > 0),
  fee_cap bigint not null check (fee_cap >= 0),
  expires_at timestamptz not null,
  foreign key(learner_id,course_id,price_version_id)
    references lessonlatch.learner_price_versions(learner_id,course_id,price_version_id),
  foreign key(target_checkpoint, course_id) references lessonlatch.checkpoints(id, course_id)
);
create table lessonlatch.intents (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null unique references lessonlatch.quotes,
  learner_id uuid not null,
  program_id uuid not null,
  course_id uuid not null references lessonlatch.courses,
  idempotency_key text not null check (char_length(idempotency_key) between 1 and 128),
  status text not null default 'pending' check (status in ('pending','fulfilled','closed_unpaid')),
  confirmed_at timestamptz not null default now(),
  unique(learner_id, idempotency_key),
  foreign key(learner_id,program_id) references lessonlatch.budgets
);
create unique index one_unresolved_course_purchase on lessonlatch.intents(learner_id,course_id)
where status = 'pending';
create table lessonlatch.reservations (
  intent_id uuid primary key references lessonlatch.intents,
  principal_held bigint not null check (principal_held >= 0),
  fee_held bigint not null check (fee_held >= 0)
);
create table lessonlatch.attempts (
  intent_id uuid primary key references lessonlatch.intents,
  state text not null default 'reserved' check (state in ('reserved','issuing','issuance_unknown','invoice_bound',
    'dispatching','in_flight','reconciling','settled','closed_unpaid')),
  invoice_hash text check (invoice_hash ~ '^0x[0-9a-f]{64}$'),
  invoice_expires_at timestamptz,
  invoice_amount bigint check (invoice_amount > 0),
  merchant_identity text not null,
  payer_identity text not null,
  genesis text not null,
  review_after timestamptz,
  check ((invoice_hash is null) = (invoice_expires_at is null) and (invoice_hash is null) = (invoice_amount is null)),
  unique(genesis, invoice_hash)
);
create table lessonlatch.workers (
  id uuid primary key,
  program_id uuid not null references lessonlatch.programs,
  enabled boolean not null default false
);
create table lessonlatch.jobs (
  intent_id uuid primary key references lessonlatch.intents,
  available_at timestamptz not null default now(),
  worker_id uuid references lessonlatch.workers,
  generation bigint not null default 0 check (generation >= 0),
  expires_at timestamptz,
  finished boolean not null default false
);
create index due_jobs on lessonlatch.jobs(available_at) where not finished;
create table lessonlatch.permits (
  intent_id uuid not null references lessonlatch.attempts,
  action text not null check (action in ('issue','send')),
  worker_id uuid not null references lessonlatch.workers,
  generation bigint not null,
  granted_at timestamptz not null default now(),
  execute_by timestamptz not null,
  primary key(intent_id,action)
);
create table lessonlatch.payer_gates (
  genesis text not null,
  payer_identity text not null,
  intent_id uuid not null unique references lessonlatch.attempts,
  primary key(genesis,payer_identity)
);
create table lessonlatch.receipts (
  intent_id uuid primary key references lessonlatch.intents,
  learner_id uuid not null references auth.users(id),
  course_id uuid not null references lessonlatch.courses,
  educator_id uuid not null references lessonlatch.educators,
  price_version_id uuid not null references lessonlatch.price_versions,
  genesis text not null,
  payment_hash text not null check (payment_hash ~ '^0x[0-9a-f]{64}$'),
  merchant_identity text not null,
  reference_cents bigint not null check (reference_cents > 0),
  principal bigint not null check (principal > 0),
  commission_cents bigint not null check (commission_cents between 0 and reference_cents),
  commission_shannons bigint not null check (commission_shannons between 0 and principal),
  payer_fee bigint check (payer_fee >= 0),
  merchant_paid_at timestamptz not null default now(),
  unique (genesis, payment_hash),
  unique (intent_id, learner_id, course_id)
);
create index educator_receipts on lessonlatch.receipts(educator_id);
create index learner_course_credit on lessonlatch.receipts(learner_id,course_id,price_version_id);
create table lessonlatch.entitlements (
  learner_id uuid not null references auth.users(id),
  checkpoint_id uuid not null,
  course_id uuid not null,
  receipt_id uuid not null,
  granted_at timestamptz not null default now(),
  primary key(learner_id,checkpoint_id),
  foreign key(checkpoint_id,course_id) references lessonlatch.checkpoints(id,course_id),
  foreign key(receipt_id, learner_id, course_id) references lessonlatch.receipts(intent_id, learner_id, course_id)
);
create table lessonlatch.learning_progress (
  learner_id uuid not null references auth.users(id),
  checkpoint_id uuid not null references lessonlatch.checkpoints,
  completed boolean not null,
  updated_at timestamptz not null default now(),
  primary key(learner_id,checkpoint_id)
);
create table lessonlatch.assets (
  id uuid primary key default gen_random_uuid(),
  checkpoint_id uuid not null references lessonlatch.checkpoints,
  object_key text not null unique,
  published boolean not null default false
);

do $$
declare t record;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname='lessonlatch' loop
    execute format('alter table lessonlatch.%I enable row level security', t.tablename);
  end loop;
end $$;
create policy own_budgets on lessonlatch.budgets for select to authenticated using (learner_id = (select auth.uid()));
create policy own_entitlements on lessonlatch.entitlements for select to authenticated using (learner_id = (select auth.uid()));
create policy own_progress on lessonlatch.learning_progress for select to authenticated using (learner_id = (select auth.uid()));
grant select on lessonlatch.budgets, lessonlatch.entitlements, lessonlatch.learning_progress to authenticated;
revoke execute on all functions in schema lessonlatch from public, anon, authenticated;
