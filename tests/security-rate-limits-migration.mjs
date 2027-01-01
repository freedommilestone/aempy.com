// Actual SQL against disposable local Postgres-compatible PGlite, not prod.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite')
const db=new PGlite()
await db.exec('create role anon;create role authenticated;create role service_role bypassrls;')
await db.exec(readFileSync(new URL('../supabase/migrations/20270101213100_security_rate_limits.sql',import.meta.url),'utf8'))
const reserve=async(scope,key,limit=2,window=86400,global=3)=>(await db.query('select public.aempy_reserve_security_quota($1,$2,$3,$4,$5) as ok',[scope,key.repeat(64),limit,window,global])).rows[0].ok
for(const role of ['anon','authenticated']){
 await db.exec('reset role;set role '+role)
 await assert.rejects(()=>reserve('studio-login','a'),e=>e.code==='42501')
 for(const sql of ['select * from public.aempy_security_rate_quota','delete from public.aempy_security_rate_quota'])
  await assert.rejects(()=>db.query(sql),e=>e.code==='42501')
}
await db.exec('reset role;set role service_role')
assert.equal(await reserve('studio-login','0'),false,'reserved global key blocked')
assert.equal(await reserve('studio-login','x'),false,'invalid digest blocked')
assert.equal(await reserve('studio-login','a'),true)
assert.equal(await reserve('studio-login','a'),true)
for(let n=0;n<8;n++)assert.equal(await reserve('studio-login','a'),false)
assert.equal(await reserve('studio-login','b'),true,'over-limit identity cannot consume global admission')
assert.equal(await reserve('studio-login','c'),false,'global cap')
assert.equal((await db.query("select count(*)::int as n from public.aempy_security_rate_quota where scope='studio-login'")).rows[0].n,3,'denied new identity does not create row')
assert.equal(await reserve('other-scope','a'),true)
await db.exec("update public.aempy_security_rate_quota set expires_at=now()-interval '1 second' where scope='studio-login'")
assert.equal(await reserve('studio-login','c'),true,'expired counters reset')
assert.equal((await db.query("select count(*)::int as n from public.aempy_security_rate_quota where scope='studio-login'")).rows[0].n,2,'expired identity rows cleaned')
assert.equal(await reserve('burst-scope','e',1,86400,5),true)
const result=await Promise.all(Array.from({length:15},()=>reserve('burst-scope','e',1,86400,5)))
assert.equal(result.filter(Boolean).length,0)
assert.equal(await reserve('burst-scope','f',1,86400,5),true)
assert.equal((await db.query("select request_count from public.aempy_security_rate_quota where scope='burst-scope' and subject=repeat('0',64)")).rows[0].request_count,2)
await db.close()
console.log('Security quota SQL passed: server-only RLS/RPC, subject limits, scope isolation, global quota, denied-row and expired cleanup, bounded bursts.')
