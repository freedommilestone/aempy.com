-- Stable public identifiers and labels; server-maintained, append-only change dates.
-- No auth IDs, emails, previous names or private data in public projections.
alter table public.aempy_profiles
 add column channel_name text,
 add column avatar_jpeg text,
 add constraint aempy_channel_name_format check (channel_name is null or (
  char_length(channel_name) between 1 and 60 and channel_name=btrim(channel_name)
  and channel_name !~ '[[:cntrl:]]' and lower(channel_name) not in ('aempy','admin','administrator','support','moderator','staff','system','official','root')
 )),
 add constraint aempy_avatar_format check (avatar_jpeg is null or (
  length(avatar_jpeg) between 24 and 80000 and avatar_jpeg ~ '^/9j/[A-Za-z0-9+/]+={0,2}$'
 ));
grant update(username,channel_name,avatar_jpeg) on public.aempy_profiles to authenticated;
create table aempy_private.reserved_handles (
 username text primary key, user_id uuid not null references auth.users(id) on delete cascade
);
alter table aempy_private.reserved_handles enable row level security;
revoke all on aempy_private.reserved_handles from public,anon,authenticated;
insert into aempy_private.reserved_handles select username,user_id from public.aempy_profiles;
create table public.aempy_public_profiles (
 public_id text primary key check(public_id ~ '^[a-f0-9]{64}$'),
 channel_key text not null,
 username text not null unique,
 display_name text not null,
 channel_name text not null,
 avatar_jpeg text,
 has_avatar boolean generated always as (avatar_jpeg is not null) stored,
 created_at timestamptz not null,
 tracking_since timestamptz not null default now(),
 username_changes timestamptz[] not null default '{}',
 display_name_changes timestamptz[] not null default '{}',
 channel_name_changes timestamptz[] not null default '{}',
 avatar_changes timestamptz[] not null default '{}'
);
alter table public.aempy_public_profiles enable row level security;
revoke all on public.aempy_public_profiles from public,anon,authenticated;
grant select on public.aempy_public_profiles to anon,authenticated;
create policy aempy_read_public_profile on public.aempy_public_profiles for select to anon,authenticated using(true);
create function aempy_private.sync_public_profile() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 uid uuid := case when tg_op='DELETE' then old.user_id else new.user_id end;
 member_hash text := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to('aempy-player:user:'||uid::text,'UTF8')),'hex');
 pid text := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to('aempy-public-profile:'||member_hash,'UTF8')),'hex');
 ck text := 'Player '||pg_catalog.left(member_hash,7);
 stamp timestamptz := clock_timestamp();
begin
 if tg_op='DELETE' then
  delete from public.aempy_public_profiles where public_id=pid;
  return old;
 end if;
 -- Past handles remain reserved to the same account, even after a rename.
 insert into aempy_private.reserved_handles(username,user_id) values(new.username,uid) on conflict do nothing;
 if not exists(select 1 from aempy_private.reserved_handles where username=new.username and user_id=uid) then
  raise unique_violation using message='Username is reserved';
 end if;
 if tg_op='UPDATE' and (old.username,old.display_name,old.channel_name,old.avatar_jpeg) is distinct from (new.username,new.display_name,new.channel_name,new.avatar_jpeg) then
  if exists(select 1 from public.aempy_public_profiles p where p.public_id=pid and
    (select count(*) from unnest(p.username_changes||p.display_name_changes||p.channel_name_changes||p.avatar_changes) t where t>stamp-interval '1 hour')>=24) then
   raise exception 'Too many profile changes. Try again later.' using errcode='54000';
  end if;
 end if;
 insert into public.aempy_public_profiles(public_id,channel_key,username,display_name,channel_name,avatar_jpeg,created_at)
 values(pid,ck,new.username,new.display_name,coalesce(new.channel_name,ck),new.avatar_jpeg,new.created_at)
 on conflict(public_id) do update set
 username=excluded.username,display_name=excluded.display_name,channel_name=excluded.channel_name,avatar_jpeg=excluded.avatar_jpeg,
 username_changes=case when aempy_public_profiles.username is distinct from excluded.username then array_append(aempy_public_profiles.username_changes,stamp) else aempy_public_profiles.username_changes end,
 display_name_changes=case when aempy_public_profiles.display_name is distinct from excluded.display_name then array_append(aempy_public_profiles.display_name_changes,stamp) else aempy_public_profiles.display_name_changes end,
 channel_name_changes=case when aempy_public_profiles.channel_name is distinct from excluded.channel_name then array_append(aempy_public_profiles.channel_name_changes,stamp) else aempy_public_profiles.channel_name_changes end,
 avatar_changes=case when aempy_public_profiles.avatar_jpeg is distinct from excluded.avatar_jpeg then array_append(aempy_public_profiles.avatar_changes,stamp) else aempy_public_profiles.avatar_changes end;
 return new;
end;
$$;
revoke all on function aempy_private.sync_public_profile() from public,anon,authenticated;
create trigger aempy_profile_transparency after insert or update or delete on public.aempy_profiles for each row execute function aempy_private.sync_public_profile();
-- Backfill without inventing historic edits. All counters start at tracking_since.
update public.aempy_profiles set display_name=display_name;
