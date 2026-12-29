import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite')
const db=new PGlite()
await db.exec(`create role anon; create role authenticated; create schema auth;
create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`)
const migrate=f=>db.exec(readFileSync(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'))
await migrate('20261229033900_aempy_profiles.sql');await migrate('20261229171700_profile_transparency.sql')
const old='11111111-1111-1111-1111-111111111111',adult='22222222-2222-2222-2222-222222222222',teen='33333333-3333-3333-3333-333333333333',child='44444444-4444-4444-4444-444444444444'
const signup=(uid,name,dob)=>db.query('insert into auth.users values ($1,$2::jsonb)',[uid,JSON.stringify({aempy_username:name,aempy_display_name:name,...(dob?{aempy_birth_date:dob}:{})})])
await signup(old,'legacy_user')
await migrate('20261229174900_private_birthdays.sql')
assert.equal((await db.query('select count(*)::int as n from public.aempy_birthdays')).rows[0].n,0)
await signup(adult,'adult_user','1995-01-01')
const now=new Date(),dateYearsAgo=n=>new Date(Date.UTC(now.getUTCFullYear()-n,0,1)).toISOString().slice(0,10)
await signup(teen,'teen_user',dateYearsAgo(15))
await assert.rejects(()=>signup(child,'child_user',dateYearsAgo(7)),e=>e.code==='23514')
await assert.rejects(()=>signup(child,'no_birth'),e=>e.code==='23514')
await assert.rejects(()=>signup(child,'invalid_birth','2025-02-30'))
assert.equal((await db.query('select count(*)::int as n from auth.users')).rows[0].n,3)
assert.equal((await db.query("select count(*)::int as n from auth.users where raw_user_meta_data ? 'aempy_birth_date'")).rows[0].n,0)
const uid=async u=>{await db.exec('reset role;set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u])}
await uid(old)
assert.deepEqual((await db.query('select birth_date from public.aempy_birthdays')).rows,[])
await assert.rejects(()=>db.query("update public.aempy_profiles set display_name='new' where user_id=$1",[old]),e=>e.code==='42501')
await assert.rejects(()=>db.query('insert into public.aempy_birthdays(user_id,birth_date) values($1,$2)',[adult,'1990-01-01']),e=>e.code==='42501')
await assert.rejects(()=>db.query('insert into public.aempy_birthdays(user_id,birth_date) values($1,$2)',[old,dateYearsAgo(5)]),e=>e.code==='23514')
await db.query('insert into public.aempy_birthdays(user_id,birth_date) values($1,$2)',[old,'1990-01-01'])
await db.query("update public.aempy_profiles set display_name='new' where user_id=$1",[old])
assert.equal((await db.query('select birth_date from public.aempy_birthdays')).rows.length,1)
await assert.rejects(()=>db.query("update public.aempy_birthdays set birth_date='1999-01-01' where user_id=$1",[old]),e=>e.code==='42501')
await db.exec('reset role;set role anon')
await assert.rejects(()=>db.query('select * from public.aempy_birthdays'),e=>e.code==='42501')
const cols=await db.query("select column_name from information_schema.columns where table_name='aempy_public_profiles'")
assert.ok(!cols.rows.some(r=>r.column_name.includes('birth')))
console.log('Birthday database tests passed: signup rollback, private date only, neutral age validation, no fabricated legacy dates, one-time claim, no public DOB, RLS and immutable date.')
await db.close()
