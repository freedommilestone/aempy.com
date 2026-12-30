// Exercise real public page rendering, exact-version approval, and fail-closed
// privacy using private fixture storage only. No production reads/writes.
const ts=require('typescript'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const storage=new Map(),cache=new Map()
let admin=false,outage=false
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file)
 const out={};cache.set(file,out)
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 const dependency=id=>{
  if(id==='server-only')return {}
  if(id==='@/lib/private-storage')return {
   get:async key=>{if(outage&&key.startsWith('comments/'))throw Error('private store unavailable');return storage.has(key)?{stream:storage.get(key),blob:{etag:'etag'}}:null},
   put:async(key,value)=>storage.set(key,value),
   list:async()=>({blobs:[...storage.keys()].filter(k=>k.startsWith('comments/')).map(pathname=>({pathname})),hasMore:false})
  }
  if(id==='next/headers')return {cookies:async()=>new Map()}
  if(id.endsWith('/studio-auth')||id==='./studio-auth')return {hasStudioSession:async()=>admin}
  if(id.startsWith('.')){const abs=path.resolve(path.dirname(file),id);if(abs.endsWith('.json'))return require(abs);return load(abs+'.ts')}
  return require(id)
 }
 new Function('require','exports',code)(dependency,out);return out
}
const policy=load('lib/comment-search-policy.ts'),mod=load('lib/post-moderation.ts'),feed=load('lib/gallery-feed.ts'),pub=load('lib/public-comments.ts'),studio=load('app/studio/comment-search/route.ts'),paid=load('lib/paid-comments.ts'),editorial=load('app/articles/ai-tools-for-indie-game-developers/route.ts')
const now=Date.now()
const post={id:'DemoArt0001',title:'An original indie guide',channel:'Creator',article:true,game:'Stardew Valley',category:'Articles',description:'Walkthrough of planting seeds.',created:now-1,owner:'PRIVATE_OWNER',reports:[]}
const short={...post,id:'DemoShort01',title:'A short original clip',article:false,short:true,category:'Highlights',created:now-2}
storage.set('community/videos.json',JSON.stringify([post,short]))
const approvedPostState={reports:[],decisions:{[post.id]:{ageReview:{audience:'teen',version:mod.ageVersion(post)},history:[]},[short.id]:{ageReview:{audience:'teen',version:mod.ageVersion(short)},history:[]}}}
storage.set('moderation/post-reports.json',JSON.stringify(approvedPostState))
const good={receipt:'PRIVATE_PAYMENT_RECEIPT',name:'Creator & friend',username:'real_player',profileId:'a'.repeat(64),message:'Use early planting for the spring festival and keep seasonal seeds for next year.',created:now,live:true,searchConsent:true,amount:100,confirmedAt:now,sponsorUrl:'https://games.example.org/guide?one=1&two=2',sponsorId:'e'.repeat(32)}
const approve=entry=>({...entry,searchReview:{status:'approved',at:now,version:policy.searchVersion(entry)}})
let entries=[
 approve(good),
 {...good,receipt:'pending',sponsorId:'b'.repeat(32),message:'This pending private discussion text should not be indexed.'},
 approve({...good,receipt:'test',live:false,message:'TEST payment comment must not appear to public search.'}),
 approve({...good,receipt:'unconsented',searchConsent:false,message:'Unconsented text should remain out of public search.'}),
 {...approve({...good,receipt:'edited',message:'An approved comment has subsequently changed its original message.'}),message:'The changed private comment should never be served to crawler.'},
 approve({...good,receipt:'media',media:'attachments/private.jpg',message:'Media attachment and its original caption must not become public.'}),
 approve({...good,receipt:'duplicate',created:now-1}),
 approve({...good,receipt:'bad-link',message:'This URL is not suitable to put in public text www.spamsite.com'}),
 approve({...good,receipt:'markup',message:'This unsafe comment contains injection markup <script>hide()</script>'}),
 approve({...good,receipt:'unsafe-url',message:'A helpful note about the game sound design and audio cues.',sponsorUrl:'javascript:alert(1)',created:now-3}),
 {...good,receipt:'legacy',live:undefined,searchConsent:undefined,message:'An old legacy public comment should not join public search.'}
]
const key=post.id+'-'+post.created
const set=(k,rows)=>storage.set('comments/'+k+'.json',JSON.stringify({price:100,entries:rows}))
set(key,entries);set(short.id+'-'+short.created,entries);set('FYH9n37B7Yw',entries);set('E3Huy2cdih0',entries);set(mod.editorialId,entries)
const request=(body,origin='https://localhost')=>new Request('https://localhost/studio/comment-search',{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(body)})
const target={id:post.id,ref:paid.commentReference('pending'),version:policy.searchVersion(entries[1]),action:'approve',reviewed:'yes'}
async function run(){
 assert.ok(policy.isApprovedSearchComment(entries[0]))
 assert.equal(policy.isApprovedSearchComment(entries[1]),false)
 for(const row of entries.slice(2,6))assert.equal(policy.isApprovedSearchComment(row),false,row.receipt)
 const publicRows=await pub.approvedSearchComments({...post,ageSuitable:true})
 assert.equal(publicRows.length,1)
 assert.ok(publicRows.every(row=>!('receipt' in row)&&!('confirmedAt' in row)&&!('amount' in row)&&!('searchReview' in row)))
 let res=await feed.galleryFeed({kind:'article',id:post.id,audience:'guest'}),html=await res.text()
 assert.equal(res.status,200);assert.ok(!html.includes(good.message)&&!html.includes('Community insights'))
 res=await feed.galleryFeed({kind:'article',id:post.id,audience:'teen'});assert.ok(!(await res.text()).includes(good.message))
 res=await feed.galleryFeed({kind:'article',id:post.id,audience:'adult'});html=await res.text()
 assert.equal(res.status,200)
 assert.ok(html.includes('Community insights'))
 assert.ok(html.includes(good.message))
 assert.equal(html.split(good.message).length-1,1,'duplicate comment was indexed')
 assert.ok(html.includes('Creator &amp; friend'))
 assert.ok(html.includes('rel="sponsored ugc nofollow noopener noreferrer"'))
 assert.ok(html.includes('https://games.example.org/guide?one=1&amp;two=2'))
 assert.ok(html.includes('/articles%2F'+post.id)||html.includes('%2Farticles%2F'+post.id))
 for(const x of ['PRIVATE_PAYMENT_RECEIPT','PRIVATE_OWNER','TEST payment','pending private discussion','Unconsented text','changed private comment','attachments/private.jpg','unsafe comment','javascript:alert(1)','Unconsented text'])assert.ok(!html.includes(x),x)
 assert.equal(res.headers.get('cache-control'),'private, no-store')
 fs.writeFileSync('/tmp/aempy-search-comment-article.html',html)
 res=await feed.galleryFeed({kind:'watch',id:'FYH9n37B7Yw',audience:'adult'});html=await res.text();assert.ok(html.includes(good.message));fs.writeFileSync('/tmp/aempy-search-comment-video.html',html)
 res=await feed.galleryFeed({kind:'watch',id:short.id,audience:'adult'});html=await res.text();assert.ok(html.includes(good.message));assert.ok(html.includes('media portrait'));fs.writeFileSync('/tmp/aempy-search-comment-short.html',html)
 fs.writeFileSync('/tmp/aempy-search-comment-posts.json',JSON.stringify([post,short].map(v=>({...v,owner:undefined,reports:undefined,ageSuitable:true}))))
 // Restricted original post never emits reviewed text to guest or adult HTML.
 res=await feed.galleryFeed({kind:'watch',id:'E3Huy2cdih0',audience:'guest'});assert.equal(res.status,403);assert.ok(!(await res.text()).includes(good.message))
 res=await feed.galleryFeed({kind:'watch',id:'E3Huy2cdih0',audience:'adult'});assert.equal(res.status,200);assert.ok(!(await res.text()).includes(good.message))
 res=await feed.galleryFeed({kind:'home',audience:'guest'});assert.ok(!(await res.text()).includes(good.message))
 process.env.STUDIO_SESSION_SECRET='mock-search-cookie'
 const token='mock.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.signature'
 const age=load('lib/age-session.ts'),cookie=age.ageCookie('adult',token)
 const editorialRequest=new Request('https://localhost/articles/ai-tools-for-indie-game-developers',{headers:{cookie:'aempy_age_session='+cookie}})
 res=await editorial.GET(new Request(editorialRequest.url));assert.ok(!(await res.text()).includes(good.message))
 res=await editorial.GET(editorialRequest);html=await res.text();assert.ok(html.includes(good.message));fs.writeFileSync('/tmp/aempy-search-comment-editorial.html',html);assert.equal(res.headers.get('cache-control'),'private, no-store')
 outage=true
 res=await feed.galleryFeed({kind:'watch',id:'FYH9n37B7Yw',audience:'guest'});assert.ok(!(await res.text()).includes(good.message))
 outage=false
 assert.equal((await studio.GET(new Request('https://localhost/studio/comment-search'))).status,303)
 assert.equal((await studio.POST(request(target))).status,403)
 admin=true
 assert.equal((await studio.POST(request(target,'https://cross-site.example'))).status,403)
 assert.equal((await studio.POST(request({...target,reviewed:''}))).status,400)
 assert.equal((await studio.POST(request({...target,version:'f'.repeat(64)}))).status,409)
 res=await studio.GET(new Request('https://localhost/studio/comment-search?view=all'));html=await res.text()
 assert.equal(res.status,200);assert.ok(html.includes('Approve public search'));assert.ok(html.includes('pending private discussion'));assert.ok(!html.includes('PRIVATE_PAYMENT_RECEIPT'))
 assert.ok(res.headers.get('x-robots-tag').includes('noindex'))
 assert.equal((await studio.POST(request(target))).status,303)
 let thread=(await paid.read(key)).thread
 assert.ok(policy.isApprovedSearchComment(thread.entries.find(e=>e.receipt==='pending')))
 assert.equal((await studio.POST(request({...target,action:'reject'}))).status,303)
 thread=(await paid.read(key)).thread;assert.equal(policy.isApprovedSearchComment(thread.entries.find(e=>e.receipt==='pending')),false)
 // Revoked consent or moderation hiding removes content from the original HTML immediately.
 await paid.update(key,t=>{t.entries.find(e=>e.receipt===good.receipt).searchConsent=false;t.entries.find(e=>e.receipt==='duplicate').searchConsent=false})
 assert.equal((await studio.POST(request({id:post.id,ref:paid.commentReference(good.receipt),version:policy.searchVersion(good),action:'approve',reviewed:'yes'}))).status,409)
 res=await feed.galleryFeed({kind:'article',id:post.id,audience:'guest'});assert.ok(!(await res.text()).includes(good.message))
 storage.set('moderation/post-reports.json',JSON.stringify({reports:[],decisions:{[post.id]:{visibility:'hidden',history:[]},[mod.editorialId]:{visibility:'hidden',history:[]}}}))
 res=await feed.galleryFeed({kind:'article',id:post.id,audience:'guest'});assert.equal(res.status,404);assert.ok(!(await res.text()).includes('Community insights'))
 res=await editorial.GET(editorialRequest);assert.equal(res.status,404);assert.ok(!(await res.text()).includes(good.message))
 console.log('Comment search passed: explicit consent, live payment, exact review, admin auth/CSRF, escaped text, sponsored link qualifications, duplicate suppression, guest/age gating, revocation and failure closed.')
}
run().catch(error=>{console.error(error);process.exit(1)})
