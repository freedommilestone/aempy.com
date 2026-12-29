-- Aempy's account identity. Handles are unique, case-insensitive and immutable
-- through the authenticated API. Profiles are readable only by their owner;
-- comments deliberately publish a snapshot of the chosen public identity.
create table public.aempy_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text not null,
  created_at timestamptz not null default now(),
  constraint aempy_username_format check (
    username = lower(username) and username ~ '^[a-z0-9_]{3,20}$'
    and username not in ('aempy','admin','administrator','support','moderator','staff','system','official','root')
  ),
  constraint aempy_display_name_format check (
    char_length(display_name) between 1 and 40 and display_name = btrim(display_name)
    and display_name !~ '[[:cntrl:]]'
  )
);

alter table public.aempy_profiles enable row level security;
revoke all on public.aempy_profiles from public, anon, authenticated;
grant select on public.aempy_profiles to authenticated;
grant insert (user_id, username, display_name) on public.aempy_profiles to authenticated;
grant update (display_name) on public.aempy_profiles to authenticated;

create policy aempy_profiles_select_own on public.aempy_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy aempy_profiles_insert_own on public.aempy_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy aempy_profiles_update_own on public.aempy_profiles
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- This private trigger function runs only when Auth creates an account. The
-- username and display name are user-chosen public labels, never authorization
-- claims. A collision aborts signup atomically, and a signup through another
-- supported auth flow without both labels is allowed to complete onboarding
-- after login. Existing accounts remain valid and are prompted to claim a name.
create schema if not exists aempy_private;
revoke all on schema aempy_private from public, anon, authenticated;
create function aempy_private.create_profile_for_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  handle text := new.raw_user_meta_data->>'aempy_username';
  display_name text := new.raw_user_meta_data->>'aempy_display_name';
begin
  if handle is not null or display_name is not null then
    insert into public.aempy_profiles(user_id, username, display_name)
    values (new.id, lower(btrim(handle)), btrim(display_name));
  end if;
  return new;
end;
$$;
revoke all on function aempy_private.create_profile_for_new_user() from public, anon, authenticated;
create trigger aempy_create_profile_after_signup
  after insert on auth.users
  for each row execute function aempy_private.create_profile_for_new_user();
