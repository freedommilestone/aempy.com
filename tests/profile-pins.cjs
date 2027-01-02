const ts=require('typescript'),fs=require('fs'),assert=require('node:assert/strict')
const id='a'.repeat(64),other='b'.repeat(64),first={postId:'MockVideo01',created:101},second={postId:'MockVideo02',created:102},foreign={postId:'MockVideo03',created:103}
const records=new Map()
const pinModel={},api={}
function load(file,modules,out){new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>modules[name]||require(name),out)}
const storage={get:async key=>records.has(key)?{stream:JSON.stringify(records.get(key).value),blob:{etag:records.get(key).etag}}:null,put:async(key,body,opts)=>{assert.equal(opts.access,'private');const prev=records.get(key);if(prev&&opts.ifMatch!==prev.etag)throw Error('conflict');if(!prev&&opts.ifMatch)throw Error('conflict');records.set(key,{value:JSON.parse(body),etag:String(Number(prev?.etag||0)+1)})}}
const profile={validPublicId:v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)}
load('lib/profile-pins.ts',{'@/lib/private-storage':storage,'./profile':profile},pinModel)
let age='adult'
const posts=[{id:first.postId,created:first.created,profileId:id},{id:second.postId,created:second.created,profileId:id},{id:foreign.postId,created:foreign.created,profileId:other}]
load('app/profile/[id]/pin/route.ts',{
 '../../../../lib/member':{memberContext:async r=>r.headers.get('authorization')?{user:{id:r.headers.get('authorization')},client:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{birth_date:age}})})})})}}:null},
 '../../../../lib/public-profile':{profileIdFromUser:u=>u,getPublicProfile:async()=>({})},
 '../../../../lib/profile':profile,
 '../../../../lib/age':{audienceFromBirthdate:v=>v,contentAllowed:(p,a)=>a==='adult'},
 '../../../../lib/security-rate-limit':{apiRateGuard:async()=>null,readBoundedJson:async r=>r.json()},
 '../../../../lib/gallery-posts':{readPublicCatalog:async()=>({available:true,posts})},
 '../../../../lib/profile-pins':pinModel
},api)
async function send(action,target=first,auth=id,origin='https://www.aempy.com'){return api.POST(new Request('https://www.aempy.com/profile/'+id+'/pin',{method:'POST',headers:{origin,'content-type':'application/json',...(auth?{authorization:auth}:{})},body:JSON.stringify({action,...target})}),{params:Promise.resolve({id})})}
;(async()=>{
 assert.equal((await send('pin',first,null)).status,401)
 assert.equal((await send('pin',first,other)).status,403)
 assert.equal((await send('pin',first,id,'https://bad.example')).status,403)
 assert.equal((await send('pin',foreign)).status,404)
 age='teen';assert.equal((await send('pin',first)).status,404);age='adult'
 assert.equal((await send('pin',{...first,created:999})).status,404)
 assert.equal(records.size,0)
 assert.equal((await send('pin',first)).status,200);assert.deepEqual((await pinModel.readProfilePin(id)).pin,first)
 assert.equal((await send('pin',second)).status,200);assert.deepEqual((await pinModel.readProfilePin(id)).pin,second)
 assert.equal((await send('unpin',first)).status,409);assert.deepEqual((await pinModel.readProfilePin(id)).pin,second)
 assert.equal((await send('unpin',second)).status,200);assert.equal((await pinModel.readProfilePin(id)).pin,null)
 console.log('Profile pins: verified owner, exact post version, age, replacement, stale unpin and clearing passed.')
})().catch(e=>{console.error(e);process.exitCode=1})
