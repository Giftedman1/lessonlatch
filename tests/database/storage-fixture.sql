-- Only for the network-isolated disposable Postgres smoke test.
-- The actual Storage HTTP service owns these tables in a Supabase project.
create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text not null, public boolean);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets,
  name text not null,
  unique(bucket_id,name)
);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select on storage.objects to authenticated;
