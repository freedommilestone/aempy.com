// Mocked private blob and verified identity; never writes production.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const blobs=new Map(),modules=new Map()
let version=0,reads=0,directoryAvailable=true
const blob={
 get:async(key,opts)=>{assert.equal(opts.access,'private');reads++;const previous=blobs.get(key);return previous?{stream:previous.body,blob:{etag:previous.etag}}:null},
 put:async(key,body,opts)=>{
  assert.equal(opts.access,'private');assert.equal(opts.addRandomSuffix,false)
  const previous=blobs.get(key)
  if(previous&&(!opts.allowOverwrite||opts.ifMatch!==previous.etag))throw Error('conflict')
  blobs.set(key,{body,etag:String(++version)})
 }
}
const games=[{id:730},{id:'grand-theft-auto-vi'},{id:'community-12345678-1234-1234-1234-123456789012'}]
function load(file){
 file=path.resolve(file);if(modules.has(file))return modules.get(file)
 const out={};modules.set(file,out)
 new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>{
  if(name==='server-only')return {}
  if(name==='@/lib/private-storage')return blob
  if(name.endsWith('/member'))return {verifiedMember:async req=>({A:{id:'account-alpha-private'},B:{id:'account-beta-private'}})[req.headers.get('authorization')?.replace('Bearer ','')]||null}
  if(name.endsWith('/game-directory'))return {readDirectory:async()=>({games,available:directoryAvailable})}
  if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts')
  return require(name)
 },out);return out
}
const api=load('app/games/ratings/route.ts'),legacy=load('app/games/community/route.ts')
const origin='https://www.aempy.com',url=origin+'/games/ratings'
const get=token=>api.GET(new Request(url+(token?'?mine=1':''),{headers:token?{Authorization:'Bearer '+token}:{}}))
const post=(token,id,vote,where=origin,extra={})=>api.POST(new Request(url,{method:'POST',headers:{Origin:where,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({id,vote,...extra})}))
;(async()=>{
 // Legacy anonymous counts never contribute to signed-in totals and are not destroyed.
 blobs.set('games/recommendations.json',{body:JSON.stringify({'old-browser':[730,730]}),etag:'legacy'})
 let r=await get();assert.equal(r.status,200);assert.deepEqual(await r.json(),{ratings:{}});assert.match(r.headers.get('cache-control'),/public/)
 assert.equal((await post(null,'730','up')).status,401)
 assert.equal((await post('invalid','730','up')).status,401)
 assert.equal((await post('A','730','up','https://evil.test')).status,403)
 assert.equal((await post('A','730','invalid')).status,400)
 assert.equal((await post('A','__proto__','up')).status,400)
 assert.equal((await post('A','unknown-game','up')).status,404)
 assert.equal((await legacy.POST()).status,410)
 // Two votes racing on the same title persist without lost updates.
 await Promise.all([post('A','730','up'),post('B','730','down')]).then(rs=>rs.forEach(r=>assert.equal(r.status,200)))
 assert.deepEqual(await(await get()).json(),{ratings:{'730':{up:1,down:1}}})
 let data=await(await get('A')).json();assert.deepEqual(data.mine,{'730':'up'})
 data=await(await get('B')).json();assert.deepEqual(data.mine,{'730':'down'})
 assert.equal((await get('invalid')).status,401)
 assert.match((await get('A')).headers.get('cache-control'),/private, no-store/)
 assert.equal((await post('A','730','up')).status,200)
 assert.deepEqual((await(await get()).json()).ratings['730'],{up:1,down:1})
 // A claimed visitor ID in the request cannot alter a different user's vote.
 assert.equal((await post('A','730','down',origin,{userId:'account-beta-private',visitor:'made-up'})).status,200)
 assert.deepEqual((await(await get()).json()).ratings['730'],{up:0,down:2})
 assert.equal((await post('A','730',null)).status,200)
 assert.deepEqual((await(await get()).json()).ratings['730'],{up:0,down:1})
 assert.equal((await post('B','730',null)).status,200)
 assert.deepEqual(await(await get()).json(),{ratings:{}})
 for(const g of games)assert.equal((await post('A',String(g.id),'up')).status,200)
 const publicResult=await(await get()).json()
 assert.equal(Object.keys(publicResult.ratings).length,3);assert.ok(!('mine' in publicResult))
 const privateResult=await(await get('A')).json()
 assert.equal(Object.keys(privateResult.mine).length,3)
 assert.equal(JSON.stringify(blobs.get('games/member-ratings-v1.json')).includes('account-alpha-private'),false)
 assert.deepEqual(await(await legacy.GET()).json(),{'730':1,'grand-theft-auto-vi':1,'community-12345678-1234-1234-1234-123456789012':1})
 assert.deepEqual(JSON.parse(blobs.get('games/recommendations.json').body),{'old-browser':[730,730]})
 const corrupted=blobs.get('games/member-ratings-v1.json');blobs.set('games/member-ratings-v1.json',{body:'not JSON',etag:'bad'})
 assert.equal((await get()).status,503);assert.equal((await post('A','730','up')).status,503);blobs.set('games/member-ratings-v1.json',corrupted)
 directoryAvailable=false;assert.equal((await get()).status,503);assert.equal((await legacy.GET()).status,503);directoryAvailable=true
 console.log('Game rating API passed: auth, origin, real catalog, positive/negative, account uniqueness, concurrent writes, switch/remove, private identities, legacy exclusion, unavailable storage.')
})().catch(e=>{console.error(e);process.exit(1)})
