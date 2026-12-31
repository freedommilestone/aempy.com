// Local-only integration: verify the actual API handler, auth and shared
// publishing pipeline using fake Supabase/Blob and YouTube fixtures.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const cache=new Map(),keys=new Map(),posts=[],accounts=new Map([['creator-a',{email_confirmed_at:'2025-01-01'}],['creator-b',{email_confirmed_at:'2025-01-01'}]])
let browserMode=false;const cookieJar=new Map();
let age='1990-01-01',current='creator-a',validSession=true,quota=true,outage=false,revokedBeforeWrite=false,hidden=false,metaCalls=0,writes=0
const tbl='aempy_agent_post_keys',secret='aempy_post_'+crypto.randomBytes(32).toString('base64url'),hash=s=>crypto.createHash('sha256').update(s).digest('hex')
function query(table){let col,val,projection='';return {select(p){projection=p;return this},eq(c,v){col=c;val=v;if(this.deleting){keys.delete(v);return Promise.resolve({error:null})}return this},delete(){this.deleting=true;return this},async upsert(row){keys.set(row.user_id,{...row});return {error:null}},async maybeSingle(){if(table===tbl){if(outage)return {error:{message:'fixture outage'}};const row=col==='user_id'?keys.get(val):[...keys.values()].find(x=>x.key_hash===val);if(!row||revokedBeforeWrite&&projection==='expires_at')return {data:null};return {data:Object.fromEntries(projection.split(',').map(k=>[k,row[k]]))}}if(table==='aempy_birthdays')return {data:{birth_date:age}};if(table==='aempy_profiles')return {data:{username:'creator'}};throw Error(table)}}}
const db={from:query,auth:{admin:{getUserById:async id=>({data:{user:accounts.get(id)||null}})}},rpc:async(name,{p_key_hash})=>{assert.equal(name,'aempy_reserve_agent_request');return {data:quota&&[...keys.values()].some(x=>x.key_hash===p_key_hash)}}}
const origin='https://www.aempy.com',url=origin+'/api/v1/posts',manage=origin+'/api/v1/agent-access',sourceId='Video000001',shortId='Short000001',animeId='Anime000001',aiId='AIVid000001'
const blob={get:async key=>{if(outage)throw Error('fixture outage');return key==='community/videos.json'?{stream:JSON.stringify(posts),blob:{etag:'v'+writes}}:null},put:async(k,body,opts)=>{assert.equal(k,'community/videos.json');assert.equal(opts.ifMatch,'v'+writes);writes++;posts.splice(0,posts.length,...JSON.parse(body))}}
function load(f){f=path.resolve(f);if(cache.has(f))return cache.get(f);const out={};cache.set(f,out);new Function('require','exports',ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>{if(name==='server-only')return {};if(name==='@/lib/private-storage')return blob;if(name==='next/headers')return {cookies:async()=>{if(!browserMode)throw Error('Agent endpoint must not access browser cookies');return {get:k=>cookieJar.has(k)?{value:cookieJar.get(k)}:undefined,set:(k,v)=>cookieJar.set(k,v)}}};if(name.endsWith('/supabase-private-storage'))return {storageClient:()=>db};if(name.endsWith('/member'))return {memberContext:async()=>validSession?{user:{id:current,email_confirmed_at:'2025-01-01'},client:db}:null,articleAuthor:async()=>browserMode&&validSession?access.memberAuthor(current):undefined};if(name.endsWith('/age-session'))return {adultMember:async()=>browserMode&&validSession&&age==='1990-01-01',readAudience:()=>browserMode?'adult':'guest'};if(name.endsWith('/studio-auth'))return {hasStudioSession:async()=>false};if(name.endsWith('/paid-comments'))return {picks:new Set()};if(name.endsWith('/public-profile'))return {decorateProfiles:async x=>x,profileIdFromPost:()=>undefined};if(name.endsWith('/post-moderation'))return {readVisibility:async()=>{if(outage)throw Error('no storage');return {}},hiddenPost:()=>hidden,ageSuitable:()=>undefined};if(name.endsWith('/youtube-metadata'))return {youtubeMetadata:async id=>{metaCalls++;return id==='NoVideo0001'?null:{title:id===animeId?'One Piece review':id===aiId?'Original creator clip':'Elden Ring walkthrough',channel:'Original YouTube creator'}}};if(name.startsWith('.')){const p=path.resolve(path.dirname(f),name);return p.endsWith('.json')?require(p):load(p+'.ts')}return require(name)},out);return out}
const access=load('lib/agent-access.ts'),api=load('app/api/v1/posts/route.ts'),model=load('lib/agent-post.ts')
const mg=(method='GET',body,originOverride=origin)=>access.manageAgentKey(new Request(manage,{method,headers:{Authorization:'Bearer mock-session',origin:originOverride,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}))
const send=(body,key=issued,headers={})=>api.POST(new Request(url,{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{}),...headers},body:typeof body==='string'?body:JSON.stringify(body)}))
let issued;const video={action:'publish',url:'https://www.youtube.com/watch?v='+sourceId,rightsConfirmed:true}
;(async()=>{
 assert.equal((await send(video,'')).status,401);assert.equal(metaCalls,0)
 assert.equal((await mg('POST',{confirm:true},'https://evil.test')).status,403)
 validSession=false;assert.equal((await mg('POST',{confirm:true})).status,401);validSession=true
 age='2015-01-01';assert.equal((await mg('POST',{confirm:true})).status,403);age='1990-01-01'
 assert.equal((await mg('POST',{})).status,400)
 let r=await mg('POST',{confirm:true});assert.equal(r.status,201);const result=await r.json();issued=result.key;assert(access.agentKeyPattern.test(issued));assert.equal(keys.get(current).key_hash,hash(issued));assert(!JSON.stringify([...keys.values()]).includes(issued));assert(!JSON.stringify(await (await mg()).json()).includes(issued));
 assert.equal((await send(video,issued,{Origin:'https://evil.test'})).status,403)
 for(const body of [{...video,owner:'other'},{...video,action:'remove'},{...video,rightsConfirmed:false},{...video,url:'https://youtu.be.evil.test/'+sourceId},{...video,url:'https://user@youtube.com/watch?v='+sourceId},{...video,format:'article'},{...video,tags:['<script>']},{...video,game:'https://evil.test'},{...video,content:'article'}])assert.equal((await send(body)).status,400)
 assert.equal((await send('x'.repeat(33000))).status,413);assert.equal((await send(video,issued,{'Content-Type':'video/mp4'})).status,415)
 age='2015-01-01';assert.equal((await send(video)).status,403);age='1990-01-01'
 quota=false;assert.equal((await send(video)).status,429);quota=true
 const preview=await (await send({url:video.url})).json();assert.equal(preview.status,'preview');assert.equal(preview.title,'Elden Ring walkthrough');assert.equal(preview.game,'Elden Ring');assert.equal(writes,0)
 r=await send(video);assert.equal(r.status,201);const receipt=await r.json();assert.equal(receipt.url,origin+'/watch/'+sourceId);assert.equal(posts[0].owner,access.memberAuthor('creator-a').owner);assert.equal(posts[0].sourceChannel,'Original YouTube creator');assert(!JSON.stringify(receipt).includes('agentRequest'));assert.equal(writes,1)
 r=await send(video);assert.equal(r.status,200);assert.equal((await r.json()).duplicate,true);assert.equal(writes,1)
 assert.equal((await send({...video,title:'Changed'})).status,409)
 const article={action:'publish',format:'article',content:'This is my original article about Elden Ring. Useful advice.',rightsConfirmed:true,idempotencyKey:'article-1'}
 r=await send(article);assert.equal(r.status,201);const art=await r.json();assert(art.url.startsWith(origin+'/articles/'));assert.equal(posts[0].description,article.content);assert.equal(posts[0].article,true)
 assert.equal((await send(article)).status,200);assert.equal((await send({...article,content:'Different'})).status,409)
 const short={action:'publish',url:'https://www.youtube.com/shorts/'+shortId,rightsConfirmed:true};r=await send(short);assert.equal(r.status,201);assert.equal((await r.json()).format,'short');assert(posts[0].short)
 r=await send({action:'publish',url:'https://youtu.be/'+animeId,rightsConfirmed:true,category:'Reviews'});assert.equal(r.status,201);assert.equal(posts[0].mediaTitleId,'one-piece')
 r=await send({action:'publish',url:'https://youtu.be/'+aiId,rightsConfirmed:true,ai:{type:'clip',aiUse:'generated',rightsConfirmed:true}});assert.equal(r.status,201);assert.equal(posts[0].ai.aiUse,'generated');assert.equal(writes,5)
 assert.equal((await send({...article,idempotencyKey:'another-article'})).status,429)
 current='creator-b';r=await mg('POST',{confirm:true});const b=(await r.json()).key;assert.equal((await send(video,b)).status,409)
 assert.equal((await send({...video,url:'https://youtu.be/NoVideo0001'},b)).status,422)
 revokedBeforeWrite=true;assert.equal((await send({...article,idempotencyKey:'b-article'},b)).status,401);revokedBeforeWrite=false
 const linkPost={action:'publish',format:'link',url:'https://twitter.com/Example/status/123456?s=20',description:'My thoughts on the Elden Ring update and changes.',title:'Elden Ring update discussion',relatedUrl:'https://example.com/game?utm_source=aempy',rightsConfirmed:true,idempotencyKey:'b-link'}
 const before=metaCalls
 const pv=await (await send({...linkPost,action:'preview'},b)).json();assert.equal(pv.format,'link');assert.equal(pv.source.url,'https://x.com/example/status/123456');assert.equal(pv.source.verified,false)
 for(const url of ['javascript:alert(1)','https://user@x.com/example/status/123456','https://127.0.0.1','https://[::1]','http://example.com','https://demo.local','https://example.com:444/test'])assert.equal((await send({...linkPost,url},b)).status,400)
 assert.equal((await send({...linkPost,relatedUrl:'https://x.com/example/status/123456'},b)).status,400)
 assert.equal((await send({...linkPost,description:'x'},b)).status,400)
 r=await send(linkPost,b);assert.equal(r.status,201);const linkReceipt=await r.json();assert.equal(linkReceipt.format,'link');assert(linkReceipt.url.startsWith(origin+'/articles/'));assert.equal(posts[0].externalUrl,'https://x.com/example/status/123456');assert.equal(posts[0].relatedUrl,'https://example.com/game');assert.equal(posts[0].article,true)
 assert.equal((await send({...linkPost,url:'https://x.com/example/status/123456'},b)).status,200)
 assert.equal((await send({...linkPost,idempotencyKey:'duplicate-link'},b)).status,409)
 assert.equal((await send({...linkPost,url:'https://example.org/guide',idempotencyKey:'b-website'},b)).status,201)
 assert.equal(metaCalls,before,'External links must never be fetched')

 hidden=true;assert.equal((await send(video,issued)).status,403);hidden=false
 outage=true;assert.equal((await send(video,b)).status,503);outage=false
 await mg('DELETE');assert.equal((await send(video,b)).status,401)
 current='creator-a';r=await mg('POST',{confirm:true});const replacement=(await r.json()).key;assert.notEqual(replacement,issued);assert.equal((await send(video,issued)).status,401);assert.equal((await send(video,replacement)).status,200)
 keys.get(current).expires_at='2000-01-01';assert.equal((await send(video,replacement)).status,401)
 assert.equal(writes,7);assert.equal(model.parseVideoLink('https://www.youtube.com:444/watch?v='+sourceId),null)
 // Exercise the same real browser mutation handler, not just its UI mock.
 browserMode=true;current='creator-b';const browserApi=load('app/videos/route.ts')
 const browserSend=body=>browserApi.POST(new Request(origin+'/videos',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,Authorization:'Bearer mock-session'},body:JSON.stringify(body)}))
 const browserPost={action:'article',title:'Public indie game update',game:'General',description:'Original commentary from a verified eligible adult member.',externalUrl:'https://example.org/devlog',relatedUrl:'https://example.org/store',rightsConfirmed:true}
 r=await browserSend(browserPost);assert.equal(r.status,200);const created=(await r.json())[0];assert.equal(created.externalUrl,browserPost.externalUrl);assert.equal(created.relatedUrl,browserPost.relatedUrl);assert.equal(created.mine,true)
 assert.equal((await browserSend(browserPost)).status,409)
 assert.equal((await browserSend({...browserPost,externalUrl:'https://example.org/other',rightsConfirmed:false})).status,400)
 assert.equal((await browserSend({...browserPost,externalUrl:'https://example.org/other',relatedUrl:'javascript:alert(1)'})).status,400)
 current='creator-a';assert.equal((await browserSend({...browserPost,action:'editArticle',id:created.id})).status,403)
 current='creator-b';r=await browserSend({...browserPost,action:'editArticle',id:created.id,externalUrl:'https://example.org/updated',relatedUrl:''});assert.equal(r.status,200);const edited=(await r.json()).find(p=>p.id===created.id);assert.equal(edited.externalUrl,'https://example.org/updated');assert.equal(edited.relatedUrl,undefined)
 age='2015-01-01';assert.equal((await browserSend({...browserPost,externalUrl:'https://example.org/teen'})).status,403)
 console.log('Agent publishing: scoped key issuance, hash-only storage, adult gate, revocation, origin and body validation, verified preview, video/Short/article/AI publishing, exact retries, duplicate protection, rate limits, moderation, outage and owner isolation passed.')
})().catch(e=>{console.error(e);process.exitCode=1})
