-- Birthdays are private account data, not part of public profile projections.
-- Existing accounts have no fabricated birthdays and must complete onboarding.
create table public.aempy_birthdays (
 user_id uuid primary key references auth.users(id) on delete cascade,
 birth_date date not null,
 recorded_at timestamptz not null default now(),
 constraint aempy_birthdate_min_age check (birth_date <= (current_date - interval '13 years')::date and birth_date >= (current_date - interval '125 years')::date)
);
alter table public.aempy_birthdays enable row level security;
revoke all on public.aempy_birthdays from public,anon,authenticated;
grant select on public.aempy_birthdays to authenticated;
grant insert(user_id,birth_date) on public.aempy_birthdays to authenticated;
create policy aempy_birthdays_read_own on public.aempy_birthdays for select to authenticated using ((select auth.uid())=user_id);
create policy aempy_birthdays_claim_own on public.aempy_birthdays for insert to authenticated with check ((select auth.uid())=user_id);
-- Signup must carry a valid DOB before an account and public profile can be committed.
-- No direct client update/delete grant, so a birthday cannot be changed to unlock content.
create function aempy_private.record_birthdate_at_signup()
returns trigger language plpgsql security definer set search_path='' as $$
declare raw text := new.raw_user_meta_data->>'aempy_birth_date'; dob date;
begin
 if raw is null or raw !~ '^\d{4}-\d{2}-\d{2}$' then
  raise check_violation using message='Birth date required.';
 end if;
 dob:=raw::date;
 insert into public.aempy_birthdays(user_id,birth_date) values(new.id,dob);
 -- Remove the duplicate from Auth metadata; only the private age table is authoritative.
 update auth.users set raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)-'aempy_birth_date' where id=new.id;
 return new;
end;
$$;
revoke all on function aempy_private.record_birthdate_at_signup() from public,anon,authenticated;
create trigger aempy_birthdate_after_signup after insert on auth.users for each row execute function aempy_private.record_birthdate_at_signup();
-- Existing users must claim a birthday before editing/claiming a public profile.
alter policy aempy_profiles_insert_own on public.aempy_profiles
 with check ((select auth.uid())=user_id and exists(select 1 from public.aempy_birthdays b where b.user_id=aempy_profiles.user_id));
alter policy aempy_profiles_update_own on public.aempy_profiles
 with check ((select auth.uid())=user_id and exists(select 1 from public.aempy_birthdays b where b.user_id=aempy_profiles.user_id));
