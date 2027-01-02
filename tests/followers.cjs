// Test the private follower endpoint using only synthetic accounts and graph records.
const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('fs')
const mock={}
function load(path){const out={};new Function('require','exports',ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(id=>id.endsWith("/security-rate-limit")?require("./security-rate-limit-fixture.cjs"):mock[id]||require(id),out);return out}
const id='a'.repeat(64),other='b'.repeat(64),known=Array.from({length:35},(_,i)=>(i+10).toString(16).padStart(64,'c'))
const rows=[...known.map((from,i)=>({from,to:id,at:100-i})),{from:known[0],to:id,at:99},{from:other,to:known[0],at:100},{from:id,to:id,at:100}]
let signed=true,adult=true,fail=false
mock['../../../../lib/member']={memberContext:async()=>signed?{user:{id:'synthetic'},client:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{birth_date:adult?'1990-02-28':'2011-02-28'}})})})})}}:null}
mock['../../../../lib/age']=load('lib/age.ts')
mock['../../../../lib/profile']=load('lib/profile.ts')
mock['../../../../lib/public-profile']={profileIdFromUser:()=>id,getPublicProfileCards:async ids=>ids.map((id,i)=>({id,name:'Follower '+i,username:'follower_'+i}))}
mock['../../../../lib/profile-social']={readProfileFollows:async()=>{if(fail)throw Error();return {rows}},effectiveProfileFollowing:async()=>[known[0]]}
const route=load('app/profiles/social/followers/route.ts')
const request=q=>route.GET(new Request('https://example.test/profiles/social/followers'+(q||'')))
;(async()=>{
 let response=await request();assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store')
 let d=await response.json();assert.equal(d.people.length,30);assert.equal(d.linkedCount,35);assert.equal(d.nextOffset,30);assert.equal(d.people[0].id,known[0]);assert.equal(d.people[0].followed,true);assert.equal(d.people[1].followed,false);assert(!d.people.some(p=>p.id===id||p.id===other))
 d=await (await request('?offset=30')).json();assert.equal(d.people.length,5);assert.equal(d.nextOffset,null)
 assert.equal((await request('?profile='+other)).status,400);assert.equal((await request('?offset=-1')).status,400)
 adult=false;assert.equal((await request()).status,403);signed=false;assert.equal((await request()).status,401)
 signed=true;adult=true;fail=true;assert.equal((await request()).status,503)
 console.log('Followers tests passed: authenticated account only, age gate, pagination, deduplication, private cache and failure handling.')
})().catch(e=>{console.error(e);process.exit(1)})
