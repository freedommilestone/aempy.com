// Mock all private storage and identity; never writes production data.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
let admin=false,member=null,version=0
const db=new Map(),modules=new Map()
const blob={
 get:async key=>db.has(key)?{stream:db.get(key).value,blob:{etag:db.get(key).etag}}:null,
 put:async(key,value,options)=>{
  assert.equal(options.access,'private')
  const previous=db.get(key)
  if(previous&&(!options.allowOverwrite||options.ifMatch!==previous.etag))throw Error('conflict')
  db.set(key,{value,etag:String(++version)})
 }
}
function load(file){
 file=path.resolve(file);if(modules.has(file))return modules.get(file)
 const output={},code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 modules.set(file,output)
 new Function('require','exports',code)(id=>{
  if(id.endsWith('/age-session'))return {adultMember:async()=>!!member,readAudience:()=> 'adult'}
  if(id==='@/lib/private-storage')return blob
  if(id==='server-only')return {}
  if(id.endsWith('/member'))return {verifiedMember:async()=>member}
  if(id.endsWith('/studio-auth'))return {hasStudioSession:async()=>admin,loginConfigured:()=>true}
  if(id.startsWith('.')){const abs=path.resolve(path.dirname(file),id);return abs.endsWith('.json')?require(abs):load(abs+'.ts')}
  return require(id)
 },output);return output
}
const api=load('app/game-submissions/route.ts'),studio=load('app/studio/game-submissions/route.ts'),directory=load('lib/game-directory.ts'),feed=load('lib/gallery-feed.ts'),catalog=load('app/games/directory.json/route.ts'),sitemap=load('app/sitemap.xml/route.ts')
const input={name:'Example & Friends',developer:'Example Studio',description:'A community submitted example adventure with cooperative exploration and a detailed crafting system for players to discover.',official:'https://example.com/game?tracking=1#x',genre:'Adventure',platforms:['Windows','Web browser','Nintendo Switch 2'],blockchain:true,price:'free',releaseStatus:'Released'}
const base='https://www.aempy.com'
const req=(body=input,origin=base)=>new Request(base+'/game-submissions',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)})
const review=(id,status)=>studio.POST(new Request(base+'/studio/game-submissions',{method:'POST',headers:{origin:base},body:new URLSearchParams({id,status})}))
async function test(){
 assert.equal((await api.POST(req())).status,403)
 assert.equal((await studio.GET()).status,303)
 member={id:'private-user-one'}
 assert.equal((await api.POST(req(input,'https://unrelated.test'))).status,403)
 assert.equal((await api.POST(req({...input,official:'javascript:alert(1)'}))).status,400)
 assert.equal((await api.POST(req({...input,official:'https://127.0.0.1'}))).status,400)
 assert.equal((await api.POST(req({...input,description:'<script>alert(1)</script>'+input.description}))).status,400)
 assert.equal((await api.POST(req({...input,name:'WoW'}))).status,409)
 assert.equal((await api.POST(req({...input,name:'OPTCG'}))).status,409)
 assert.ok(directory.validateGameSubmission({...input,genre:'Trading Card Game',platforms:['Tabletop']}))
 assert.ok(directory.validateGameSubmission({...input,genre:'Board Game',platforms:['Tabletop']}))
 assert.equal((await api.POST(req({...input,name:'The Settlers of Catan'}))).status,409)
 assert.ok(directory.validateGameSubmission({...input,platforms:['Game Boy Advance']}))
 assert.equal((await api.POST(req({...input,blockchain:'yes'}))).status,400)
 const response=await api.POST(req());assert.equal(response.status,201)
 const {id,status}=await response.json();assert.equal(status,'pending')
 const gameId='community-'+id
 assert.equal((await api.POST(req())).status,409)
 assert.equal((await directory.readDirectory()).games.length,355)
 assert.equal((await feed.galleryFeed({kind:'game',id:gameId})).status,404)
 assert.ok(!(await(await sitemap.GET()).text()).includes(gameId))
 assert.equal((await review(id,'approved')).status,403)
 let mine=await(await api.GET(new Request(base+'/game-submissions'))).json()
 assert.equal(mine.submissions[0].status,'pending');assert.ok(!JSON.stringify(mine).includes('owner'))
 member={id:'private-user-two'};mine=await(await api.GET(new Request(base+'/game-submissions'))).json();assert.equal(mine.submissions.length,0)
 admin=true;const adminHtml=await(await studio.GET()).text()
 assert.ok(adminHtml.includes('Example &amp; Friends'));assert.ok(adminHtml.includes('Blockchain / NFT features (verify)'));assert.ok(!adminHtml.includes('private-user-one'));assert.ok(!adminHtml.includes('tracking=1'))
 assert.equal((await review(id,'approved')).status,303)
 let data=await(await catalog.GET()).json()
 assert.equal(data.count,356);const game=data.games.find(g=>g.id===gameId)
 assert.equal(game.officialUrl,'https://example.com/game');assert.equal(game.blockchain,true);assert.ok(game.platforms.includes('Nintendo Switch 2'));assert.equal(game.developer,input.developer)
 assert.ok(!JSON.stringify(data).includes('private-user'));assert.ok(!('owner' in game))
 let page=await feed.galleryFeed({kind:'game',id:gameId})
 assert.equal(page.status,200);assert.equal(page.headers.get('x-robots-tag'),null)
 let html=await page.text()
 assert.ok(html.includes('Example &amp; Friends'));assert.ok(html.includes('"@type":"VideoGame"'));assert.ok(html.includes(input.description));assert.ok(html.includes('Reviewed community submission'))
 assert.ok((await(await sitemap.GET()).text()).includes(base+'/game/'+gameId+'</loc>'))
 member={id:'private-user-one'};mine=await(await api.GET(new Request(base+'/game-submissions'))).json();assert.equal(mine.submissions[0].url,'/game/'+gameId)
 assert.equal((await review(id,'rejected')).status,303)
 assert.equal((await feed.galleryFeed({kind:'game',id:gameId})).status,404)
 assert.ok(!(await(await sitemap.GET()).text()).includes(gameId))
 data=await(await catalog.GET()).json();assert.equal(data.count,355)
 for(const name of ['Other Game One','Other Game Two'])assert.equal((await api.POST(req({...input,name}))).status,201)
 assert.equal((await api.POST(req({...input,name:'Other Game Three'}))).status,429)
 // If a later curated addition duplicates a community title, retain one canonical page.
 const merged=directory.mergeDirectory([{...input,name:'World of Warcraft',id:'12345678-1234-1234-1234-123456789012',status:'approved',updated:Date.now()}])
 assert.equal(merged.games.length,355);assert.equal(merged.redirects['community-12345678-1234-1234-1234-123456789012'],'world-of-warcraft')
 console.log('Game directory tests passed: auth, validation, duplicate/rate limits, private pending queue, moderation, owner-only status, public schema/sitemap and removal.')
}
test().catch(e=>{console.error(e);process.exit(1)})
