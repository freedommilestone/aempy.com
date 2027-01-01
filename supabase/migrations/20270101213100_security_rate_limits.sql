-- Server-only bounded fixed-window counters. Only keyed HMAC digests are
-- persisted; raw client addresses, account identifiers and tokens are absent.
create table public.aempy_security_rate_quota (
 scope text not null check(scope ~ '^[a-z][a-z0-9-]{1,49}$'),
 subject text not null check(subject ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz not null,
 request_count integer not null check(request_count between 0 and 10000),
 primary key(scope,subject)
);
create index aempy_security_rate_quota_expiry on public.aempy_security_rate_quota(expires_at);
alter table public.aempy_security_rate_quota enable row level security;
revoke all on public.aempy_security_rate_quota from public,anon,authenticated;
grant select,insert,update,delete on public.aempy_security_rate_quota to service_role;

create function public.aempy_reserve_security_quota(p_scope text,p_subject text,p_limit integer,p_window_seconds integer,p_global_limit integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 stamp timestamptz := pg_catalog.clock_timestamp();
 expires timestamptz;
 global_key text := pg_catalog.repeat('0',64);
 total integer;
 accepted integer;
begin
 if p_scope is null or p_scope !~ '^[a-z][a-z0-9-]{1,49}$'
  or p_subject is null or p_subject !~ '^[a-f0-9]{64}$' or p_subject=global_key
  or p_limit is null or p_limit not between 1 and 10000
  or p_global_limit is null or p_global_limit not between p_limit and 10000
  or p_window_seconds is null or p_window_seconds not between 10 and 86400 then return false;
 end if;
 -- Align windows to the database clock. All instances share a budget.
 expires := pg_catalog.to_timestamp((pg_catalog.floor(extract(epoch from stamp)/p_window_seconds)+1)*p_window_seconds);
 insert into public.aempy_security_rate_quota(scope,subject,expires_at,request_count)
 values(p_scope,global_key,expires,0) on conflict(scope,subject) do nothing;
 -- Serialize admission for this scope. A saturated subject cannot consume
 -- everyone else's budget; a saturated global budget cannot create new rows.
 select q.request_count into total from public.aempy_security_rate_quota q
 where q.scope=p_scope and q.subject=global_key for update;
 stamp := pg_catalog.clock_timestamp();
 expires := pg_catalog.to_timestamp((pg_catalog.floor(extract(epoch from stamp)/p_window_seconds)+1)*p_window_seconds);
 -- Prune a bounded number of expired identity rows each call. The global
 -- cap limits new IDs even when a bot rotates IP addresses. Global rows are
 -- stable per scope and never pruned (only fixed application scopes exist).
 delete from public.aempy_security_rate_quota q where (q.scope,q.subject) in (
  select old.scope,old.subject from public.aempy_security_rate_quota old
  where old.scope=p_scope and old.expires_at<=stamp and old.subject<>global_key order by old.expires_at limit 64
  for update skip locked
 );
 update public.aempy_security_rate_quota q set request_count=0,expires_at=expires
 where q.scope=p_scope and q.subject=global_key and q.expires_at<=stamp;
 select q.request_count into total from public.aempy_security_rate_quota q where q.scope=p_scope and q.subject=global_key;
 if total>=p_global_limit then return false; end if;
 insert into public.aempy_security_rate_quota(scope,subject,expires_at,request_count)
 values(p_scope,p_subject,expires,1)
 on conflict(scope,subject) do update set
 request_count=case when aempy_security_rate_quota.expires_at<=stamp then 1 else aempy_security_rate_quota.request_count+1 end,
 expires_at=case when aempy_security_rate_quota.expires_at<=stamp then expires else aempy_security_rate_quota.expires_at end
 where aempy_security_rate_quota.expires_at<=stamp or aempy_security_rate_quota.request_count<p_limit
 returning request_count into accepted;
 if accepted is null then return false; end if;
 update public.aempy_security_rate_quota q set request_count=q.request_count+1
 where q.scope=p_scope and q.subject=global_key;
 return true;
end;
$$;
revoke all on function public.aempy_reserve_security_quota(text,text,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.aempy_reserve_security_quota(text,text,integer,integer,integer) to service_role;
