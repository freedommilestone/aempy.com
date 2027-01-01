// Full moderation lifecycle with mocked storage, session and cookies. Never writes production data.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto')
const db=new Map(),cache=new Map(),cookieJar=new Map()
let admin=false,version=0,outage=false
const id='DemoVideo01',article='DemoArt0001',legacy='LegacyPost1',pick='E3Huy2cdih0',editorial='ai-tools-for-indie-game-developers'
const privateOwner='PRIVATE_OWNER_NOT_PUBLIC'
const rows=[
 {id,title:'Community video',channel:'Demo creator',game:'Elden Ring',category:'Gameplay',created:1798412522000,owner:privateOwner,reports:[]},
 {id:article,title:'Community article',channel:'Demo creator',game:'Elden Ring',category:'Articles',created:1798412522000,owner:privateOwner,article:true,description:'An original game walkthrough.',reports:[]},
 {id:legacy,title:'Legacy flagged post',channel:'Demo creator',game:'Elden Ring',category:'Gameplay',created:1798412522000,owner:privateOwner,reports:['legacy-a','legacy-b','legacy-c']}
]
db.set('community/videos.json',{body:JSON.stringify(rows),etag:'v0'})
const blob={
 get:async k=>{if(outage&&k==='moderation/post-reports.json')throw Error('storage unavailable');const b=db.get(k);return b?{stream:b.body,blob:{etag:b.etag}}:null},
 put:async(k,v,opt)=>{assert.equal(opt.access,'private');const old=db.get(k);if(old&&(!opt.allowOverwrite||opt.ifMatch!==old.etag))throw Error('conflict');db.set(k,{body:v,etag:'v'+(++version)})}
}
function load(f){
 f=path.resolve(f);if(cache.has(f))return cache.get(f)
 const output={},code=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 cache.set(f,output)
 new Function('require','exports',code)(name=>{
  if(name.endsWith('/security-rate-limit'))return require('./security-rate-limit-fixture.cjs')
  if(name.endsWith('/age-session'))return {readAudience:()=> 'adult',adultMember:async req=>!!req.headers.get('authorization')}
  if(name==='@/lib/private-storage')return blob
  if(name==='next/headers')return {cookies:async()=>({get:k=>cookieJar.has(k)?{value:cookieJar.get(k)}:undefined,set:(k,v)=>cookieJar.set(k,v)})}
  if(name==='server-only')return {}
  if(name.endsWith('/member'))return {articleAuthor:async()=>null}
  if(name.endsWith('/studio-auth'))return {hasStudioSession:async()=>admin}
  if(name.startsWith('.')){const abs=path.resolve(path.dirname(f),name);return abs.endsWith('.json')?require(abs):load(abs+'.ts')}
  return require(name)
 },output);return output
}
const mod=load('lib/post-moderation.ts'),report=load('app/report/[id]/route.ts'),studio=load('app/studio/post-reports/route.ts'),feed=load('lib/gallery-feed.ts'),sitemap=load('app/sitemap.xml/route.ts'),videos=load('app/videos/route.ts'),paid=load('lib/paid-comments.ts'),editorialRoute=load('app/articles/ai-tools-for-indie-game-developers/route.ts')
const origin='https://www.aempy.com',params=id=>({params:Promise.resolve({id})})
const view=(key=id)=>report.GET(new Request(origin+'/report/'+key),params(key))
const send=(key=id,reason='copyright',details='Original work: fake.example <script>alert(1)</script>',other={})=>report.POST(new Request(origin+'/report/'+key,{method:'POST',headers:{origin:other.origin||origin,'content-type':'application/x-www-form-urlencoded','x-vercel-forwarded-for':'192.0.2.1'},body:new URLSearchParams({reason,details,website:other.honey||''})}),params(key))
const review=(key,action,note='Reviewed source',source=origin)=>studio.POST(new Request(origin+'/studio/post-reports',{method:'POST',headers:{origin:source},body:new URLSearchParams({id:key,action,note,view:'all'})}))
const queue=(view='open')=>studio.GET(new Request(origin+'/studio/post-reports?view='+view))
const publicList=async()=>await(await videos.GET(new Request(origin+'/videos?catalog=1'))).json()
const watch=key=>feed.galleryFeed({audience:'adult',kind:key===article?'article':'watch',id:key})
async function test(){
 process.env.STUDIO_SESSION_SECRET='test-only'
 process.env.VERCEL_ENV='production'
 assert.equal((await view()).status,200)
 assert.equal((await view('missing0001')).status,404)
 let h=await(await view(pick)).text();assert.ok(h.includes('Report post'));assert.ok(h.includes('Copyright concern'));assert.ok(h.includes('Child safety or exploitation'))
 assert.equal((await queue()).status,303)
 assert.equal((await review(id,'hide')).status,403)
 assert.equal((await send(id,'made-up')).status,400)
 assert.equal((await send(id,'other','short')).status,400)
 assert.equal((await send(id,'spam','test',{origin:'https://evil.test'})).status,403)
 assert.equal((await send(id,'spam','test',{honey:'spam'})).status,400)
 let r=await send();assert.equal(r.status,201);h=await r.text();assert.ok(h.includes('Report received'));assert.ok(!h.includes('fake.example'));assert.ok(!h.includes('<script>'))
 assert.equal((await send()).status,200)
 for(let i=0;i<2;i++){cookieJar.delete('aempy_reporter');assert.equal((await send(id,'harassment','Private reason')).status,201)}
 assert.equal((await mod.readModeration()).state.reports.length,3)
 assert.equal((await watch(id)).status,200,'Three reports must NOT hide a post')
 assert.ok((await publicList()).some(p=>p.id===id))
 assert.equal((await watch(legacy)).status,404,'Legacy hide retained for existing flagged posts')
 cookieJar.delete('aempy_reporter');assert.equal((await send(pick,'child','Private safety report')).status,201)
 cookieJar.delete('aempy_reporter');assert.equal((await send(article,'privacy','Private article report')).status,201)
 cookieJar.delete('aempy_reporter');assert.equal((await send(editorial,'spam','Editorial concern')).status,201)
 admin=true
 h=await(await queue()).text()
 assert.ok(h.includes('Priority review'));assert.ok(h.indexOf('Child safety or exploitation')<h.indexOf('Copyright infringement'))
 assert.ok(h.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));assert.ok(!h.includes('<script>alert(1)</script>'))
 assert.ok(!h.includes(privateOwner));assert.ok(!h.includes('legacy-a'));assert.ok(!h.includes('192.0.2.1'));assert.ok(!h.includes(cookieJar.get('aempy_reporter')))
 assert.equal((await review(id,'hide','note','https://evil.test')).status,403)
 assert.equal((await review(id,'reviewing')).status,303)
 assert.equal((await mod.readModeration()).state.reports.filter(r=>r.postId===id&&r.status==='reviewing').length,3)
 assert.equal((await review(id,'hide')).status,303)
 assert.equal((await watch(id)).status,404)
 assert.ok(!(await publicList()).some(p=>p.id===id),'Even admin public API must respect hidden state')
 assert.equal(await paid.subject(id),null)
 assert.ok(!(await(await sitemap.GET()).text()).includes('/watch/'+id))
 assert.equal((await review(pick,'hide')).status,303)
 assert.equal((await watch(pick)).status,404)
 h=await(await feed.galleryFeed({audience:'adult',kind:'home'})).text();assert.ok(!h.includes(pick),'hidden curated seed must not leak into home HTML')
 assert.ok(!(await publicList()).some(p=>p.id===pick))
 assert.equal(await paid.subject(pick),null)
 assert.ok(await paid.subject(pick,undefined,true),'Already-paid webhook can settle without republishing hidden content')
 assert.equal((await review(article,'hide')).status,303)
 assert.equal((await watch(article)).status,404)
 assert.equal((await review(editorial,'hide')).status,303)
 assert.equal((await editorialRoute.GET()).status,404)
 assert.ok(!(await(await sitemap.GET()).text()).includes('/articles/'+editorial))
 assert.equal((await review(id,'restore')).status,303)
 assert.equal((await watch(id)).status,200)
 assert.ok((await publicList()).some(p=>p.id===id))
 assert.equal((await review(legacy,'restore')).status,303)
 assert.equal((await watch(legacy)).status,200)
 assert.equal((await review(pick,'dismiss')).status,303)
 assert.equal((await watch(pick)).status,404,'Dismiss reports must not restore a hidden post')
 assert.ok((await(await queue('hidden')).text()).includes('Restore post'))
 assert.equal((await review(pick,'restore')).status,303)
 assert.equal((await watch(pick)).status,200)
 // Reporter/browser/IP limits, with separate allowance for urgent safety reasons.
 cookieJar.set('aempy_reporter',randomUUID())
 for(const reason of ['copyright','harassment','privacy','scam','spam'])assert.equal((await send(id,reason,'Rate limit test')).status,201)
 assert.equal((await send(id,'other','Another report type')).status,429)
 assert.equal((await send(id,'threats','Urgent safety report')).status,201)
 outage=true
 assert.equal((await watch(pick)).status,503)
 assert.equal((await videos.GET(new Request(origin+'/videos?catalog=1'))).status,503)
 assert.equal((await sitemap.GET()).status,503)
 console.log('Post moderation tests passed: private guest reports, reasons, duplicate/rate limits, urgent priority, safe admin review, legacy restore, hidden video/article/pick, API, sitemap, payment settlement and fail-closed visibility.')
}
test().catch(e=>{console.error(e);process.exit(1)})
