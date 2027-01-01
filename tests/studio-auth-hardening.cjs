// Tests use a deterministic local clock, synthetic credentials and an
// in-memory compare-and-swap storage fixture. No production calls or secrets.
const assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript'),crypto=require('node:crypto')
let now=Date.parse('2027-01-01T15:30:00Z'),jar=new Map(),doc=null,reads=0,writes=0,outage=false,rateOutage=false,forceConflict=false
const realNow=Date.now;Date.now=()=>now
process.env.STUDIO_SESSION_SECRET='TEST-signing-key-not-a-real-secret'
process.env.STUDIO_ACCESS_CODE='fixture-code-only'
delete process.env.STUDIO_TOTP_SECRET
delete process.env.STUDIO_MFA_REQUIRED
const seed='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' // RFC 6238 test vector, never production
const secret=Buffer.from('12345678901234567890')
function codeAt(offset=0){const counter=Math.floor(now/30000)+offset,b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(counter));const m=crypto.createHmac('sha1',secret).update(b).digest();return String((m.readUInt32BE(m[19]&15)&0x7fffffff)%1e6).padStart(6,'0')}
const quotas=new Map()
function reserve(scope,subject,max,window,global,force){
 assert.equal(force,true,'admin rate limiting never bypasses')
 if(rateOutage)throw Error('quota unavailable')
 const key=scope+':'+Math.floor(now/1000/window),s=key+':'+subject,total=quotas.get(key)||0,count=quotas.get(s)||0
 if(count>=max||total>=global)return false
 quotas.set(s,count+1);quotas.set(key,total+1);return true
}
let cookieOpts
const cookies=async()=>({get:k=>jar.has(k)?{value:jar.get(k)}:undefined,set:(k,v,o)=>{jar.set(k,v);cookieOpts=o},delete:k=>jar.delete(k)})
const network=new Headers({'x-vercel-forwarded-for':'203.0.113.1'})
function load(file,mocks){
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 const out={};new Function('require','exports',js)(x=>Object.hasOwn(mocks,x)?mocks[x]:require(x),out);return out
}
const store={
 get:async(path,opts)=>{assert.equal(path,'security/studio-sessions-v2.json');assert.equal(opts.useCache,false);reads++;if(outage)throw Error('outage');return doc&&{stream:new Response(doc.body).body,blob:{etag:doc.etag}}},
 put:async(path,body,opts)=>{assert.equal(path,'security/studio-sessions-v2.json');assert.equal(opts.access,'private');if(outage)throw Error('outage');if(forceConflict){forceConflict=false;throw Error('conflict')};if(doc&&opts.ifMatch!==doc.etag||!doc&&opts.ifMatch)throw Error('conflict');doc={body,etag:'rev-'+(++writes)};return {etag:doc.etag}}
}
const limiter=load('lib/security-rate-limit.ts',{'server-only':{},'./supabase-private-storage':{}})
const domains=load('lib/storage-domains.ts',{})
assert.equal(domains.documentTable('security/studio-sessions-v2.json'),'aempy_storage_documents')
const auth=load('lib/studio-auth.ts',{'server-only':{},'next/headers':{cookies},'@/lib/private-storage':store,'./security-rate-limit':{reserveSecurityRateLimit:reserve,trustedRequestNetwork:limiter.trustedRequestNetwork}})
const action=load('app/login/actions.ts',{'next/headers':{cookies,headers:async()=>network},'next/navigation':{redirect:x=>{throw Error('redirect '+x)}},'../../lib/studio-auth':auth})
const logoutRoute=load('app/admin/logout/route.ts',{'next/headers':{cookies},'../../../lib/studio-auth':auth,'../../../lib/admin-pages':{privateHeaders:{'Cache-Control':'private, no-store'},redirectAdmin:()=>new Response(null,{status:303,headers:{Location:'/login?next=admin'}})}})
function header(ip,spoof){return new Headers({...ip&&{'x-vercel-forwarded-for':ip},...spoof&&{'x-forwarded-for':spoof}})}
const signin=(code='fixture-code-only',otp=null,ip='203.0.113.2')=>auth.authenticateStudio(code,otp,header(ip))
const validCookie=token=>jar.set(auth.SESSION_COOKIE,token)
const advance=ms=>{now+=ms}
function resetLimit(){quotas.clear()}
async function test(){
 assert.equal(auth.loginConfigured(),true)
 assert.equal(auth.studioMfaEnabled(),false)
 assert.equal(await auth.hasStudioSession(),false)
 assert.equal(reads,0,'guest must never fetch session store')
 validCookie('not-a-session');assert.equal(await auth.hasStudioSession(),false);assert.equal(reads,0)
 assert.equal(limiter.trustedRequestNetwork(header('2001:db8:abcd:1234:ffff::1')),limiter.trustedRequestNetwork(header('2001:db8:abcd:1234:ffff::2')))
 assert.equal(limiter.trustedRequestNetwork(header('::ffff:203.0.113.8')),limiter.trustedRequestNetwork(header('203.0.113.8')))
 for(let i=0;i<7;i++){
  jar.clear()
  const result=await signin('wrong',null,'203.0.113.3')
  assert.deepEqual(result,{ok:false,reason:'invalid'})
 }
 jar.clear()
 assert.deepEqual(await signin('fixture-code-only',null,'203.0.113.3'),{ok:false,reason:'limited'},'clearing cookie must not reset attempts')
 for(let i=0;i<7;i++)assert.equal((await auth.authenticateStudio('wrong',null,header(null,'203.0.113.'+i))).reason,'invalid')
 assert.equal((await auth.authenticateStudio('fixture-code-only',null,header(null,'203.0.113.99'))).reason,'limited','spoofed forwarded addresses must not reset unknown network')
 advance(900000)
 let result=await signin('fixture-code-only',null,'203.0.113.3');assert.ok(result.ok)
 const legacyToken=result.token;validCookie(legacyToken);assert.equal(await auth.hasStudioSession(),true)
 assert.equal(auth.SESSION_SECONDS,7200)
 const raw=doc.body
 assert.ok(!raw.includes(legacyToken)&&!raw.includes('fixture-code-only')&&!raw.includes('203.0.113.3'))
 const saved=reads;validCookie(legacyToken.slice(0,-1)+(legacyToken.endsWith('a')?'b':'a'))
 assert.equal(await auth.hasStudioSession(),false);assert.equal(reads,saved)
 validCookie('9999999999.'+'f'.repeat(32)+'.'+'f'.repeat(64));assert.equal(await auth.hasStudioSession(),false)
 const savedDoc=doc;doc=null;validCookie(legacyToken);assert.equal(await auth.hasStudioSession(),false,'correctly signed but unregistered token is rejected');doc=savedDoc
 const corrupt=doc;doc={...doc,body:'{}'};assert.equal((await signin()).reason,'unavailable','malformed state cannot reset replay/session data');doc=corrupt
 validCookie(legacyToken);outage=true;assert.equal(await auth.hasStudioSession(),false);assert.equal((await signin()).reason,'unavailable');outage=false
 rateOutage=true;assert.equal((await signin()).reason,'unavailable');rateOutage=false
 await auth.revokeStudioSession();validCookie(legacyToken);assert.equal(await auth.hasStudioSession(),false)
 resetLimit()
 process.env.NODE_ENV='production';
 const f=new FormData();f.set('code','fixture-code-only');f.set('next','admin')
 await assert.rejects(()=>action.login({error:''},f),/redirect \/admin/)
 assert.equal(cookieOpts.secure,true);assert.equal(cookieOpts.httpOnly,true);assert.equal(cookieOpts.sameSite,'lax');assert.equal(cookieOpts.maxAge,7200);assert.equal(cookieOpts.path,'/')
 assert.equal(await auth.hasStudioSession(),true)
 const adminToken=jar.get(auth.SESSION_COOKIE)
 assert.equal((await logoutRoute.POST(new Request('https://www.aempy.com/admin/logout',{method:'POST',headers:{Origin:'https://evil.invalid'}}))).status,403)
 assert.equal(await auth.hasStudioSession(),true)
 assert.equal((await logoutRoute.POST(new Request('https://www.aempy.com/admin/logout',{method:'POST',headers:{Origin:'https://www.aempy.com'}}))).status,303)
 assert.equal(jar.has(auth.SESSION_COOKIE),false);validCookie(adminToken);assert.equal(await auth.hasStudioSession(),false,'stolen pre-logout cookie cannot be replayed')
 await assert.rejects(()=>action.login({error:''},f),/redirect \/admin/)
 assert.equal(await auth.hasStudioSession(),true)
 // Stage MFA activation. Incomplete/malformed configuration must fail closed.
 process.env.STUDIO_MFA_REQUIRED='yes';assert.equal(auth.loginConfigured(),false);assert.equal((await signin()).reason,'unavailable');assert.equal(await auth.hasStudioSession(),false)
 process.env.STUDIO_TOTP_SECRET='malformed';assert.equal(auth.loginConfigured(),false)
 process.env.STUDIO_TOTP_SECRET=seed;assert.equal(auth.loginConfigured(),true);assert.equal(auth.studioMfaEnabled(),true);assert.equal(await auth.hasStudioSession(),false)
 resetLimit();assert.equal((await signin()).reason,'invalid')
 assert.equal((await signin('fixture-code-only',codeAt(-2))).reason,'invalid')
 assert.equal((await signin('wrong',codeAt())).reason,'invalid')
 forceConflict=true
 result=await signin('fixture-code-only',codeAt())
 assert.ok(result.ok,'valid authenticator code survives bounded CAS conflict')
 validCookie(result.token);assert.equal(await auth.hasStudioSession(),true)
 assert.equal((await signin('fixture-code-only',codeAt(),'203.0.113.9')).reason,'invalid','authenticator code must be single-use across browsers')
 advance(30000);resetLimit()
 const both=await Promise.all([signin('fixture-code-only',codeAt(),'203.0.113.8'),signin('fixture-code-only',codeAt(),'203.0.113.9')])
 assert.equal(both.filter(r=>r.ok).length,1,'concurrent identical factor code must issue at most one session')
 validCookie(both.find(r=>r.ok).token);assert.equal(await auth.hasStudioSession(),true)
 process.env.STUDIO_ACCESS_CODE='rotated-test-code';assert.equal(await auth.hasStudioSession(),false,'credential rotation invalidates previous sessions')
 process.env.STUDIO_ACCESS_CODE='fixture-code-only'
 // Expiry and bounded ancient/expired session cleanup.
 advance(7201000);assert.equal(await auth.hasStudioSession(),false)
 resetLimit();delete process.env.STUDIO_MFA_REQUIRED;delete process.env.STUDIO_TOTP_SECRET
 for(let i=0;i<35;i++)assert.ok((await signin('fixture-code-only',null,'203.0.113.'+(20+i))).ok)
 assert.equal(JSON.parse(doc.body).sessions.length,32)
 advance(7201000);resetLimit();assert.ok((await signin()).ok);assert.equal(JSON.parse(doc.body).sessions.length,1)
 // Global counter independent of cookies or network rotation.
 resetLimit()
 for(let i=0;i<60;i++)assert.equal((await signin('wrong',null,'198.51.100.'+(i+1))).reason,'invalid')
 assert.equal((await signin('fixture-code-only',null,'198.51.100.250')).reason,'limited')
 console.log('Studio security: durable IP/global limits, cookie bypass denial, private registered sessions, tamper/expiry/revocation/rotation, MFA fail-closed single-use and CAS replay protection, storage-outage denial, bounded cleanup passed.')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{Date.now=realNow})
