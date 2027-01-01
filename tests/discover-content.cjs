// Render actual server HTML with synthetic data only. No production storage,
// publishing, or reactions are written.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const cache=new Map()
const post=(id,title,game,created,more={})=>({id,title,game,created,channel:'Fixture Creator',category:'Gameplay',ageSuitable:true,...more})
const posts=[
 post('TopVideo001','Top community boss guide','Elden Ring',1),
 post('NewVideo001','New community video','Elden Ring',10),
 post('GameClip001','Community build review','Elden Ring',5,{article:true,category:'Articles'}),
 post('Curated0001','Featured trailer','Elden Ring',20,{art:'/gallery/fixture.jpg'}),
 post('Adult000001','Private age-restricted example','Elden Ring',30,{ageSuitable:false}),
 post('Other000001','Another game video','Stardew Valley',8),
 post('Anime000001','Entertainment not a game','Elden Ring',21,{mediaTitleId:'anime'}),
]
const activity={reactions:{'TopVideo001-1':{liked:['fan1','fan2','fan3','fan1'],videos:['secret_saver']},'NewVideo001-10':{liked:['fan1']},'Curated0001':{liked:Array.from({length:100},(_,i)=>'fan'+i)}},shares:[{id:'TopVideo001',key:'TopVideo001-1',player:'private_player'},{id:'TopVideo001',key:'TopVideo001-1',player:'private_player'},{id:'Other000001',key:'NewVideo001-10',player:'mismatch'}]}
const views={TopVideo001:['browser1'],NewVideo001:['browser2','browser3']}
function load(f){
 f=path.resolve(f);if(cache.has(f))return cache.get(f)
 const out={},code=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 cache.set(f,out)
 new Function('require','exports',code)(name=>{
  if(name==='@/lib/private-storage')return {get:async k=>({stream:JSON.stringify(k==='community/reposts.json'?activity:views)})}
  if(name==='server-only')return {}
  if(name.endsWith('/gallery-posts'))return {readPublicCatalog:async()=>({posts,community:posts.filter(p=>!p.art),available:true}),postPath:p=>(p.article?'/articles/':'/watch/')+p.id,thumb:p=>p.art||'https://i.ytimg.com/vi/'+p.id+'/hqdefault.jpg'}
  if(name.endsWith('/game-directory'))return {readDirectory:async()=>({games:load('lib/discover-catalog.ts').discoverGames,available:true})}
  if(name.startsWith('.')){const abs=path.resolve(path.dirname(f),name);return abs.endsWith('.json')?require(abs):load(abs+'.ts')}
  return require(name)
 },out);return out
}
;(async()=>{
 const {discoverGames}=load('lib/discover-catalog.ts'),{discoverContent,readDiscoverEngagement,rankGameHubPosts,recentGamePosts}=load('lib/discover-content.ts')
 const engagement=await readDiscoverEngagement()
 const gamePosts=posts.filter(p=>p.game==='Elden Ring'&&p.ageSuitable&&!p.mediaTitleId)
 assert.deepEqual(rankGameHubPosts(gamePosts,engagement.activity,engagement.views).map(p=>p.id),['TopVideo001','NewVideo001','GameClip001','Curated0001'])
 assert.deepEqual(recentGamePosts(gamePosts).map(p=>p.id),['Curated0001','NewVideo001','GameClip001','TopVideo001'])
 assert.deepEqual(rankGameHubPosts(gamePosts,{},{}).map(p=>p.id),['NewVideo001','GameClip001','TopVideo001','Curated0001'])
 const rows=discoverContent(discoverGames,posts,'guest',engagement.activity,engagement.views)
 const elden=rows.find(r=>r.previews.some(p=>p.id==='TopVideo001'))
 assert.equal(elden.userPostCount,3);assert.deepEqual(elden.previews.map(p=>p.id),['TopVideo001','NewVideo001','GameClip001'])
 assert.equal(elden.topVideo.id,'TopVideo001');assert.equal(elden.topVideo.popular,true)
 const prolificArticles=[1,2,3,4].map(i=>post('ArticleOnly'+i,'Popular article '+i,'Elden Ring',40+i,{article:true}))
 const articleReactions=Object.fromEntries(prolificArticles.map(p=>[p.id+'-'+p.created,{liked:Array.from({length:100},(_,i)=>'reader'+i)}]))
 const articleHeavy=discoverContent(discoverGames,[...posts,...prolificArticles],'guest',{...activity,reactions:{...activity.reactions,...articleReactions}},views).find(g=>g.id==='1245620')
 assert.equal(articleHeavy.topVideo.id,'TopVideo001');assert.ok(articleHeavy.previews.every(p=>p.kind==='article'))
 const onlyEditorial=discoverContent(discoverGames,posts.filter(p=>p.art),'guest',activity,views).find(g=>g.id==='1245620')
 assert.equal(onlyEditorial.topVideo,null)
 const short=post('Short000001','Popular Short','Elden Ring',50,{short:true})
 const shortRows=discoverContent(discoverGames,[...posts,short],'guest',{...activity,reactions:{...activity.reactions,[short.id+'-50']:{liked:Array.from({length:20},(_,i)=>'viewer'+i)}}},views)
 assert.equal(shortRows.find(g=>g.id==='1245620').topVideo.id,short.id)
 assert.equal(shortRows.find(g=>g.id==='1245620').topVideo.kind,'short')
 const {renderDiscover}=load('lib/discover-page.ts')
 const guest=await renderDiscover('all','guest'),html=await guest.text()
 assert.equal(guest.headers.get('cache-control'),'private, no-store')
 assert.ok(!html.includes('Data sources &amp; Steam charts'));assert.ok(!html.includes('id="steamTools"'));assert.ok(html.includes('class="discoverSubmitCard"'))
 const chartsHtml=await (await renderDiscover('all','guest',false,true)).text();assert.ok(chartsHtml.includes('id="steamTools"'));assert.ok(chartsHtml.includes('id="rows"><tr>'))
 const mobileHtml=await (await renderDiscover('mobile','guest')).text();assert.ok(mobileHtml.includes('id="directorySources"'));assert.ok(!mobileHtml.includes('id="steamTools"'))
 const data=JSON.parse(html.match(/id="discoverSnapshot" type="application\/json">([\s\S]*?)<\/script>/)[1])
 assert.equal(data.games[0].name,'Elden Ring');assert.equal(data.games[0].postCount,4)
 assert.ok(!html.includes('discoverFact-posts'));assert.ok(data.games.every(g=>g.decision.facts.every(f=>f.kind!=='posts')))
 assert.equal(data.games[0].topVideo.id,'TopVideo001');assert.equal(data.games[0].topVideo.popular,true);assert.equal(data.games.find(g=>g.name==='Stardew Valley').topVideo.popular,false)
 assert.ok(html.includes('href="/watch/TopVideo001"'));assert.ok(!html.includes('href="/articles/GameClip001"'));assert.ok(!html.includes('href="/watch/NewVideo001"'));assert.ok(!html.includes('class="discoverPostPreview discoverSampleSlide"'))
 assert.ok(!html.includes('Private age-restricted example'));assert.ok(!html.includes('secret_saver'));assert.ok(!html.includes('private_player'));assert.ok(!html.includes('class="discoverDescription"'));assert.ok(!html.includes('discoverFact-change'))
 const adult=await renderDiscover('all','adult'),adultHtml=await adult.text()
 assert.equal(adult.headers.get('cache-control'),'private, no-store')
 assert.ok(adultHtml.includes('Private age-restricted example')||JSON.parse(adultHtml.match(/id="discoverSnapshot" type="application\/json">([\s\S]*?)<\/script>/)[1]).games[0].postCount===5)
 fs.writeFileSync('/tmp/aempy-discover-content-fixture.html',html)
 console.log('Discover content passed: user content first, genuine engagement ranking, moderated audience-safe previews/counts, private identifiers omitted, no technical fact boxes, public game links preserved.')
})().catch(e=>{console.error(e);process.exitCode=1})
