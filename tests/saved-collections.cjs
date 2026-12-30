// Tests against a deterministic private Blob fixture; no live API calls, accounts, or mutations.
const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('fs'),path=require('path'),{createHash}=require('node:crypto')
const db=new Map(),modules=new Map()
const ids=['Saved000001','Saved000002','Saved000003','Saved000004','Saved000005']
const posts=ids.map((id,i)=>({id,title:'Review '+i,channel:i%2?'Second creator':'First creator',game:'Elden Ring',category:'Guides',created:1798501000000+i,reports:[],owner:'RAW_OWNER_PRIVATE',description:'Genuine guide '+i}))
const key=p=>p.id+'-'+p.created
const ownerId='private-member-id',otherId='other-private-id'
const privateSaver=createHash('sha256').update('aempy-player:user:'+ownerId).digest('hex').slice(0,20)
const otherSaver=createHash('sha256').update('aempy-player:user:'+otherId).digest('hex').slice(0,20)
db.set('community/videos.json',JSON.stringify(posts))
db.set('community/reposts.json',JSON.stringify({shares:[],following:{},reactions:{[key(posts[0])]:{videos:[privateSaver],savedAt:{[privateSaver]:1798501000010}},[key(posts[1])]:{videos:[otherSaver]},[key(posts[3])]:{videos:[privateSaver]}}}))
const blob={get:async k=>db.has(k)?{stream:db.get(k),blob:{etag:'v1'}}:null,put:async(k,v)=>db.set(k,v)}
function load(file){
 file=path.resolve(file);if(modules.has(file))return modules.get(file)
 const out={};modules.set(file,out)
 new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>{
  if(name==='@/lib/private-storage')return blob
  if(name==='server-only')return {}
  if(name.endsWith('/public-profile'))return {decorateProfiles:async x=>x,profileIdFromPost:()=>undefined}
  if(name.endsWith('/member')){
   const identify=req=>req.headers.get('authorization')==='Bearer member'?{id:ownerId}:req.headers.get('authorization')==='Bearer other'?{id:otherId}:req.headers.get('authorization')==='Bearer no-age'?{id:'unverified-age-id'}:null
   return {verifiedMember:async req=>identify(req),memberContext:async req=>{
    const user=identify(req)
    if(!user)return null
    const result={data:user.id==='unverified-age-id'?null:{birth_date:'1990-01-01'}}
    const client={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>result})})})}
    return {user,client}
   }}
  }
  if(name.endsWith('/age-session'))return {memberAudience:async req=>req.headers.get('authorization')==='Bearer member'||req.headers.get('authorization')==='Bearer other'?'adult':'guest'}
  if(name.startsWith('.')){const a=path.resolve(path.dirname(file),name);return a.endsWith('.json')?require(a):load(a+'.ts')}
  return require(name)
 },out);return out
}
const collections=load('lib/saved-collections.ts'),catalog=load('lib/gallery-posts.ts'),mod=load('lib/post-moderation.ts'),pages=load('lib/saved-collections-page.ts'),directory=load('lib/repost-page.ts'),api=load('app/collections/saved-api/route.ts')
const sitemap=load('app/sitemap.xml/route.ts'),history=load('app/save-history/api/route.ts'),historyPage=load('lib/save-history-page.ts')
const statePath='community/saved-collections-v1.json'
const makeReq=(body,token='member',origin='https://www.aempy.com')=>new Request('https://www.aempy.com/collections/saved-api',{method:'POST',headers:{'Content-Type':'application/json',origin,...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
const call=async(body,token,origin)=>{const res=await api.POST(makeReq(body,token,origin));assert.equal(res.headers.get('cache-control'),'private, no-store');return {status:res.status,...await res.json()}}
;(async()=>{
 for(const p of posts.slice(0,3))assert.ok(await mod.reviewReportedPost(p.id,'age-teen','Reviewed fixture'))
 let {posts:publicPosts}=await catalog.readPublicCatalog()
 assert.ok(publicPosts.find(p=>p.id===ids[0]).ageSuitable)
 assert.equal((await call({action:'mine'},null)).status,401)
 assert.equal((await call({action:'mine'},'member','https://evil.test')).status,403)
 const historyReq=token=>history.GET(new Request('https://www.aempy.com/save-history/api',{headers:token?{Authorization:'Bearer '+token}:{}}))
 assert.equal((await historyReq(null)).status,401);assert.equal((await historyReq('no-age')).status,403)
 const myHistory=await historyReq('member');assert.equal(myHistory.status,200);assert.equal(myHistory.headers.get('cache-control'),'private, no-store')
 const historyData=await myHistory.json();assert.deepEqual(historyData.posts.map(p=>p.id),[ids[0],ids[3]])
 assert.equal(historyData.posts[0].savedAt,1798501000010);assert.ok(!('savedAt' in historyData.posts[1]))
 assert.deepEqual((await(await historyReq('other')).json()).posts.map(p=>p.id),[ids[1]])
 assert.ok(!JSON.stringify(historyData).includes(ownerId)&&!JSON.stringify(historyData).includes(privateSaver))
 const shell=await historyPage.saveHistoryPage(),shellHtml=await shell.text()
 fs.writeFileSync('/tmp/aempy-save-history.html',shellHtml)
 assert.match(shell.headers.get('x-robots-tag'),/noindex/);assert.ok(shellHtml.includes('Save history')&&!shellHtml.includes(ids[0])&&!shellHtml.includes('Creator dashboard'))
 let mine=await call({action:'mine',postId:ids[2],key:key(posts[2])})
 assert.equal(mine.status,200);assert.ok(mine.saves.some(p=>p.id===ids[0]&&p.savedAt===1798501000010));assert.ok(mine.saves.some(p=>p.id===ids[3]));assert.ok(!mine.saves.some(p=>p.id===ids[1]));assert.equal(mine.candidate.id,ids[2])
 for(const privateValue of [privateSaver,otherSaver,ownerId,otherId,'RAW_OWNER_PRIVATE'])assert.ok(!JSON.stringify(mine).includes(privateValue))
 const name='Best <MMORPG> guides',description='Original, detailed guides from multiple creators.'
 const create=await call({action:'create',name,description,status:'approved',owner:otherId})
 assert.equal(create.status,200);const id=create.collection.id,href=collections.savedCollectionPath(id)
 assert.equal(create.collection.status,'private')
 assert.equal((await call({action:'mine'},'other')).collections.filter(c=>c.kind==='custom').length,0)
 assert.equal((await call({action:'add',id,postId:ids[0],key:key(posts[0])},'other')).status,404)
 assert.equal((await pages.savedCollectionPage(id)).status,404)
 assert.equal((await call({action:'publish',id,accept:true})).status,400)
 assert.equal((await call({action:'add',id,postId:ids[0],key:ids[0]+'-1'})).status,404)
 for(const p of posts.slice(0,4))assert.equal((await call({action:'add',id,postId:p.id,key:key(p)})).status,200)
 assert.equal((await call({action:'publish',id,accept:true})).status,400,'adult-only selection cannot publish')
 assert.equal((await call({action:'remove',id,postId:ids[3],key:key(posts[3])})).status,200)
 const duplicate=await call({action:'add',id,postId:ids[0],key:key(posts[0])})
 assert.equal(duplicate.collection.items.length,3)
 assert.equal((await call({action:'publish',id,accept:false})).status,400)
 const pending=(await call({action:'publish',id,accept:true})).collection
 assert.equal(pending.status,'pending');assert.equal((await pages.savedCollectionPage(id)).status,404)
 const denied=await collections.moderateSavedCollection(id,pending.updated-1,'approve');assert.equal(denied.status,409)
 assert.equal((await collections.moderateSavedCollection(id,pending.updated,'approve')).status,200)
 const approved=(await call({action:'mine'})).collections.find(c=>c.id===id)
 assert.equal(approved.status,'approved');assert.equal(approved.href,href)
 let res=await pages.savedCollectionPage(id);let html=await res.text();assert.equal(res.status,200);assert.equal(res.headers.get('x-robots-tag'),null)
 assert.ok(html.includes('Best &lt;MMORPG&gt; guides'));assert.ok(html.includes('/watch/'+ids[0]));assert.ok(html.includes('/watch/'+ids[2]));assert.ok(!html.includes('<MMORPG>'))
 for(const forbidden of [privateSaver,otherSaver,ownerId,otherId,'RAW_OWNER_PRIVATE',collections.collectionOwner(ownerId),ids[3]])assert.ok(!html.includes(forbidden),forbidden)
 assert.ok(html.includes('CollectionPage')&&html.includes('rel="canonical"'))
 const map=await collections.savedCollectionSitemapEntries(publicPosts);assert.ok(map.entries.some(e=>e.path===href))
 const xml=await(await sitemap.GET()).text();assert.ok(xml.includes('https://www.aempy.com'+href+'</loc><lastmod>'));assert.ok(xml.includes('https://www.aempy.com/collections</loc>'));assert.ok(!xml.includes('/collections/manage'));assert.ok(!xml.includes(ownerId))
 res=await directory.collectionsPage('guest');html=await res.text();assert.equal(res.headers.get('x-robots-tag'),null);assert.ok(html.includes(href)&&html.includes('Public saved collections'));fs.writeFileSync('/tmp/aempy-public-saved-collections.html',html)
 res=await pages.manageSavedCollectionsPage();html=await res.text();assert.equal(res.headers.get('x-robots-tag'),'noindex, nofollow');assert.ok(html.includes('Saved &amp; Collections')&&html.includes('data-initial-tab="collections"'));assert.ok(!html.includes('Best &lt;MMORPG&gt; guides'))
 fs.writeFileSync('/tmp/aempy-saved-manage.html',html)
 const edited=(await call({action:'edit',id,name:'Changed name',description})).collection
 assert.equal(edited.status,'private');assert.equal((await pages.savedCollectionPage(id)).status,404)
 const pub=(await call({action:'publish',id,accept:true})).collection
 assert.equal((await collections.moderateSavedCollection(id,pub.updated,'approve')).status,200)
 // Catalog changes: hidden post immediately excluded, thin collection noindexed and out of sitemap.
 assert.ok(await mod.reviewReportedPost(ids[1],'hide','Safety report'))
 publicPosts=(await catalog.readPublicCatalog()).posts
 res=await pages.savedCollectionPage(id);html=await res.text();assert.equal(res.headers.get('x-robots-tag'),'noindex, follow');assert.ok(!html.includes('/watch/'+ids[1]))
 assert.equal((await collections.savedCollectionSitemapEntries(publicPosts)).entries.length,0)
 assert.ok(!(await(await sitemap.GET()).text()).includes(href+'</loc>'))
 assert.equal((await call({action:'private',id})).collection.status,'private');assert.equal((await pages.savedCollectionPage(id)).status,404)
 assert.equal((await call({action:'delete',id})).deleted,true)
 assert.equal((await call({action:'mine'})).collections.filter(c=>c.kind==='custom').length,0)
 assert.ok(JSON.parse(db.get('community/reposts.json')).reactions[key(posts[0])].videos.includes(privateSaver),'private saves unchanged')
 assert.equal(JSON.parse(db.get(statePath)).collections.filter(c=>!c.auto).length,0)
 // Teen account can create private but cannot publish. Guest can't create.
 const testState={collections:[]},testOwner=collections.collectionOwner(ownerId)
 assert.equal((await collections.savedCollectionAction(testState,testOwner,'guest',{action:'create',name,description},publicPosts)).status,403)
 const teen=await collections.savedCollectionAction(testState,testOwner,'teen',{action:'create',name,description},publicPosts)
 assert.equal(teen.status,200);assert.equal((await collections.savedCollectionAction(testState,testOwner,'teen',{action:'publish',id:teen.data.collection.id,accept:true},publicPosts)).status,403)
 // A reviewed collection appears on a profile only after explicit adult
 // owner consent. Save history and pending/revoked shelves never appear.
 const pid='a'.repeat(64),tc=testState.collections[0]
 tc.entries=[{id:posts[0].id,key:key(posts[0])}];tc.status='approved'
 assert.equal((await collections.savedCollectionAction(testState,testOwner,'teen',{action:'profileLink',id:tc.id,value:true},publicPosts,Date.now(),pid)).status,403)
 assert.equal((await collections.savedCollectionAction(testState,testOwner,'adult',{action:'profileLink',id:tc.id,value:true},publicPosts,Date.now(),pid)).data.collection.onProfile,true)
 const priorState=db.get(statePath);db.set(statePath,JSON.stringify(testState))
 assert.equal((await collections.profileSavedCollections(pid,publicPosts)).length,1)
 assert.equal((await collections.profileSavedCollections('b'.repeat(64),publicPosts)).length,0)
 assert.equal((await collections.savedCollectionAction(testState,testOwner,'adult',{action:'profileLink',id:tc.id,value:false},publicPosts)).data.collection.onProfile,false)
 db.set(statePath,JSON.stringify(testState));assert.equal((await collections.profileSavedCollections(pid,publicPosts)).length,0)
 db.set(statePath,priorState)
 // Automatic shelves are derived from authentic activity, including existing
 // saves, and are synchronized by the same background/reload path.
 const activity=JSON.parse(db.get('community/reposts.json'))
 activity.shares=[{player:privateSaver,id:ids[2],key:key(posts[2]),time:10}]
 db.set('community/reposts.json',JSON.stringify(activity))
 await collections.syncUserCollections(ownerId);await collections.syncUserCollections(ownerId)
 let autoMine=await call({action:'mine'})
 const saved=autoMine.collections.find(c=>c.kind==='saved'),reposted=autoMine.collections.find(c=>c.kind==='reposts')
 assert.ok(saved&&reposted);assert.equal(autoMine.collections.filter(c=>c.kind==='saved').length,1)
 assert.equal(saved.status,'private');assert.equal(saved.name,'Save history');assert.ok(saved.alwaysPrivate&&!saved.canPublish);assert.equal(reposted.status,'private')
 assert.equal((await call({action:'publish',id:saved.id,accept:true})).status,403)
 const previouslyApproved=JSON.parse(db.get(statePath));previouslyApproved.collections.find(c=>c.id===saved.id).status='approved';db.set(statePath,JSON.stringify(previouslyApproved))
 assert.equal((await pages.savedCollectionPage(saved.id)).status,404)
 assert.ok(!(await collections.savedCollectionSitemapEntries(publicPosts)).entries.some(e=>e.path===collections.savedCollectionPath(saved.id)))
 assert.equal((await call({action:'mine'})).collections.find(c=>c.id===saved.id).status,'private')
 assert.ok(saved.items.some(p=>p.id===ids[0]));assert.deepEqual(reposted.items.map(p=>p.id),[ids[2]])
 assert.equal((await pages.savedCollectionPage(saved.id)).status,404)
 assert.equal((await call({action:'delete',id:saved.id})).status,400)
 const named=(await call({action:'create',name:'My picks',description})).collection
 const second=(await call({action:'create',name:'Another shelf',description})).collection
 const other=(await call({action:'mine'},'other')).collections[0]
 assert.equal((await call({action:'move',id:saved.id,targetId:other.id,postId:ids[0],key:key(posts[0])})).status,404)
 let result=await call({action:'move',id:saved.id,targetId:named.id,postId:ids[0],key:key(posts[0])})
 assert.equal(result.status,200)
 autoMine=await call({action:'mine'})
 assert.ok(!autoMine.collections.find(c=>c.id===saved.id).items.some(p=>p.id===ids[0]))
 assert.ok(autoMine.collections.find(c=>c.id===named.id).items.some(p=>p.id===ids[0]))
 assert.ok(JSON.parse(db.get('community/reposts.json')).reactions[key(posts[0])].videos.includes(privateSaver))
 assert.ok((await(await historyReq('member')).json()).posts.some(p=>p.id===ids[0]))
 for(let i=0;i<2;i++)assert.equal((await call({action:'copy',id:reposted.id,targetId:named.id,postId:ids[2],key:key(posts[2])})).status,200)
 autoMine=await call({action:'mine'})
 assert.equal(autoMine.collections.find(c=>c.id===named.id).items.filter(p=>p.id===ids[2]).length,1)
 assert.ok(autoMine.collections.find(c=>c.id===reposted.id).items.some(p=>p.id===ids[2]))
 assert.equal((await call({action:'copy',id:named.id,targetId:second.id,postId:ids[0],key:key(posts[0])})).status,200)
 // A real unsave/resave clears the exclusion; the moved copy is independent.
 activity.reactions[key(posts[0])].videos=[]
 db.set('community/reposts.json',JSON.stringify(activity));await collections.syncUserCollections(ownerId)
 activity.reactions[key(posts[0])].videos=[privateSaver]
 db.set('community/reposts.json',JSON.stringify(activity));await collections.syncUserCollections(ownerId)
 autoMine=await call({action:'mine'})
 assert.ok(autoMine.collections.find(c=>c.id===saved.id).items.some(p=>p.id===ids[0]))
 assert.ok(autoMine.collections.find(c=>c.id===named.id).items.some(p=>p.id===ids[0]))
 // A small public shelf is shareable but not search-indexed.
 let pendingAuto=(await call({action:'publish',id:reposted.id,accept:true})).collection
 assert.equal(pendingAuto.status,'pending')
 assert.equal((await collections.moderateSavedCollection(reposted.id,pendingAuto.updated,'approve')).status,200)
 let one=await pages.savedCollectionPage(reposted.id)
 assert.equal(one.status,200);assert.equal(one.headers.get('x-robots-tag'),'noindex, follow')
 assert.ok(!(await collections.savedCollectionSitemapEntries(publicPosts)).entries.some(x=>x.path===collections.savedCollectionPath(reposted.id)))
 // A new repost can't silently expose anything on the previously approved shelf.
 activity.shares.unshift({player:privateSaver,id:ids[0],key:key(posts[0]),time:20})
 db.set('community/reposts.json',JSON.stringify(activity))
 assert.equal((await pages.savedCollectionPage(reposted.id)).status,404)
 autoMine=await call({action:'mine'})
 assert.equal(autoMine.collections.find(c=>c.id===reposted.id).status,'private')
 assert.equal(autoMine.collections.find(c=>c.id===reposted.id).items.length,2)
 assert.ok(!JSON.stringify(autoMine).includes(privateSaver)&&!JSON.stringify(autoMine).includes(ownerId))
 assert.equal((await call({action:'move',id:named.id,targetId:second.id,postId:ids[0],key:key(posts[0])})).status,200)
 autoMine=await call({action:'mine'})
 assert.ok(!autoMine.collections.find(c=>c.id===named.id).items.some(p=>p.id===ids[0]))
 assert.equal(autoMine.collections.find(c=>c.id===second.id).items.filter(p=>p.id===ids[0]).length,1)
 console.log('Saved collections passed: auth/CSRF and ownership, private saves isolated, explicit opt-in and adult approval, direct canonical links, XSS, noindex, sitemap, editing/revocation, moderation, exact-version and age gates.')
})().catch(e=>{console.error(e);process.exit(1)})
