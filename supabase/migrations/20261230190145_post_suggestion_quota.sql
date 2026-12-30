-- Reserve paid AI calls atomically, using private counters only. No draft text
-- or generated output is stored in the quota table. Both limits are UTC daily.
create schema aempy_ai_private;
revoke all on schema aempy_ai_private from public, anon, authenticated;
grant usage on schema aempy_ai_private to authenticated;
create table aempy_ai_private.post_suggestion_usage (
 day date not null,
 user_id uuid not null,
 used integer not null check (used between 1 and 5),
 primary key(day,user_id)
);
alter table aempy_ai_private.post_suggestion_usage enable row level security;
revoke all on aempy_ai_private.post_suggestion_usage from public, anon, authenticated;

create function aempy_ai_private.reserve_post_suggestion()
returns boolean language plpgsql security definer set search_path='' as $$
declare
 uid uuid := auth.uid();
 today date := (pg_catalog.timezone('UTC',pg_catalog.now()))::date;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or not exists(
  select 1 from public.aempy_birthdays b where b.user_id=uid and b.birth_date <= (today-interval '18 years')::date
 ) then return false; end if;
 -- Serialize admission across all users to guarantee a project-wide cap.
 perform pg_catalog.pg_advisory_xact_lock(1654188328,20261230);
 delete from aempy_ai_private.post_suggestion_usage where day < today-2;
 if coalesce((select sum(used) from aempy_ai_private.post_suggestion_usage where day=today),0)>=50 then return false; end if;
 if coalesce((select used from aempy_ai_private.post_suggestion_usage where day=today and user_id=uid),0)>=5 then return false; end if;
 insert into aempy_ai_private.post_suggestion_usage(day,user_id,used) values(today,uid,1)
 on conflict(day,user_id) do update set used=aempy_ai_private.post_suggestion_usage.used+1;
 return true;
end;
$$;
revoke all on function aempy_ai_private.reserve_post_suggestion() from public, anon, authenticated;
grant execute on function aempy_ai_private.reserve_post_suggestion() to authenticated;

-- The exposed RPC is invoker-security. Only the internal helper can bypass
-- table RLS, and it derives identity and checks eligibility from the JWT.
create function public.aempy_reserve_post_suggestion()
returns boolean language sql security invoker set search_path='' as $$
 select aempy_ai_private.reserve_post_suggestion();
$$;
revoke all on function public.aempy_reserve_post_suggestion() from public, anon, authenticated;
grant execute on function public.aempy_reserve_post_suggestion() to authenticated;
