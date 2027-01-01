const ts=require('typescript'),fs=require('node:fs'),assert=require('node:assert/strict')
const code=ts.transpileModule(fs.readFileSync('lib/security-rate-limit.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
const env={STUDIO_SESSION_SECRET:'synthetic-fixture-secret',VERCEL_ENV:'production'}
let last,mode='ok',calls=0
const counters=new Map(),global=new Map()
const out={}
new Function('require','exports','process',code)(id=>{
 if(id==='server-only')return {}
 if(id==='./supabase-private-storage')return {storageClient:()=>({rpc:async(name,args)=>{
  assert.equal(name,'aempy_reserve_security_quota');calls++;last=args
  if(mode==='down')throw Error('synthetic database unavailable')
  if(mode==='error')return {error:{message:'synthetic error'}}
  const key=args.p_scope+':'+args.p_subject,count=counters.get(key)||0,total=global.get(args.p_scope)||0
  if(count>=args.p_limit||total>=args.p_global_limit)return {data:false}
  counters.set(key,count+1);global.set(args.p_scope,total+1);return {data:true}
 }})}
 return require(id)
},out,{env})
const headers=(ip,extra={})=>new Headers({'x-vercel-forwarded-for':ip,...extra})
const req=(ip,fields={})=>new Request('https://www.aempy.com/videos',{headers:headers(ip,fields)})
;(async()=>{
 assert.equal(out.trustedRequestNetwork(headers('203.0.113.9')),'ipv4:203.0.113.9')
 assert.equal(out.trustedRequestNetwork(headers('2001:db8:1:2::1234')),'ipv6:2001:db8:1:2::/64')
 assert.equal(out.trustedRequestNetwork(headers('2001:0db8:1:2:abcd:0000:0000:0001')),'ipv6:2001:db8:1:2::/64')
 assert.equal(out.trustedRequestNetwork(headers('::ffff:203.0.113.9')),'ipv4:203.0.113.9')
 assert.equal(out.trustedRequestNetwork(headers('fake',{'x-forwarded-for':'203.0.113.10'})),'unknown-network')
 assert.equal(out.trustedRequestNetwork(new Headers({'x-forwarded-for':'203.0.113.10'})),'unknown-network')
 assert.equal(await out.reserveSecurityRateLimit('test-scope','203.0.113.9',2,60,3),true)
 assert.match(last.p_subject,/^[a-f0-9]{64}$/);assert(!JSON.stringify(last).includes('203.0.113.9'))
 let digest=last.p_subject
 assert.equal(await out.reserveSecurityRateLimit('test-scope','203.0.113.9',2,60,3),true);assert.equal(last.p_subject,digest)
 assert.equal(await out.reserveSecurityRateLimit('test-scope','203.0.113.9',2,60,3),false)
 assert.equal(await out.reserveSecurityRateLimit('test-scope','203.0.113.10',2,60,3),true);assert.notEqual(last.p_subject,digest)
 assert.equal(await out.reserveSecurityRateLimit('test-scope','203.0.113.11',2,60,3),false)
 assert.equal(await out.reserveSecurityRateLimit('other-scope','203.0.113.9',2,60,3),true);assert.notEqual(last.p_subject,digest)
 await assert.rejects(()=>out.reserveSecurityRateLimit('bad scope','x',1,60,2))
 await assert.rejects(()=>out.reserveSecurityRateLimit('good-scope','x',2,60,1))
 for(let i=0;i<60;i++)assert.equal(await out.apiRateGuard(req('203.0.113.9',{'cookie':'arbitrary-'+i,'authorization':'Bearer forged-'+i}),'post-api'),null)
 const limited=await out.apiRateGuard(req('203.0.113.9',{'x-forwarded-for':'203.0.113.20'}),'post-api')
 assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'60');assert.equal(limited.headers.get('cache-control'),'private, no-store')
 assert.equal(await out.apiRateGuard(req('203.0.113.10'),'post-api'),null)
 // Verified account quotas are cross-IP; do not accept caller-submitted IDs.
 for(let i=0;i<40;i++)assert.equal(await out.apiRateGuard(req('2001:db8:'+i.toString(16)+':1::42'),'post-member','verified-fixture'),null)
 assert.equal((await out.apiRateGuard(req('203.0.113.30'),'post-member','verified-fixture')).status,429)
 mode='down';assert.equal((await out.apiRateGuard(req('203.0.113.31'),'feed-api')).status,503)
 mode='error';assert.equal((await out.apiRateGuard(req('203.0.113.31'),'feed-api')).status,503)
 mode='ok';delete env.STUDIO_SESSION_SECRET
 assert.equal((await out.apiRateGuard(req('203.0.113.31'),'feed-api')).status,503)
 env.STUDIO_SESSION_SECRET='synthetic-fixture-secret';delete env.VERCEL_ENV
 const before=calls
 assert.equal(await out.reserveSecurityRateLimit('local-fixture','subject',2,60,3),true);assert.equal(calls,before)
 assert.equal(await out.reserveSecurityRateLimit('local-admin','subject',2,60,3,true),true);assert.equal(calls,before+1)
 const json=(body,declared)=>new Request('https://www.aempy.com/videos',{method:'POST',body,headers:declared?{'content-length':String(declared)}:{}})
 assert.deepEqual(await out.readBoundedJson(json('{"x":1}'),20),{x:1})
 assert.equal(await out.readBoundedJson(json('{'),20),null)
 assert.equal((await out.readBoundedJson(json('"'+('€'.repeat(12))+'"'),20)).status,413)
 assert.equal((await out.readBoundedJson(json('{"x":1}',100),20)).status,413)
 // Route integration: bad origin never reaches limiter, rejected quota prevents
 // authentication, identifiers or private storage reads; limited upload is
 // rejected regardless of asserted Content-Length.
 const videoCode=ts.transpileModule(fs.readFileSync('app/videos/route.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 let guardCalls=0,authCalls=0,privateCalls=0
 const route={}
 new Function('require','exports',videoCode)(id=>{
  if(id.endsWith('/security-rate-limit'))return {...out,apiRateGuard:async()=>{guardCalls++;return Response.json({error:'blocked'},{status:429})}}
  if(id.endsWith('/studio-auth'))return {hasStudioSession:async()=>{authCalls++;return false}}
  if(id==='@/lib/private-storage')return {get:async()=>{privateCalls++;throw Error('must not read')}}
  if(id==='node:crypto')return require(id)
  if(id.endsWith('.json'))return []
  return {}
 },route)
 assert.equal((await route.POST(new Request('https://www.aempy.com/videos',{method:'POST',headers:{origin:'https://evil.example','content-type':'application/json'},body:'{}'}))).status,403)
 assert.equal(guardCalls,0)
 assert.equal((await route.POST(new Request('https://www.aempy.com/videos',{method:'POST',headers:{origin:'https://www.aempy.com','content-type':'application/json'},body:'{}'}))).status,429)
 assert.equal((await route.POST(new Request('https://www.aempy.com/api/v1/posts',{method:'POST',headers:{'content-type':'application/json'},body:'{}'}))).status,429)
 assert.equal((await route.GET(new Request('https://www.aempy.com/videos'))).status,429)
 assert.equal(authCalls,0);assert.equal(privateCalls,0);assert.equal(guardCalls,3)
 console.log('Security API limits passed: trusted IP/IPv6 normalization, HMAC identities, cookie/token rotation resistance, scoped/global caps, account quota, fail closed, byte bounds and route admission before auth/storage.')
})().catch(error=>{console.error(error);process.exitCode=1})
