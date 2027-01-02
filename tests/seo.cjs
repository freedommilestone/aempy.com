// Test with mocked public content storage; no writes or production credentials.
const ts=require('typescript'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
let fail=false,ratingFailure=false
const ratingRows={'games/member-ratings-v1.json':{'grand-theft-auto-vi':{['a'.repeat(64)]:'up',['b'.repeat(64)]:'up',['c'.repeat(64)]:'down'}},'entertainment/member-ratings-v1.json':{'title-one-piece':{['d'.repeat(64)]:'up'}}}
const fixture=[
 {id:'DemoVideo01',title:'Guide <script>alert(1)</script> & "tips"',channel:'Demo & channel',game:'Elden Ring',category:'Guides',created:1798412522000,description:'A public walkthrough.',owner:'PRIVATE_OWNER_1',reports:[]},
 {id:'DemoArt0001',title:'Original indie guide',channel:'Demo & channel',game:'Elden Ring',category:'Articles',created:1798412522000,article:true,description:'Full article text '+('original guide '.repeat(100)),owner:'PRIVATE_OWNER_2',reports:[]},
 {id:'HiddenPost1',title:'Hidden flagged material',channel:'Hidden channel',game:'Elden Ring',category:'Guides',created:1798412522000,owner:'PRIVATE_OWNER_3',reports:['x','y','z']}
]
fixture.push({id:'LinkPost001',title:'Indie dev update on X',channel:'Demo creator',game:'Elden Ring',category:'Links',created:1798412522000,article:true,description:'Original commentary on the latest development update.',externalUrl:'https://x.com/example/status/123456',relatedUrl:'https://example.org/game',owner:'PRIVATE_LINK_OWNER',reports:[]})
const cache=new Map()
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file)
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 const out={};cache.set(file,out)
 const dependency=id=>{
  if(id==='server-only')return {}
  if(id==='@/lib/private-storage')return {get:async key=>{if(fail)throw Error('temporary');if(key in ratingRows){if(ratingFailure)throw Error('rating unavailable');return {stream:JSON.stringify(ratingRows[key]),blob:{etag:'test'}}};if(key==='community/creator-communities-v1.json')return {stream:JSON.stringify({communities:[{slug:'approved-community',review:'approved',archived:false,titleKey:'game:730',visibility:'public'},{slug:'private-party',review:'approved',archived:false,titleKey:'show:one-piece',visibility:'invite'},{slug:'pending-community',review:'pending',archived:false},{slug:'hidden-community',review:'hidden',archived:false},{slug:'archived-community',review:'approved',archived:true}]}),blob:{etag:'test'}};if(key==='moderation/post-reports.json'){const crypto=require('crypto'),decisions={};for(const p of [...fixture.slice(0,2),fixture[3]])decisions[p.id]={ageReview:{audience:'teen',version:crypto.createHash('sha256').update(JSON.stringify([p.id,p.created,p.title,p.description||'',p.game||'',p.category||'',p.tags||[],p.ai||null,!!p.article,!!p.short,...(p.externalUrl||p.relatedUrl?['links-v1',p.externalUrl||'',p.relatedUrl||'']:[])])).digest('hex')},history:[]};return {stream:JSON.stringify({reports:[],decisions}),blob:{etag:'test'}}};return key==='community/videos.json'?{stream:JSON.stringify(fixture)}:null}}
  if(id.startsWith('.')){const abs=path.resolve(path.dirname(file),id);if(abs.endsWith('.json'))return require(abs);return load(abs+'.ts')}
  return require(id)
 }
 new Function('require','exports',code)(dependency,out);return out
}
const feed=load('lib/gallery-feed.ts'),seo=load('lib/gallery-seo.ts')
const site='https://www.aempy.com'
async function test(){
 let r=await feed.galleryFeed({audience:'adult',kind:'home'}),html=await r.text()
 assert.equal(r.status,200)
 assert.ok(html.includes('<link rel="canonical" href="'+site+'/">'))
 assert.ok(html.includes('/watch/DemoVideo01'))
 assert.ok(html.includes('class="aempyPlayMark" aria-hidden="true"'))
 assert.ok(html.includes('aria-label="Play Guide &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;tips&quot;"'))
 assert.ok(html.includes('/articles/DemoArt0001'))
 assert.ok(html.includes('/channel/@Demo%20%26%20channel'))
 assert.ok(html.includes('application/ld+json'))
 for(const x of ['PRIVATE_OWNER','HiddenPost1','Hidden channel','<script>alert(1)</script>'])assert.ok(!html.includes(x),x)
 assert.ok(html.includes('Guide &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;tips&quot;'))
 r=await feed.galleryFeed({audience:'adult',kind:'watch',id:'DemoVideo01',origin:site});html=await r.text()
 assert.equal(r.status,200)
 assert.ok(html.includes('<iframe src="https://www.youtube-nocookie.com/embed/DemoVideo01?autoplay=1'))
 assert.ok(html.includes('A public walkthrough.'))
 assert.ok(html.includes('"@type":"VideoObject"'))
 assert.ok(!html.includes('"uploadDate"')) // Aempy's post date is not the original YouTube publication date.
 assert.ok(html.includes('og:image'))
 assert.ok(html.includes('href="'+site+'/watch/DemoVideo01"'))
 assert.ok(!html.includes('PRIVATE_OWNER'))
 r=await feed.galleryFeed({audience:'adult',kind:'article',id:'DemoArt0001'});html=await r.text()
 assert.equal(r.status,200)
 assert.ok(html.includes(fixture[1].description))
 assert.ok(html.includes('"@type":"Article"'))
 r=await feed.galleryFeed({audience:'guest',kind:'article',id:'LinkPost001'});html=await r.text()
 assert.equal(r.status,200);assert(html.includes('href="https://x.com/example/status/123456"'));assert(html.includes('href="https://example.org/game"'));assert(html.includes('rel="ugc nofollow noopener"'));assert(html.includes('"@type":"SocialMediaPosting"'));assert(!html.includes('youtube-nocookie.com/embed/LinkPost001'));assert(!html.includes('PRIVATE_LINK_OWNER'))
 fixture.push({...fixture[3],id:'LinkPost002',title:'Unreviewed link',externalUrl:'https://example.org/unreviewed-post'})
 r=await feed.galleryFeed({audience:'guest',kind:'article',id:'LinkPost002'});assert.equal(r.status,403);assert(!(await r.text()).includes('https://example.org/unreviewed-post'))
 r=await feed.galleryFeed({audience:'adult',kind:'article',id:'LinkPost002'});assert.equal(r.status,200);assert.equal(r.headers.get('x-robots-tag'),'noindex, follow')
 r=await feed.galleryFeed({audience:'adult',kind:'watch',id:'DemoArt0001'})
 assert.equal(r.status,308);assert.equal(r.headers.get('location'),site+'/articles/DemoArt0001')
 r=await feed.galleryFeed({audience:'adult',kind:'watch',id:'HiddenPost1'});html=await r.text()
 assert.equal(r.status,404)
 assert.equal(r.headers.get('x-robots-tag'),'noindex, follow')
 assert.ok(!html.includes('Hidden flagged material'))
 r=await feed.galleryFeed({audience:'adult',kind:'watch',id:'Unknown0001'});assert.equal(r.status,404)
 r=await feed.galleryFeed({audience:'adult',kind:'channel',id:'Demo & channel'});html=await r.text()
 assert.equal(r.status,200);assert.ok(html.includes('/watch/DemoVideo01'));assert.ok(html.includes('/articles/DemoArt0001'))
 r=await feed.galleryFeed({audience:'adult',kind:'channel',id:'No posts'});assert.equal(r.status,404)
 r=await feed.galleryFeed({audience:'adult',kind:'game',id:'1245620'});html=await r.text()
 assert.equal(r.status,200);assert.ok(html.includes('/watch/DemoVideo01'))
 // Both title hubs include verified totals and full-size controls in the
 // first HTML response; a store error is never represented as zero votes.
 for(const [kind,id,up,down,label] of [['game','grand-theft-auto-vi',2,1,'67% positive · 3 votes'],['media','one-piece',1,0,'100% positive · 1 vote'],['game','catan',0,0,'']]){
  const response=await feed.galleryFeed({kind,id,audience:'guest'}),markup=await response.text()
  assert.equal(response.status,200)
  assert.match(markup,/id="gameCommunityRating" aria-label="Community rating">/)
  assert.ok(markup.includes('data-rating-up="'+up+'" data-rating-down="'+down+'"'))
  assert.ok(markup.includes('aria-pressed="false" disabled'))
  assert.ok(!markup.includes('a'.repeat(64))&&!markup.includes('d'.repeat(64)))
  if(label)assert.ok(markup.includes(label))
  else assert.ok(!markup.includes('No votes yet')&&!markup.includes('class="gameRatingBar has-votes"'))
  fs.writeFileSync('/tmp/aempy-first-rating-'+id+'.html',markup)
 }
 ratingFailure=true
 const unavailable=await (await feed.galleryFeed({kind:'game',id:'grand-theft-auto-vi'})).text()
 assert.ok(unavailable.includes('id="gameCommunityRating" aria-label="Community rating" hidden'))
 assert.ok(!unavailable.includes('data-rating-up='))
 ratingFailure=false
 const catalog=load('lib/discover-catalog.ts'),games=catalog.discoverGames
 assert.equal(games.length,355);assert.equal(new Set(games.map(g=>String(g.id))).size,games.length)
 assert.equal(games.filter(g=>g.top).length,37);assert.equal(games.filter(g=>g.genre==='MMORPG').length,33)
 assert.equal(catalog.gameById('world-of-warcraft').tracked,false)
 assert.equal(games.filter(catalog.isMobileGame).length,67)
 assert.equal(games.filter(catalog.isGameBoyGame).length,51)
 assert.equal(games.filter(catalog.isTCG).length,24)
 assert.equal(games.filter(catalog.isTabletopGame).length,27);assert.equal(games.filter(catalog.isBoardGame).length,12)
 assert.equal(catalog.gameById('pokemon-tcg-pocket').id,'pokemon-tcg-pocket')
 assert.ok(catalog.isTCG(catalog.gameById('pokemon-tcg-pocket')))
 for(const g of games.filter(g=>catalog.isGameBoyGame(g)||catalog.isTabletopGame(g))){
  assert.ok(g.verifiedFacts&&g.description&&g.sourceUrls?.every(u=>u.startsWith('https://')))
  assert.equal(g.tracked,false)
 }
 r=await feed.galleryFeed({kind:'game',id:'one-piece-card-game'});html=await r.text()
 assert.equal(r.status,200);assert.ok(html.includes('"@type":"Game"'));assert.ok(!html.includes('"@type":"VideoGame"'))
 r=await feed.galleryFeed({kind:'game',id:'catan'});html=await r.text()
 assert.equal(r.status,200);assert.ok(html.includes('"@type":"Game"'));assert.ok(!html.includes('"@type":"VideoGame"'));assert.ok(html.includes('CATAN Studio'))
 r=await feed.galleryFeed({kind:'game',id:'pokemon-emerald'});html=await r.text()
 assert.equal(r.status,200);assert.ok(html.includes('"@type":"VideoGame"'))

 assert.equal(games.filter(g=>g.mobileStores?.appStore&&g.mobileStores?.googlePlay).length,55)
 assert.equal(catalog.gameById('413150').mobileStores.appStore.includes('id1406710800'),true)
 assert.equal(games.filter(g=>g.name==='Stardew Valley').length,1)
 assert.ok(catalog.gameById('black-desert-mobile').sourceUrls.every(u=>u.startsWith('https://')))
 r=await feed.galleryFeed({audience:'adult',kind:'game',id:'world-of-warcraft'});assert.equal(r.status,200);assert.equal(r.headers.get('x-robots-tag'),null)
 r=await feed.galleryFeed({audience:'adult',kind:'game',id:'world-of-warcraft-classic'});assert.equal(r.status,200);assert.ok(r.headers.get('x-robots-tag').includes('noindex'))
 fixture.push({id:'WowVideo001',title:'Raid walkthrough',channel:'MMO guide',game:'WoW',category:'Guides',created:1798412522000,owner:'private',reports:[]})
 r=await feed.galleryFeed({audience:'adult',kind:'game',id:'world-of-warcraft'});html=await r.text();assert.equal(r.status,200);assert.equal(r.headers.get('x-robots-tag'),null);assert.ok(html.includes('/watch/WowVideo001'))
 const map=load('app/sitemap.xml/route.ts')
 r=await map.GET();html=await r.text()
 assert.ok(html.includes(site+'/articles/LinkPost001</loc>'));assert.ok(!html.includes(site+'/articles/LinkPost002</loc>'));assert.ok(!html.includes('<video:player_loc>https://www.youtube-nocookie.com/embed/LinkPost001'));assert.ok(html.includes(site+'/communities</loc>'));assert.ok(html.includes(site+'/communities/approved-community</loc>'));assert.ok(html.includes(site+'/communities/title/game%3A730</loc>'));assert.ok(!html.includes(site+'/communities/private-party</loc>'));assert.ok(!html.includes(site+'/communities/title/show%3Aone-piece</loc>'));for(const name of ['pending-community','hidden-community','archived-community','create','api'])assert.ok(!html.includes(site+'/communities/'+name+'</loc>'));assert.ok(html.includes(site+'/why-aempy</loc>'));assert.ok(html.includes('<video:video>'));assert.ok(html.includes(site+'/watch/DemoVideo01'));assert.ok(html.includes(site+'/articles/DemoArt0001'));assert.ok(html.includes(site+'/game/world-of-warcraft'));assert.ok(!html.includes(site+'/game/world-of-warcraft-classic</loc>'));assert.ok(!html.includes('HiddenPost1'));assert.ok(!html.includes('/account'));assert.ok(!html.includes('PRIVATE_OWNER'))
 // The former directory route keeps legacy bookmarks and campaigns, but never
 // appears in canonical discovery/navigation or sitemap links.
 assert.ok(html.includes(site+'/discover</loc>'))
 assert.ok(!html.includes(site+'/games</loc>'))
 for(const sub of ['mobile','console','crypto','gameboy','tcg','board-games'])assert.ok(html.includes(site+'/games/'+sub+'</loc>'))
 const legacy=load('app/games/route.ts')
 for(const query of ['', '?q=Elden%20Ring&category=all&view=charts', '?category=saved&tag=a%26b&tag=c']){
  const redirected=await legacy.GET(new Request(site+'/games'+query))
  assert.equal(redirected.status,308)
  assert.equal(redirected.headers.get('location'),'/discover'+query)
 }
 const llms=await (await load('app/llms.txt/route.ts').GET()).text()
 assert.ok(llms.includes('('+site+'/discover)'));assert.ok(!llms.includes('('+site+'/games)'));assert.ok(llms.includes('('+site+'/games/directory.json)'))
 const robots=load('app/robots.txt/route.ts')
 assert.ok((await (await robots.GET()).text()).includes('Sitemap: '+site+'/sitemap.xml'))
 fail=true
 assert.equal((await feed.galleryFeed({audience:'adult',kind:'watch',id:'Unknown0001'})).status,503)
 assert.equal((await feed.galleryFeed({audience:'adult',kind:'watch',id:'E3Huy2cdih0'})).status,200)
 for(const [url,info] of Object.entries(seo.publicPages)){
  const output=seo.publicPage('<html><meta name="description" content="old"><title>old</title></html>',url)
  assert.ok(output.includes(info.title.replaceAll('&','&amp;')))
  assert.equal((output.match(/name="description"/g)||[]).length,1)
 }
 console.log('SEO route tests passed: visible content, canonical links, video/article schema, no private fields, 404/503, sitemap, robots and escaping.')
}
test().catch(err=>{console.error(err);process.exit(1)})
