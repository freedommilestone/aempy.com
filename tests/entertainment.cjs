// Mock storage, identity, metadata and moderation; never post to external services.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const db=new Map(),cache=new Map(),cookies=new Map()
let version=0,admin=false
const ownerA='member:'+'a'.repeat(64),ownerB='member:'+'b'.repeat(64)
const auth=req=>{const t=req.headers.get('authorization');return t==='Bearer A'?{owner:ownerA,channel:'Player aaaaaaa'}:t==='Bearer B'?{owner:ownerB,channel:'Player bbbbbbb'}:undefined}
const blob={get:async k=>db.has(k)?{stream:db.get(k).value,blob:{etag:db.get(k).etag}}:null,put:async(k,v,o)=>{assert.equal(o.access,'private');const old=db.get(k);if(old&&(!o.allowOverwrite||o.ifMatch!==old.etag))throw Error('conflict');db.set(k,{value:v,etag:String(++version)})}}
function load(f){
 f=path.resolve(f);if(cache.has(f))return cache.get(f)
 const out={},code=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 cache.set(f,out)
 new Function('require','exports',code)(name=>{
  if(name.endsWith('/age-session'))return {readAudience:()=> 'adult',adultMember:async req=>!!req.headers.get('authorization')}
  if(name==='@vercel/blob')return blob
  if(name==='next/headers')return {cookies:async()=>({get:k=>cookies.has(k)?{value:cookies.get(k)}:undefined,set:(k,v)=>cookies.set(k,v)})}
  if(name==='server-only')return {}
  if(name.endsWith('/member'))return {articleAuthor:async req=>auth(req)}
  if(name.endsWith('/studio-auth'))return {hasStudioSession:async()=>admin}
  if(name.startsWith('.')){const abs=path.resolve(path.dirname(f),name);return abs.endsWith('.json')?require(abs):load(abs+'.ts')}
  return require(name)
 },out);return out
}
// Never call real Youtube/noembed. Titles and channels are supplied by this test fixture.
global.fetch=async url=>{assert.ok(String(url).startsWith('https://www.youtube.com/oembed?'));const id=new URL(new URL(url).searchParams.get('url')).searchParams.get('v');return Response.json({provider_name:'YouTube',title:'Original AI work '+id,author_name:'Source & <Studio>'})}
const model=load('lib/entertainment.ts'),api=load('app/videos/route.ts'),paid=load('lib/paid-comments.ts'),catalog=load('lib/gallery-posts.ts'),pages=load('lib/entertainment-page.ts'),feed=load('lib/gallery-feed.ts'),map=load('app/sitemap.xml/route.ts'),moderation=load('lib/post-moderation.ts')
const origin='https://www.aempy.com'
const ai={type:'anime',aiUse:'generated',rightsConfirmed:true,seriesTitle:'Moon Valley',episode:1}
const input=(id='Anime000001',meta=ai)=>({action:'post',id,ai:meta,description:'Test original story',tags:'animation',channel:'UNTRUSTED CHANNEL',owner:'UNTRUSTED OWNER',game:'Fake Game',category:'Gameplay'})
const send=(body,token='A')=>api.POST(new Request(origin+'/videos',{method:'POST',headers:{origin,'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}))
const read=token=>api.GET(new Request(origin+'/videos',{headers:token?{authorization:'Bearer '+token}:{}}))
async function test(){
 assert.equal(model.parseAIInput({...ai,rightsConfirmed:false}),null)
 assert.equal(model.parseAIInput({...ai,episode:0}),null)
 assert.equal(model.parseAIInput({...ai,seriesTitle:''}),null)
 assert.equal(model.parseAIInput({...ai,seriesTitle:'<script>'}),null)
 assert.equal(model.parseAIInput({...ai,aiUse:'unknown'}),null)
 let html=await(await pages.entertainmentPage('adult')).text()
 assert.ok(html.includes('Be the first to share your original work'))
 assert.ok(html.includes('AI Entertainment'))
 assert.equal((await send(input(),null)).status,403)
 assert.equal((await send(input('Anime000001',{...ai,rightsConfirmed:false}))).status,400)
 assert.equal((await send(input('Anime000001',{...ai,episode:0}))).status,400)
 let r=await send(input());assert.equal(r.status,200)
 let first=(await r.json()).find(x=>x.id==='Anime000001');assert.equal(first.mine,true)
 assert.equal(first.channel,'Player aaaaaaa');assert.equal(first.game,'AI Entertainment');assert.equal(first.category,'Anime')
 assert.equal(first.ai.sourceChannel,'Source & <Studio>');assert.equal(first.ai.episode,1)
 assert.ok(!('owner' in first)&&!('rightsConfirmed' in first)&&!('rightsConfirmed' in first.ai))
 const seriesId=first.ai.seriesId;assert.ok(model.validSeriesId(seriesId))
 r=await send(input('Anime000002',{...ai,seriesTitle:'moon valley',episode:2}));assert.equal(r.status,200)
 assert.equal((await r.json()).find(x=>x.id==='Anime000002').ai.seriesId,seriesId)
 assert.equal((await send(input('Anime000003',{...ai,episode:2}))).status,409)
 r=await send(input('Anime000003',ai),'B');assert.equal(r.status,200)
 const secondSeries=(await r.json()).find(x=>x.id==='Anime000003').ai.seriesId
 assert.notEqual(secondSeries,seriesId)
 r=await send(input('Film0000001',{type:'film',aiUse:'assisted',rightsConfirmed:true}));assert.equal(r.status,200)
 assert.equal((await r.json()).find(x=>x.id==='Film0000001').ai.seriesId,undefined)
 r=await send({action:'post',id:'Game0000001',game:'Elden Ring',category:'Gameplay',tags:'',description:''},'A');assert.equal(r.status,200)
 const manifest=await(await api.GET(new Request(origin+'/videos?updates=1&mine=1',{headers:{authorization:'Bearer A'}}))).json()
 assert.ok(manifest.entries.some(x=>x.id===first.id&&x.mine===true))
 assert.ok(manifest.entries.some(x=>x.id==='Anime000003'&&x.mine===false))
 assert.ok(manifest.entries.some(x=>x.id==='E3Huy2cdih0'&&x.key==='E3Huy2cdih0'))
 assert.ok(manifest.entries.every(x=>Object.keys(x).every(k=>['id','key','channel','mine','profileId'].includes(k))))
 let posts=await(await read(null)).json();assert.equal(posts.find(x=>x.id===first.id).mine,false)
 posts=await(await read('B')).json();assert.equal(posts.find(x=>x.id===first.id).mine,false)
 posts=await(await read('A')).json();assert.equal(posts.find(x=>x.id===first.id).mine,true)
 assert.equal((await send({action:'edit',id:first.id,description:'Changed',tags:''},'B')).status,403)
 assert.equal((await send({action:'edit',id:first.id,description:'Changed',tags:''},null)).status,403)
 assert.equal((await send({action:'edit',id:first.id,description:'Changed',tags:''},'A')).status,200)
 assert.equal((await send({action:'remove',id:first.id},'B')).status,403)
 let item=await paid.subject(first.id,new Request(origin,{headers:{authorization:'Bearer A'}}));assert.equal(item.owner,true)
 assert.equal((await paid.subject(first.id,new Request(origin,{headers:{authorization:'Bearer B'}}))).owner,false)
 assert.equal((await paid.subject(first.id)).owner,false)
 let pub=await catalog.readPublicCatalog()
 assert.equal(pub.posts.filter(p=>p.ai).length,4)
 assert.ok(!JSON.stringify(pub.posts).includes(ownerA))
 assert.equal(catalog.gameMatch(pub.posts.find(p=>p.id===first.id),{aliases:['aientertainment']}),false)
 html=await(await pages.entertainmentPage('adult')).text()
 assert.ok(html.includes('Source &amp; &lt;Studio&gt;'))
 assert.ok(html.includes('/watch/'+first.id)&&html.includes('/series/'+seriesId)&&html.includes('/series/'+secondSeries))
 assert.ok(!html.includes('Game0000001')&&!html.includes(ownerA))
 fs.writeFileSync('/tmp/aempy-entertainment-fixture.html',html)
 const seriesHTML=await(await pages.entertainmentSeries(seriesId,'adult')).text()
 assert.ok(seriesHTML.indexOf('/watch/Anime000001')<seriesHTML.indexOf('/watch/Anime000002'))
 assert.ok(!seriesHTML.includes('Anime000003'));assert.ok(seriesHTML.includes('2 episodes'))
 fs.writeFileSync('/tmp/aempy-entertainment-series-fixture.html',seriesHTML)
 fs.writeFileSync('/tmp/aempy-entertainment-series-id.txt',seriesId)
 let watch=await(await feed.galleryFeed({audience:'adult',kind:'watch',id:first.id})).text()
 assert.ok(watch.includes('Creator disclosed AI use')&&watch.includes('/series/'+seriesId)&&watch.includes('Source &amp; &lt;Studio&gt;'))
 assert.ok(!watch.includes(ownerA))
 assert.equal(await moderation.reviewReportedPost(first.id,'age-teen','Reviewed first test episode'),true)
 assert.equal(await moderation.reviewReportedPost('Anime000002','age-teen','Reviewed second test episode'),true)
 let sitemap=await(await map.GET()).text()
 assert.ok(sitemap.includes('/entertainment/ai</loc>')&&sitemap.includes('/series/'+seriesId+'</loc>')&&sitemap.includes('/watch/'+first.id+'</loc>'))
 assert.equal(await moderation.reviewReportedPost(first.id,'hide','test hide'),true)
 const afterHide=await(await api.GET(new Request(origin+'/videos?updates=1'))).json()
 assert.ok(!afterHide.entries.some(x=>x.id===first.id))
 html=await(await pages.entertainmentPage('adult')).text();assert.ok(!html.includes('/watch/'+first.id))
 sitemap=await(await map.GET()).text();assert.ok(!sitemap.includes('/watch/'+first.id+'</loc>'));assert.ok(sitemap.includes('/series/'+seriesId+'</loc>'))
 assert.equal(await moderation.reviewReportedPost('Anime000002','hide','test hide'),true)
 assert.equal((await pages.entertainmentSeries(seriesId,'adult')).status,404)
 sitemap=await(await map.GET()).text();assert.ok(!sitemap.includes('/series/'+seriesId+'</loc>'))
 assert.equal((await pages.entertainmentSeries('bad')).status,404)
 const media=load('lib/media-directory.ts'),mediaPages=load('lib/media-directory-page.ts')
 assert.equal(media.mediaTitles.length,87)
 assert.equal(media.mediaScope('anime').length,39);assert.equal(media.mediaScope('movies').length,63)
 const review={action:'article',title:'A review of One Piece',description:'An original creator review of the anime.',mediaTitleId:'one-piece',rightsConfirmed:true,tags:'review',game:'Fake game'}
 assert.equal((await send({...review,rightsConfirmed:false})).status,400)
 assert.equal((await send({...review,mediaTitleId:'not-a-title'})).status,400)
 const reviewResult=await send(review,'B');assert.equal(reviewResult.status,200)
 const reviewed=(await reviewResult.json())[0];assert.equal(reviewed.game,'One Piece');assert.equal(reviewed.mediaTitleId,'one-piece');assert.ok(reviewed.mine);assert.ok(!('rightsConfirmed' in reviewed))
 const pubReview=(await catalog.readPublicCatalog()).posts.find(p=>p.id===reviewed.id)
 assert.equal(catalog.gameMatch(pubReview,{aliases:['onepiece']}),false)
 assert.ok(media.mediaMatch(pubReview,media.mediaById('one-piece')))
 let titlePage=await(await mediaPages.mediaTitlePage('one-piece','guest')).text();assert.ok(!titlePage.includes('/articles/'+reviewed.id))
 titlePage=await(await mediaPages.mediaTitlePage('one-piece','adult')).text();assert.ok(titlePage.includes('/articles/'+reviewed.id));assert.ok(!titlePage.includes(ownerB))
 assert.equal(await moderation.reviewReportedPost(reviewed.id,'age-teen','Review is suitable for teens'),true)
 titlePage=await(await mediaPages.mediaTitlePage('one-piece','guest')).text();assert.ok(titlePage.includes('/articles/'+reviewed.id))
 assert.equal((await send({action:'editArticle',id:reviewed.id,title:'Edited review',game:'Wrong title',description:'Edited analysis',tags:''},'B')).status,200)
 const editPub=(await catalog.readPublicCatalog()).posts.find(p=>p.id===reviewed.id);assert.equal(editPub.game,'One Piece');assert.equal(editPub.mediaTitleId,'one-piece')
 const vid={action:'post',id:'Media000001',mediaTitleId:'dune-part-two',rightsConfirmed:true,category:'Reviews',tags:'',description:''}
 assert.equal((await send({...vid,category:'Gameplay'},'B')).status,400)
 const videoResult=await send(vid,'B');assert.equal(videoResult.status,200);assert.equal((await videoResult.json()).find(p=>p.id===vid.id).mediaTitleId,'dune-part-two')
 const vidPage=await(await mediaPages.mediaTitlePage('dune-part-two','adult')).text();assert.ok(vidPage.includes('/watch/'+vid.id))
 assert.equal((await mediaPages.mediaTitlePage('not-a-title')).status,404)
 const dir=await(await mediaPages.mediaDirectoryPage('movies')).text();assert.ok(dir.includes('/entertainment/title/spirited-away')&&dir.includes('/entertainment/title/dune-part-two'))
 sitemap=await(await map.GET()).text();assert.ok(sitemap.includes('/entertainment/anime</loc>')&&sitemap.includes('/entertainment/title/one-piece</loc>'))
  console.log('AI Entertainment integration passed: account ownership, rights/disclosure validation, original source credit, series episode grouping, duplicate protection, private fields, watch/paid-comment ownership, moderation and sitemap.')
}
test().catch(e=>{console.error(e);process.exit(1)})
