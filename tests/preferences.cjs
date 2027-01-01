const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),vm=require('vm')
const db=new Map(),modules=new Map()
let actor='adult',version=0
const games=[{id:'1',name:'Cozy Farm',genre:'Simulation',genres:['Simulation'],aliases:['cozyfarm','farm'],art:null,top:true},{id:'2',name:'Battle Game',genre:'FPS',genres:['FPS'],aliases:['battlegame','battle'],art:null,top:true},{id:'3',name:'Open RPG',genre:'RPG',genres:['RPG'],aliases:['openrpg'],art:null,top:false}]
const posts=[{id:'SafeVideo01',channel:'Cozy Creator',title:'Cozy',game:'Cozy Farm',category:'Gameplay',created:100,ageSuitable:true},{id:'AdultVideo1',channel:'Battle Creator',title:'Battle',game:'Battle Game',category:'Gameplay',created:101,ageSuitable:false},{id:'Anime000001',channel:'AI Creator',title:'Anime',game:'AI Entertainment',category:'Anime',created:102,ageSuitable:false,ai:{type:'anime',seriesId:'series'}}]
const blob={get:async k=>db.has(k)?{stream:db.get(k).body,blob:{etag:db.get(k).etag}}:null,put:async(k,v,opts)=>{assert.equal(opts.access,'private');const old=db.get(k);if(old&&old.etag!==opts.ifMatch)throw Error('stale');db.set(k,{body:v,etag:String(++version)})}}
const client={from(name){assert.equal(name,'aempy_birthdays');return {select(){return this},eq(){return this},maybeSingle:async()=>({data:{birth_date:actor==='teen'?'2011-01-01':'1990-01-01'}})}},auth:{getUser:async()=>({data:{user:actor?{id:actor}:null}})}}
function load(file){file=path.resolve(file);if(modules.has(file))return modules.get(file)
 const out={};modules.set(file,out);new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>{
  if(name==='@/lib/private-storage')return blob
  if(name==='server-only')return {}
  if(name==='@supabase/supabase-js')return {createClient:()=>client}
  if(name==='next/headers')return {cookies:async()=>({get:()=>undefined,set(){}})}
  if(name.endsWith('/member'))return {memberContext:async()=>actor?{user:{id:actor},client}:null}
  if(name.endsWith('/age-session'))return {memberAudience:async()=>actor==='teen'?'teen':actor?'adult':'guest'}
  if(name.endsWith('/studio-auth'))return {hasStudioSession:async()=>false}
  if(name.endsWith('/game-directory'))return {readDirectory:async()=>({games,available:true})}
  if(name.endsWith('/gallery-posts'))return {readPublicCatalog:async()=>({posts,available:true})}
  if(name.startsWith('.')){const f=path.resolve(path.dirname(file),name);return f.endsWith('.json')?require(f):load(f+'.ts')}
  return require(name)
 },out);return out
}
const api=load('app/preferences/route.ts'),sub=load('app/subscriptions/route.ts'),model=load('lib/preferences.ts')
const base='https://www.aempy.com',req=(endpoint,data,origin=base)=>new Request(base+endpoint,{method:data?'POST':'GET',headers:{origin,'content-type':'application/json',...(actor?{authorization:'Bearer mock'}:{})},...(data?{body:JSON.stringify(data)}:{})})
const get=async()=>await(await api.GET(req('/preferences?options=1'))).json()
const batch=names=>sub.POST(req('/subscriptions',{action:'followMany',names}))
;(async()=>{
 actor=null;assert.equal((await api.GET(req('/preferences'))).status,401);assert.equal((await batch(['Cozy Creator'])).status,401)
 actor='adult';let data=await get();assert.equal(data.preferences.completed,false);assert.equal(data.games.length,3);assert.equal(data.creators.length,3);assert.ok(data.topics.some(t=>t.id==='gameboy'));assert.ok(data.topics.some(t=>t.id==='tcg'));assert.ok(data.topics.some(t=>t.id==='board-games'));assert.ok(data.topics.some(t=>t.id==='anime'));assert.ok(data.topics.some(t=>t.id==='movies'))
 assert.equal((await api.POST(req('/preferences',{topics:['fake'],games:[],completed:true}))).status,400)
 assert.equal((await api.POST(req('/preferences',{topics:[],games:['nonexistent'],completed:true}))).status,400)
 assert.equal((await api.POST(req('/preferences',{topics:[],games:[],completed:true},'https://evil.test'))).status,403)
 assert.equal((await batch(['No such creator'])).status,409)
 let response=await batch(['Cozy Creator','Battle Creator','Cozy Creator']);assert.equal(response.status,200)
 let subs=await response.json();assert.equal(subs.channels.find(x=>x.channel==='Cozy Creator').count,1);assert.equal(subs.channels.find(x=>x.channel==='Cozy Creator').following,true)
 response=await batch(['Cozy Creator']);assert.equal((await response.json()).channels.find(x=>x.channel==='Cozy Creator').count,1)
 response=await api.POST(req('/preferences',{topics:['ai-anime','sim'],games:['2'],completed:true,user_id:'teen'}));assert.equal(response.status,200)
 const saved=await response.json();assert.ok(saved.signals.exact.includes('battle'));assert.ok(saved.signals.related.includes('farm'));assert.ok(saved.signals.ai.includes('anime'))
 assert.equal((await get()).preferences.completed,true)
 assert.ok(!JSON.stringify(saved).includes('1990-01-01'))
 actor='teen';data=await get();assert.equal(data.preferences.completed,false);assert.deepEqual(data.games.map(g=>g.id),['1']);assert.deepEqual(data.creators.map(c=>c.channel),['Cozy Creator'])
 assert.equal((await batch(['Battle Creator'])).status,409);assert.equal((await api.POST(req('/preferences',{topics:[],games:['2'],completed:true}))).status,400)
 assert.equal((await api.POST(req('/preferences',{skip:true}))).status,200);assert.equal((await get()).preferences.completed,true)
 const view=await(await sub.POST(req('/subscriptions',{action:'read'}))).json()
 assert.equal(view.channels.find(c=>c.channel==='Cozy Creator').following,false)
 actor='adult';assert.deepEqual((await get()).preferences.games,['2'])
 assert.equal((await api.POST(req('/preferences',{skip:true}))).status,200);assert.deepEqual((await get()).preferences.games,['2'])
 const catalog=load('lib/discover-catalog.ts')
 const allInterests=model.parsePreferences({topics:['gameboy','tcg'],games:['pokemon-emerald','one-piece-card-game'],completed:true})
 assert.ok(allInterests)
 const expansion=model.preferenceSignals(allInterests,catalog.discoverGames)
 for(const key of ['pokemonemerald','onepiececardgame','pokemontcgpocket','supermarioland'])assert.ok(expansion.related.includes(key),key)
 assert.ok(expansion.exact.includes('pokemonemerald')&&expansion.exact.includes('onepiececardgame'))
 assert.ok(!expansion.related.includes('worldofwarcraft'))
 const boardSignals=model.preferenceSignals({topics:['board-games'],games:['catan'],completed:true},catalog.discoverGames)
 assert.ok(boardSignals.exact.includes('catan')&&boardSignals.related.includes('chess')&&boardSignals.related.includes('tickettoride'))
 assert.ok(!boardSignals.related.includes('onepiececardgame'))
 const filmSignals=model.preferenceSignals({topics:['anime','movies'],games:[],completed:true},catalog.discoverGames)
 assert.ok(filmSignals.media.includes('one-piece')&&filmSignals.media.includes('dune-part-two')&&filmSignals.media.includes('spirited-away'))
 const context={window:{}};vm.createContext(context);vm.runInContext(fs.readFileSync('public/gallery/interest-rank.js','utf8'),context)
 const signals=context.window.aempyInterestSignals(saved.signals),score=v=>context.window.aempyInterestScore(v,signals)
 assert.ok(score(posts[1])>score(posts[0]));assert.ok(score(posts[2])>0);assert.equal(score({game:'Other',category:'Other'}),0)
 assert.ok(context.window.aempyInterestScore({mediaTitleId:'one-piece'},context.window.aempyInterestSignals(filmSignals))>0)
 assert.equal(context.window.aempyInterestScore({game:'One Piece'},context.window.aempyInterestSignals(filmSignals)),0)
 console.log('Preferences passed: authenticated private persistence, skip, exact games/genres/AI ranking, real age-eligible suggestions, batch follow uniqueness, account isolation and rejection of invalid creators.')
})().catch(e=>{console.error(e);process.exitCode=1})
