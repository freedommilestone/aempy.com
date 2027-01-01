-- Private, optional self-reported gender. Existing accounts and people
-- who prefer not to say have no row. No public profile or JWT claim uses this.
create table public.aempy_account_gender (
 user_id uuid primary key references auth.users(id) on delete cascade,
 gender text not null check (gender in ('female','male','non_binary','another'))
);
alter table public.aempy_account_gender enable row level security;
revoke all on public.aempy_account_gender from public,anon,authenticated;
grant select,delete on public.aempy_account_gender to authenticated;
grant insert(user_id,gender),update(user_id,gender) on public.aempy_account_gender to authenticated;
create policy account_gender_read_own on public.aempy_account_gender for select to authenticated
 using ((select auth.uid())=user_id);
create policy account_gender_insert_own on public.aempy_account_gender for insert to authenticated
 with check ((select auth.uid())=user_id and exists(select 1 from public.aempy_birthdays b where b.user_id=aempy_account_gender.user_id));
create policy account_gender_update_own on public.aempy_account_gender for update to authenticated
 using ((select auth.uid())=user_id)
 with check ((select auth.uid())=user_id and exists(select 1 from public.aempy_birthdays b where b.user_id=aempy_account_gender.user_id));
create policy account_gender_delete_own on public.aempy_account_gender for delete to authenticated
 using ((select auth.uid())=user_id);

-- The signup transport is temporary Auth metadata, copied only once at
-- account creation. Scrub it from stored metadata even if omitted/invalid.
-- Invalid optional answers do not prevent signup.
create function aempy_private.record_gender_at_signup()
returns trigger language plpgsql security definer set search_path='' as $$
declare raw text := new.raw_user_meta_data->>'aempy_gender';
begin
 if raw in ('female','male','non_binary','another') then
  insert into public.aempy_account_gender(user_id,gender) values(new.id,raw);
 end if;
 if new.raw_user_meta_data ? 'aempy_gender' then
  update auth.users set raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)-'aempy_gender' where id=new.id;
 end if;
 return new;
end;
$$;
revoke all on function aempy_private.record_gender_at_signup() from public,anon,authenticated;
create trigger aempy_gender_after_signup after insert on auth.users
 for each row execute function aempy_private.record_gender_at_signup();
