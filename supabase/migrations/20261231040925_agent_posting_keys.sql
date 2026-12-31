-- A one-purpose, revocable posting credential; never a Supabase session.
-- Only SHA-256 digests of random 256-bit keys are stored. No browser roles
-- may read this table, its hashes, other owners, or request counters.
create table public.aempy_agent_post_keys (
 user_id uuid primary key references auth.users(id) on delete cascade,
 key_hash text not null unique check (key_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null check (expires_at > created_at and expires_at <= created_at + interval '30 days'),
 window_start timestamptz not null default now(),
 request_count integer not null default 0 check (request_count between 0 and 60)
);
alter table public.aempy_agent_post_keys enable row level security;
revoke all on public.aempy_agent_post_keys from public, anon, authenticated;
grant select,insert,update,delete on public.aempy_agent_post_keys to service_role;
create function public.aempy_reserve_agent_request(p_key_hash text)
returns boolean language sql security invoker set search_path='' as $$
 with reserved as (
   update public.aempy_agent_post_keys
   set request_count=case when window_start <= now()-interval '1 hour' then 1 else request_count+1 end,
    window_start=case when window_start <= now()-interval '1 hour' then now() else window_start end
   where key_hash=p_key_hash and expires_at>now()
    and (window_start <= now()-interval '1 hour' or request_count<60)
   returning 1
 ) select exists(select 1 from reserved);
$$;
revoke all on function public.aempy_reserve_agent_request(text) from public,anon,authenticated;
grant execute on function public.aempy_reserve_agent_request(text) to service_role;
