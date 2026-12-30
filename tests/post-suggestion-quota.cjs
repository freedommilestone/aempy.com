// Local Postgres-compatible test; no connection to the production database.
const assert=require('node:assert/strict'),fs=require('fs')
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite')
;(async()=>{
 const db=new PGlite()
 await db.exec(`
 create role anon;create role authenticated;
 create schema auth;grant usage on schema auth to authenticated,anon;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
 create table public.aempy_birthdays(user_id uuid primary key,birth_date date not null);
 `)
 const file=fs.readdirSync('supabase/migrations').find(f=>f.endsWith('_post_suggestion_quota.sql'))
 await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'))
 const uid=n=>'22000000-0000-0000-0000-'+String(n).padStart(12,'0')
 for(let n=1;n<=12;n++)await db.query("insert into public.aempy_birthdays values($1,$2)",[uid(n),n===12?'2013-01-01':'1990-01-01'])
 async function actor(n,anonymous=false){await db.exec("reset role; set request.jwt.claim.sub='"+uid(n)+"'; set request.jwt.claims='"+JSON.stringify({is_anonymous:anonymous})+"'; set role authenticated;")}
 async function reserve(){return (await db.query("select public.aempy_reserve_post_suggestion() as ok")).rows[0].ok}
 await actor(12);assert.equal(await reserve(),false)
 await actor(1,true);assert.equal(await reserve(),false)
 await db.exec('reset role; set role anon;')
 await assert.rejects(db.query('select public.aempy_reserve_post_suggestion()'))
 for(let n=1;n<=10;n++){await actor(n);for(let j=0;j<5;j++)assert.equal(await reserve(),true);assert.equal(await reserve(),false)}
 await actor(11);assert.equal(await reserve(),false)
 await assert.rejects(db.query('select * from aempy_ai_private.post_suggestion_usage'))
 await assert.rejects(db.query('delete from aempy_ai_private.post_suggestion_usage'))
 await db.exec('reset role')
 assert.equal(Number((await db.query('select sum(used) as total from aempy_ai_private.post_suggestion_usage')).rows[0].total),50)
 await db.close()
 console.log('Post suggestion quota: 5/user/day, 50/project/day, denied teen/anonymous, no client data access.')
})().catch(e=>{console.error(e);process.exitCode=1})
