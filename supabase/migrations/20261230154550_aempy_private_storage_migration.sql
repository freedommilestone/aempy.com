-- Additive, server-only storage tables. Existing auth/profile tables and
-- Vercel objects are untouched. JSON text preserves exact source bytes.
create table public.aempy_storage_documents (
  path text primary key check (char_length(path) between 1 and 512 and path ~ '^[A-Za-z0-9_./:-]+\.json$' and path !~ '(^|/)\.\.?(/|$)' and path !~ '(^/|//)'),
  body text not null check (octet_length(body) <= 20971520 and body::jsonb is not null),
  etag uuid not null,
  content_type text not null default 'application/json' check (content_type = 'application/json'),
  content_sha256 text not null check (content_sha256 ~ '^[a-f0-9]{64}$'),
  updated_at timestamptz not null,
  size_bytes int generated always as (octet_length(body)) stored
);
alter table public.aempy_storage_documents enable row level security;
revoke all on table public.aempy_storage_documents from public, anon, authenticated;
grant select, insert, update on table public.aempy_storage_documents to service_role;

-- A nonempty, byte-verified, complete source inventory is mandatory before
-- the application can switch to Supabase. The marker is not user-writable.
create table public.aempy_storage_migration (
  id text primary key check (id = 'blob-v1'),
  source_count int not null check (source_count > 0),
  source_bytes bigint not null check (source_bytes > 0),
  source_digest text not null check (source_digest ~ '^[a-f0-9]{64}$'),
  verified_at timestamptz not null
);
alter table public.aempy_storage_migration enable row level security;
revoke all on table public.aempy_storage_migration from public, anon, authenticated;
grant select, insert on table public.aempy_storage_migration to service_role;
