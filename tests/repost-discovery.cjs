// Real SSR and sitemap against a fully mocked repost/catalog store. No production reads/writes.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const db=new Map(),modules=new Map()
const A='1'.repeat(20),B='2'.repeat(20),PROFILE='a'.repeat(64),OTHER='b'.repeat(64),REPOSTER='abcdef0123456789abcd'
const ids=['Video000001','Repost00002','Repost00003','Repost00004','Repost00005','Repost00006']
const title=['A walkthrough worth sharing','Original boss guide','A new strategy','Unreviewed content','Hidden post','Republished post']
const posts=ids.map((id,i)=>({id,title:title[i],channel:i%2===0?'Creator channel':'Second channel',game:'Elden Ring',category:'Guides',created:1798412522000+i,description:'An original walkthrough by a creator',owner:'PRIVATE_OWNER',reports:[],...(i===0?{profileId:OTHER}:{})}))
posts.push({id:'Creator0001',title:'Curator’s own guide',channel:'Player aaaaaaa',game:'Elden Ring',category:'Guides',created:1798412522020,description:'An original post',profileId:PROFILE,owner:'PRIVATE_OWNER',reports:[],article:true})
const share=(i,player,profileId)=>({id:posts[i].id,key:posts[i].id+'-'+posts[i].created,player,time:1798412523000+i,...(profileId?{profileId}:{})})
const rows=[...([0,1,2].map(i=>share(i,A))),...([0,1,2].map(i=>share(i,B,PROFILE))),share(0,B,PROFILE),share(0,REPOSTER),share(3,A),share(4,A),{...share(5,A),key:posts[5].id+'-1'}]
db.set('community/videos.json',JSON.stringify(posts))
db.set('community/reposts.json',JSON.stringify({shares:rows,reactions:{privateKey:{liked:['PRIVATE_REACTION'],videos:['PRIVATE_SAVE']}},following:{PRIVATE_FOLLOW:['PRIVATE_USER']}}))
const profile={publicId:PROFILE,channelKey:'Player aaaaaaa',displayName:'Public Curator',username:'curator',channelName:'Curator channel',createdAt:'2026-12-01T00:00:00Z',trackingSince:'2026-12-01T00:00:00Z',history:{username:[],displayName:[],channelName:[],avatar:[]}}
const blob={get:async k=>db.has(k)?{stream:db.get(k),blob:{etag:'v'}}:null,put:async(k,v)=>db.set(k,v)}
function load(file){
 file=path.resolve(file);if(modules.has(file))return modules.get(file)
 const out={};modules.set(file,out)
 new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>{
  if(name==='@/lib/private-storage')return blob
  if(name==='server-only')return {}
  if(name.endsWith('/public-profile'))return {
   decorateProfiles:async x=>x,profileIdFromPost:p=>p.profileId,
   getPublicProfile:async id=>id===PROFILE?profile:null,
   existingPublicProfileIds:async ids=>new Set(ids.filter(id=>id===PROFILE))
  }
  if(name.startsWith('.')){const a=path.resolve(path.dirname(file),name);return a.endsWith('.json')?require(a):load(a+'.ts')}
  return require(name)
 },out);return out
}
const mod=load('lib/post-moderation.ts'),catalog=load('lib/gallery-posts.ts'),model=load('lib/repost-discovery.ts'),pages=load('lib/repost-page.ts'),feed=load('lib/gallery-feed.ts'),map=load('app/sitemap.xml/route.ts'),profileRoute=load('app/profile/[id]/route.ts')
;(async()=>{
 for(const i of [0,1,2,4,5,6])assert.equal(await mod.reviewReportedPost(posts[i].id,'age-teen','Reviewed original guide'),true)
 assert.equal(await mod.reviewReportedPost(posts[4].id,'hide','Moderation fixture'),true)
 const pub=await catalog.readPublicCatalog(),state=await model.readPublicReposts()
 assert.equal(state.available,true)
 const eligible=model.repostedPosts(pub.posts,state.shares,'guest'),adult=model.repostedPosts(pub.posts,state.shares,'adult')
 assert.equal(eligible.length,3);assert.equal(adult.length,4)
 assert.equal(eligible.find(x=>x.post.id===ids[0]).shares.length,3)
 assert.ok(!eligible.some(x=>[ids[3],ids[4],ids[5]].includes(x.post.id)))
 const topics=model.topicCollections(eligible),group=topics.find(t=>t.topic.id==='1245620')
 assert.equal(group.items.length,3);assert.ok(model.meaningfulCollection(group.items,true))
 const profileItems=model.profileCollection(eligible,PROFILE)
 assert.equal(profileItems.length,3);assert.ok(model.meaningfulCollection(profileItems))
 assert.equal(model.profileCollection(eligible,OTHER).length,0)
 let res=await pages.collectionsPage('guest'),html=await res.text()
 assert.equal(res.headers.get('x-robots-tag'),null)
 assert.ok(html.includes('/collections/game/1245620'))
 res=await pages.topicPage('game','1245620','guest');html=await res.text()
 assert.ok(html.includes('canonical'));assert.ok(html.includes('/watch/Video000001'));assert.ok(html.includes('/watch/Repost00002'))
 assert.ok(html.includes('Creator channel'))
 for(const forbidden of ['PRIVATE_OWNER','PRIVATE_REACTION','PRIVATE_SAVE','PRIVATE_USER','Unreviewed content','Hidden post','Republished post',PROFILE,B])assert.ok(!html.includes(forbidden),forbidden)
 assert.equal(res.headers.get('x-robots-tag'),null);assert.ok(!html.includes('iframe'))
 fs.writeFileSync('/tmp/aempy-repost-topic.html',html)
 res=await pages.profilePage(PROFILE,'guest');html=await res.text();assert.equal(res.status,200);assert.equal(res.headers.get('x-robots-tag'),null)
 assert.ok(html.includes('Public Curator')&&html.includes('/watch/Video000001'));assert.ok(!html.includes(B)&&!html.includes(A))
 fs.writeFileSync('/tmp/aempy-repost-profile.html',html)
 res=await pages.playerPage(B,'guest');html=await res.text();assert.equal(res.headers.get('x-robots-tag'),'noindex, follow');assert.ok(!html.includes(PROFILE)&&!html.includes('Public Curator'))
 res=await pages.playerPage(A,'guest');assert.equal(res.headers.get('x-robots-tag'),null)
 res=await pages.playerPage(REPOSTER,'guest');html=await res.text();assert.equal(res.headers.get('x-robots-tag'),'noindex, follow')
 fs.writeFileSync('/tmp/aempy-repost-player.html',html)
 res=await pages.playerPage('invalid','guest');assert.equal(res.status,404)
 html=await(await feed.galleryFeed({kind:'watch',id:ids[0],audience:'guest'})).text();assert.ok(html.includes('3 public reposts')&&html.includes('/collections/game/1245620'))
 html=await(await feed.galleryFeed({kind:'game',id:'1245620',audience:'guest'})).text();assert.ok(html.includes('Explore Elden Ring reposts'))
 html=await(await feed.galleryFeed({kind:'channel',id:'Player aaaaaaa',audience:'guest'})).text()
 assert.ok(html.includes('/collections/profile/'+PROFILE)&&html.includes('Public repost collection'))
 html=await(await profileRoute.GET(new Request('https://www.aempy.com/profile/'+PROFILE),{params:Promise.resolve({id:PROFILE})})).text()
 assert.ok(html.includes('/collections/profile/'+PROFILE)&&!html.includes(B))

 let sitemap=await(await map.GET()).text()
 for(const u of ['/collections','/collections/game/1245620','/collections/player/'+A,'/collections/profile/'+PROFILE])assert.ok(sitemap.includes(u+'</loc>'),u)
 for(const u of ['/collections/player/'+B,'/collections/player/'+REPOSTER])assert.ok(!sitemap.includes(u+'</loc>'),u)
 // Removing shares or changing eligibility immediately removes their SEO surface.
 db.set('community/reposts.json',JSON.stringify({shares:[share(0,A)]}))
 res=await pages.topicPage('game','1245620','guest');assert.equal(res.headers.get('x-robots-tag'),'noindex, follow')
 sitemap=await(await map.GET()).text();assert.ok(!sitemap.includes('/collections/game/1245620</loc>'));assert.ok(!sitemap.includes('/collections/profile/'+PROFILE+'</loc>'))
 assert.equal((await pages.profilePage(PROFILE,'guest')).status,404)
 console.log('Repost discovery passed: canonical direct links, exact-version and age gates, public-only aggregation, meaningful/noindex thresholds, profile consent, sitemap and removal.')
})().catch(e=>{console.error(e);process.exit(1)})
