// All identity, age, catalog and private storage are mocked. No live votes.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const db=new Map(),modules=new Map()
let version=0,available=true
const blob={
 get:async(k,o)=>{assert.equal(o.access,'private');const row=db.get(k);return row?{stream:row.body,blob:{etag:row.etag}}:null},
 put:async(k,body,o)=>{assert.equal(o.access,'private');const row=db.get(k);if(row&&(!o.allowOverwrite||o.ifMatch!==row.etag))throw Error('conflict');db.set(k,{body,etag:String(++version)})}
}
const year=new Date().getUTCFullYear()
const profiles={A:{id:'private-adult-a',dob:(year-30)+'-01-01'},B:{id:'private-adult-b',dob:(year-25)+'-01-01'},T:{id:'private-teen-t',dob:(year-15)+'-01-01'},N:{id:'private-no-age',dob:null}}
const series='moon-valley-0123456789abcdef',other='hidden-series-aaaaaaaaaaaaaaaa'
let posts=[
 {id:'Anime000001',created:100,title:'Original episode',ai:{seriesId:series,seriesTitle:'Moon Valley',episode:1},ageSuitable:true},
 {id:'Anime000002',created:101,title:'Adult episode',ai:{seriesId:series,seriesTitle:'Moon Valley',episode:2},ageSuitable:false},
 {id:'Film0000001',created:102,title:'Adult film',ai:{seriesId:other,seriesTitle:'Hidden series',episode:1},ageSuitable:false},
 {id:'Game0000001',created:103,title:'Game post',ageSuitable:true}
]
function load(file){
 file=path.resolve(file);if(modules.has(file))return modules.get(file)
 const out={};modules.set(file,out)
 new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>{
  if(name==='server-only')return {}
  if(name==='@/lib/private-storage')return blob
  if(name.endsWith('/member'))return {memberContext:async req=>{const x=profiles[req.headers.get('authorization')?.replace('Bearer ','')];return x?{user:{id:x.id},client:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:x.dob?{birth_date:x.dob}:null})})})})}}:null}}
  if(name.endsWith('/gallery-posts'))return {readPublicCatalog:async()=>({posts,available})}
  if(name.startsWith('.')){const p=path.resolve(path.dirname(file),name);return p.endsWith('.json')?require(p):load(p+'.ts')}
  return require(name)
 },out);return out
}
const api=load('app/entertainment/ratings/route.ts'),store=load('lib/game-ratings.ts')
const base='https://www.aempy.com',url=base+'/entertainment/ratings'
const read=(scope='titles',token)=>api.GET(new Request(url+'?scope='+scope+(token?'&mine=1':''),{headers:token?{Authorization:'Bearer '+token}:{}}))
const post=(id,vote,scope='titles',token='A',origin=base)=>api.POST(new Request(url+'?scope='+scope,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({id,vote})}))
;(async()=>{
 const title='title-spirited-away',first='ai-Anime000001-100',adult='ai-Anime000002-101',film='ai-Film0000001-102',s='series-'+series
 let r=await read();assert.equal(r.status,200);let j=await r.json();assert.equal(j.eligible.length,87);assert.ok(j.eligible.includes(title));assert.equal(j.canVote,false);assert.deepEqual(j.ratings,{})
 assert.equal((await post(title,'up','titles',null)).status,401)
 assert.equal((await post(title,'up','titles','A','https://evil.test')).status,403)
 assert.equal((await post('title-unlisted','up')).status,404)
 assert.equal((await post(first,'up','titles')).status,404)
 assert.equal((await post(title,'up','titles','A')).status,200)
 assert.equal((await post(title,'down','titles','B')).status,200)
 j=await(await read('titles','A')).json();assert.equal(j.mine[title],'up');assert.deepEqual(j.ratings[title],{up:1,down:1})
 assert.equal((await read('titles','A')).headers.get('cache-control'),'private, no-store')
 assert.equal((await post(title,'up')).status,200);assert.deepEqual((await(await read()).json()).ratings[title],{up:1,down:1})
 assert.equal((await post(title,'down')).status,200);assert.deepEqual((await(await read()).json()).ratings[title],{up:0,down:2})
 assert.equal((await post(title,null)).status,200);assert.deepEqual((await(await read()).json()).ratings[title],{up:0,down:1})
 assert.equal((await post(first,'up','ai','N')).status,403)
 assert.equal((await post(adult,'up','ai','T')).status,404)
 assert.equal((await post('series-'+other,'up','ai','T')).status,404)
 assert.equal((await post('ai-Game0000001-103','up','ai','A')).status,404)
 assert.equal((await post(first,'up','ai','T')).status,200)
 assert.equal((await post(adult,'down','ai','A')).status,200)
 assert.equal((await post(film,'up','ai','A')).status,200)
 assert.equal((await post(s,'up','ai','A')).status,200)
 j=await(await read('ai')).json()
 assert.ok(j.eligible.includes(first)&&j.eligible.includes(s))
 assert.ok(!j.eligible.includes(adult)&&!j.eligible.includes(film)&&!('mine' in j)&&!j.ratings[adult])
 j=await(await read('ai','A')).json();assert.ok(j.canVote);assert.equal(j.mine[adult],'down');assert.equal(j.mine[s],'up')
 j=await(await read('ai','N')).json();assert.equal(j.canVote,false);assert.ok(!j.eligible.includes(adult))
 assert.equal((await read('ai')).headers.get('cache-control'),'private, no-store')
 // Exact post versions and removed/hidden content cannot keep stale scores.
 posts=posts.filter(p=>p.id!=='Film0000001').map(p=>p.id==='Anime000001'?{...p,created:200}:p)
 j=await(await read('ai','A')).json()
 assert.ok(!j.eligible.includes(first)&&!j.eligible.includes(film)&&!j.ratings[first]&&!j.ratings[film]);assert.ok(j.eligible.includes('ai-Anime000001-200'))
 assert.equal((await post(first,'up','ai','A')).status,404)
 assert.equal((await post('ai-Anime000001-200','up','ai','A')).status,200)
 // Separate namespaces and account hashes, no private account identifiers in output.
 await store.setRating('730','private-adult-a','up')
 assert.ok(!JSON.stringify((await(await read()).json())).includes('730'))
 assert.equal((await store.readRatings()).ratings['730'].up,1)
 assert.ok(!JSON.stringify(db.get('entertainment/member-ratings-v1.json')).includes('private-adult-a'))
 available=false;assert.equal((await read('ai','A')).status,503);assert.equal((await post(adult,'up','ai','A')).status,503);assert.equal((await read()).status,200)
 console.log('Entertainment rating tests passed: shared anime/movie title IDs, account uniqueness, switch/remove, distinct game store, age gates, series and exact post versions, hidden content excluded, no private IDs, unavailable catalog.')
})().catch(e=>{console.error(e);process.exit(1)})
