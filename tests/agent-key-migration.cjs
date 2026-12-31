// Run against an isolated PostgreSQL WASM database, not production.
// PGLITE_MODULE points to the standalone PGlite installation used for tests.
const assert=require('node:assert/strict'),fs=require('fs')
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite')
;(async()=>{
 const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);insert into auth.users values('11111111-1111-4111-8111-111111111111');`)
 await db.exec(fs.readFileSync('supabase/migrations/20261231040925_agent_posting_keys.sql','utf8'))
 const {rows:[privileges]}=await db.query(`select relrowsecurity from pg_class where oid='public.aempy_agent_post_keys'::regclass`);assert(privileges.relrowsecurity)
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role)
  await assert.rejects(db.query('select * from public.aempy_agent_post_keys'),/permission denied/i)
  await assert.rejects(db.query("select public.aempy_reserve_agent_request(repeat('a',64))"),/permission denied/i)
  await db.exec('reset role')
 }
 await db.exec('set role service_role')
 await db.exec("insert into public.aempy_agent_post_keys(user_id,key_hash,expires_at) values('11111111-1111-4111-8111-111111111111',repeat('a',64),now()+interval '30 days')")
 for(let i=0;i<60;i++){const {rows}=await db.query("select public.aempy_reserve_agent_request(repeat('a',64)) as ok");assert.equal(rows[0].ok,true)}
 assert.equal((await db.query("select public.aempy_reserve_agent_request(repeat('a',64)) as ok")).rows[0].ok,false)
 await db.exec("update public.aempy_agent_post_keys set window_start=now()-interval '2 hours'")
 assert.equal((await db.query("select public.aempy_reserve_agent_request(repeat('a',64)) as ok")).rows[0].ok,true)
 await db.exec("update public.aempy_agent_post_keys set key_hash=repeat('b',64)")
 assert.equal((await db.query("select public.aempy_reserve_agent_request(repeat('a',64)) as ok")).rows[0].ok,false)
 assert.equal((await db.query("select public.aempy_reserve_agent_request(repeat('b',64)) as ok")).rows[0].ok,true)
 await db.exec("update public.aempy_agent_post_keys set created_at=now()-interval '2 days',expires_at=now()-interval '1 day'")
 assert.equal((await db.query("select public.aempy_reserve_agent_request(repeat('b',64)) as ok")).rows[0].ok,false)
 await db.exec('delete from public.aempy_agent_post_keys');assert.equal((await db.query('select count(*)::int as n from public.aempy_agent_post_keys')).rows[0].n,0)
 await db.close();console.log('PostgreSQL migration tested: RLS, denied browser roles, service-only function, 60-request quota, reset, rotation, expiration and revocation passed.')
})().catch(e=>{console.error(e);process.exitCode=1})
