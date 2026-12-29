import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite')
const db=new PGlite()
const a='11111111-1111-1111-1111-111111111111',b='22222222-2222-2222-2222-222222222222',c='33333333-3333-3333-3333-333333333333'
await db.exec(`create role anon; create role authenticated; create schema auth;
create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`)
const migrate=f=>db.exec(readFileSync(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'))
await migrate('20261229033900_aempy_profiles.sql')
const signup=(id,handle,name)=>db.query('insert into auth.users values ($1,$2::jsonb)',[id,JSON.stringify({aempy_username:handle,aempy_display_name:name})])
await signup(a,'first_handle','First Name')
await migrate('20261229171700_profile_transparency.sql')
const digest=s=>createHash('sha256').update(s).digest('hex')
const id=digest('aempy-public-profile:'+digest('aempy-player:user:'+a))
const own=async uid=>{await db.exec('reset role; set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid])}
const publicRow=async()=> (await db.query('select * from public.aempy_public_profiles where public_id=$1',[id])).rows[0]
let row=await publicRow()
assert.equal(row.channel_key,'Player '+digest('aempy-player:user:'+a).slice(0,7));assert.equal(row.channel_name,row.channel_key)
assert.deepEqual(row.username_changes,[]);assert.deepEqual(row.display_name_changes,[])
assert.ok(!('user_id' in row));assert.ok(!('email' in row))
await own(a)
const avatar='/9j/'+ 'A'.repeat(32)
await db.query('update public.aempy_profiles set username=$1,display_name=$2,channel_name=$3,avatar_jpeg=$4 where user_id=$5',['second_handle','Second Name','Space Games',avatar,a])
row=await publicRow()
assert.equal(row.channel_name,'Space Games');assert.equal(row.has_avatar,true)
for(const k of ['username_changes','display_name_changes','channel_name_changes','avatar_changes']){
 assert.equal(row[k].length,1);assert.ok(Number.isFinite(Date.parse(row[k][0])))
}
await db.query('update public.aempy_profiles set username=username,display_name=display_name where user_id=$1',[a])
assert.equal((await publicRow()).username_changes.length,1)
await db.query('update public.aempy_profiles set avatar_jpeg=null where user_id=$1',[a])
assert.equal((await publicRow()).avatar_changes.length,2);assert.equal((await publicRow()).has_avatar,false)
await assert.rejects(()=>db.query('update public.aempy_public_profiles set username_changes=\'{}\' where public_id=$1',[id]),e=>e.code==='42501')
await assert.rejects(()=>db.query('update public.aempy_profiles set created_at=now() where user_id=$1',[a]),e=>e.code==='42501')
await db.exec('reset role')
await signup(b,'new_fan','Another')
await assert.rejects(()=>signup(c,'first_handle','Impostor'),e=>e.code==='23505')
await own(b)
await assert.rejects(()=>db.query("update public.aempy_profiles set username='first_handle' where user_id=$1",[b]),e=>e.code==='23505')
const denied=await db.query("update public.aempy_profiles set display_name='Impostor' where user_id=$1 returning user_id",[a])
assert.equal(denied.rows.length,0)
assert.equal((await publicRow()).display_name,'Second Name')
await db.exec('reset role; set role anon')
assert.equal((await publicRow()).username,'second_handle')
await assert.rejects(()=>db.query('select * from public.aempy_profiles'),e=>e.code==='42501')
await assert.rejects(()=>db.query('select * from aempy_private.reserved_handles'),e=>e.code==='42501')
await db.exec('reset role')
await db.query('delete from auth.users where id=$1',[a])
assert.equal(await publicRow(),undefined)
await db.close()
console.log('Profile transparency DB passed: safe backfill, stable ID, four exact audit timelines, no-op saves, avatar removal, old handle reservation, signup rollback, RLS, immutable audit and deletion.')
