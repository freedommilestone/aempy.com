// Synthetic catalog, no production writes: title listings prioritize genuine
// creator videos and keep age-restricted entries away from guest markup.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const cache=new Map(),id='spirited-away'
const make=(id,title,created,more={})=>({id,title,channel:'Fixture creator',created,game:'Spirited Away',category:'Reviews',mediaTitleId:'spirited-away',ageSuitable:true,...more})
const posts=[make('Media001001','Top anime video',1),make('Media001002','Recent anime video',10),make('Media001003','Popular article',5,{article:true}),make('Media001004','Editorial video',4,{art:'/gallery/fixture.jpg'}),make('Media001005','Restricted title preview',20,{ageSuitable:false}),make('Media001006','Other game',21,{mediaTitleId:undefined}),make('Media001007','A different title',23,{mediaTitleId:'one-piece'})]
const activity={reactions:{'Media001001-1':{liked:['a','b','c'],videos:['private-user-id']},'Media001003-5':{liked:Array.from({length:30},(_,i)=>'reader'+i)},'Media001005-20':{liked:Array.from({length:40},(_,i)=>'reader'+i)}}}
function load(f){f=path.resolve(f);if(cache.has(f))return cache.get(f);const out={},code=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;cache.set(f,out);new Function('require','exports',code)(name=>{
 if(name==='@/lib/private-storage')return {get:async k=>({stream:JSON.stringify(k==='community/reposts.json'?activity:{})})}
 if(name==='server-only')return {}
 if(name.endsWith('/gallery-feed'))return {galleryFeed:()=>{throw Error('Title detail routes are outside this directory test')}}
 if(name.endsWith('/gallery-posts'))return {readPublicCatalog:async()=>({posts,community:posts.filter(p=>!p.art),available:true}),postPath:p=>(p.article?'/articles/':'/watch/')+p.id,thumb:p=>'https://i.ytimg.com/vi/'+p.id+'/hqdefault.jpg'}
 if(name.endsWith('/repost-discovery'))return {repostKey:p=>p.id+'-'+p.created}
 if(name.startsWith('.')){const abs=path.resolve(path.dirname(f),name);return abs.endsWith('.json')?require(abs):load(abs+'.ts')}
 return require(name)
},out);return out}
;(async()=>{
 const {mediaDirectoryPage}=load('lib/media-directory-page.ts')
 const guest=await mediaDirectoryPage('all','guest'),html=await guest.text()
 assert.ok(!html.includes('<summary>Directory information</summary>'));assert.ok(html.includes('class="discoverSubmitSection"'));assert.ok(html.includes('media-directory.css?v=watch-clean-20270101'))
 assert.equal(guest.headers.get('cache-control'),'private, no-store')
 assert.match(html,/<h1 class="discoverPageTitle">Discover<\/h1>/)
 assert.ok(!html.includes('class="mediaCreatorCount"'));assert.ok(html.includes('Anime film · 2001 · Fantasy'))
 assert.equal((html.match(/data-media-card /g)||[]).length,87)
 assert.equal((html.match(/data-sample-placement="true"/g)||[]).length,4)
 assert.equal((html.match(/Sample placement · Not paid/g)||[]).length,4)
 assert.ok(html.includes('id="featuredTitlesRail"')&&html.includes('id="sponsoredTitlesRail"'))
 assert.ok(html.includes('href="/watch/Media001001"'))
 assert.ok(!html.includes('href="/watch/Media001002"')&&!html.includes('href="/articles/Media001003"')&&!html.includes('href="/watch/Media001004"')&&!html.includes('Restricted title preview')&&!html.includes('private-user-id'))
 assert.ok(html.includes('data-show-viewers="show:spirited-away" hidden'))
 assert.ok(html.includes('readOnly:true'))
 const adult=await(await mediaDirectoryPage('all','adult')).text()
 assert.ok(adult.includes('href="/watch/Media001005"'))
 fs.writeFileSync('/tmp/aempy-watch-fixture.html',html)
 console.log('Entertainment directory passed: genuine top video, article and curated exclusion, age-safe data, private no-store, canonical title list and hidden social preview.')
})().catch(e=>{console.error(e);process.exitCode=1})
