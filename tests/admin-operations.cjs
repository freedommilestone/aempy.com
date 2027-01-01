const ts=require('typescript'),assert=require('node:assert/strict'),fs=require('fs')
let authorized=false,reads=0
const now=Date.now(),mock={
 'server-only':{},'../../lib/studio-auth':{hasStudioSession:async()=>authorized},'../../../lib/studio-auth':{hasStudioSession:async()=>authorized},
 './post-moderation':{readModeration:async()=>{reads++;return {state:{reports:[{id:'report1',postId:'abcdefghijk',reason:'threats',created:now,status:'new',details:'PRIVATE REPORT TEXT'}],decisions:{}}}},readModerationPosts:async()=>[{id:'abcdefghijk',ageVersion:'a',legacyReports:0}],urgentReport:()=>true,reportReasons:{threats:'Safety concern'},hiddenPost:()=>false},
 './support':{readTickets:async()=>({tickets:[{id:'ticket1',created:now,topic:'privacy',status:'new',email:'private@fixture.test',details:'PRIVATE TICKET TEXT'}]}),supportTopics:{privacy:'Privacy request'}},
 './communities':{readCommunities:async()=>({state:{communities:[{slug:'private-party',visibility:'invite',review:'pending',reports:[]},{slug:'public-party',visibility:'public',review:'pending',reports:[],created:now}]}})},
 './game-directory':{readGameSubmissions:async()=>({rows:[]})},'./saved-collections':{readSavedCollections:async()=>({state:{collections:[{id:'secret-collection',status:'private'},{id:'public-collection',status:'pending',updated:now}]}})},
 './private-storage':{storageMode:()=> 'supabase-fresh',list:async()=>({blobs:[],hasMore:true})},'./gallery-posts':{readPublicCatalog:async()=>({available:true,moderationAvailable:true,posts:[]})},'./public-comments':{searchThreadKey:()=>null},
 './paid-comments':{},'./comment-search-policy':{},
 './supabase-private-storage':{storageClient:()=>{throw Error('outage')},documentTables:[]},'./boosts':{enabled:()=>false,gameEnabled:()=>false,adminDelivery:async()=>({campaigns:1,active:1,delivered:15,grossCents:200,partial:false})},
 './advertiser-campaigns':{readAdReviews:async()=>({rows:[]})},'./placement-auctions':{auctionWork:async()=>[{id:'practice-offer',label:'Auction creative review',timestamp:now,href:'/admin/auctions'}]}
}
function load(file){const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;const exp={};new Function('require','exports',code)(id=>mock[id]||require(id),exp);return exp}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
mock['./gallery-seo']=mock['../../lib/gallery-seo']={htmlEscape:esc}
mock['../../lib/admin-pages']=mock['../../../lib/admin-pages']=load('lib/admin-pages.ts')
mock['../../lib/admin-operations']=mock['../../../lib/admin-operations']=load('lib/admin-operations.ts')
const html=load('app/admin/route.ts'),api=load('app/admin/api/route.ts')
async function test(){
 const req=(suffix='')=>new Request('https://www.aempy.com/admin/api'+suffix)
 assert.equal((await html.GET()).status,303)
 assert.equal((await api.GET(req())).status,401)
 assert.equal(reads,0)
 authorized=true
 const answer=await html.GET()
 assert.equal(answer.status,200);assert.match(answer.headers.get('Cache-Control'),/no-store/);assert.match(answer.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/)
 const body=await answer.text();assert.match(body,/Admin dashboard/);assert.match(body,/Safety concern/);assert.match(body,/Advertiser reviews/)
 const result=await (await api.GET(req())).json();assert.equal(result.version,1)
 assert.equal(result.work.find(x=>x.key==='posts').count,1)
 assert.equal(result.work.find(x=>x.key==='communities').count,1)
 assert.equal(result.work.find(x=>x.key==='collections').count,1)
 assert.equal(result.work.find(x=>x.key==='auctions').count,1)
 assert.equal(result.work.find(x=>x.key==='comments').partial,true)
 assert.equal(result.platform.profiles,null)
 assert.equal(result.platform.advertising.grossCents,200)
 const serialized=JSON.stringify(result)+body
 for(const secret of ['PRIVATE REPORT TEXT','PRIVATE TICKET TEXT','private@fixture.test','private-party','secret-collection'])assert.ok(!serialized.includes(secret))
 assert.equal((await api.GET(req('?queue=__proto__'))).status,400)
 assert.equal((await api.GET(req('?queue=posts&offset=-1'))).status,400)
 assert.equal((await(await api.GET(req('?queue=posts'))).json()).cases.length,1)
 assert.equal((await(await api.GET(req('?queue=posts&offset=30'))).json()).cases.length,0)
 console.log('Admin: authentication before data reads, priority/queue summaries, bounded results, private fields excluded, unavailable data and no-cache verified.')
}
test().catch(e=>{console.error(e);process.exit(1)})
