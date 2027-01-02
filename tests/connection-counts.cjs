const ts=require('typescript'),fs=require('fs'),assert=require('node:assert/strict'),path=require('path'),{createHash}=require('node:crypto')
const hash=s=>createHash('sha256').update(s).digest('hex'),uid='fixture-account',id='a'.repeat(64),peer='b'.repeat(64),other='c'.repeat(64),unlinked='d'.repeat(64),me=hash('aempy-player:user:'+uid).slice(0,20),own='Player deadbee',legacyPeer='Player abc1234',legacyOther='Player def1234'
const key=(uid,channel)=>hash('member:'+uid+':'+channel)
const old=key('legacy-follower',own),newer=key('new-follower',own)
let reads=[],fail=false,adult=true,signed=true
const legacy=[[own,{members:[old,newer]}],[legacyPeer,{members:[key(uid,legacyPeer)]}],[legacyOther,{members:[key(uid,legacyOther)]}],['Xbox',{members:[key(uid,'Xbox')]}],['Unfollowed',{members:[]}]]
const rows=[{from:id,to:peer,at:1},{from:id,to:unlinked,at:1},{from:other,to:id,legacyKey:old,at:1},{from:peer,to:id,at:1}]
const profiles=new Map([[own,{publicId:id,channelKey:own}],[legacyPeer,{publicId:peer,channelKey:legacyPeer}],[legacyOther,{publicId:other,channelKey:legacyOther}]])
const loaded=new Map()
function load(file){
 file=path.resolve(file);if(loaded.has(file))return loaded.get(file)
 const exp={};loaded.set(file,exp)
 new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>{
  if(name==='server-only')return {}
  if(name==='@/lib/private-storage')return {get:async k=>{reads.push(k);if(fail)throw Error('temporary');return {blob:{etag:'fixture'},stream:JSON.stringify(k.includes('profile-follows')?rows:{following:{[me]:['private-reposter','private-reposter']}})}}}
  if(name.endsWith('/legacy-follows'))return {memberLegacyKey:key,readLegacyChannels:async()=>{reads.push('legacy');return {rows:legacy}}}
  if(name.endsWith('/public-profile'))return {profileIdFromUser:u=>u===uid?id:hash(u),getPublicProfile:async()=>{reads.push('own profile');return profiles.get(own)},getProfilesByChannelKeys:async keys=>{reads.push('batch');return new Map(keys.filter(k=>profiles.has(k)).map(k=>[k,profiles.get(k)]))}}
  if(name.endsWith('/member'))return {memberContext:async()=>signed?{user:{id:uid},client:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{birth_date:adult?'1990-01-01':'2010-01-01'},error:null})})})})}}:null}
  if(name.endsWith('/security-rate-limit'))return {apiRateGuard:async()=>null}
  if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts')
  return require(name)
 },exp);return exp
}
;(async()=>{
 const route=load('app/profiles/connection-counts/route.ts')
 const req=()=>new Request('https://www.aempy.com/profiles/connection-counts',{headers:{Authorization:'Bearer fixture'}})
 let r=await route.GET(req()),d=await r.json()
 assert.equal(r.status,200);assert.deepEqual(d,{following:5,followers:2,followersLowerBound:true})
 assert.equal(r.headers.get('cache-control'),'private, no-store')
 assert.ok(!JSON.stringify(d).includes(uid)&&!JSON.stringify(d).includes(peer))
 assert.deepEqual(reads.sort(),['batch','community/profile-follows-v1.json','community/reposts.json','legacy','own profile'].sort())
 adult=false;reads=[];r=await route.GET(req());assert.deepEqual(await r.json(),{following:4,followers:null,followersLowerBound:false});assert.ok(!reads.includes('own profile')&&!reads.includes('community/profile-follows-v1.json'))
 signed=false;reads=[];assert.equal((await route.GET(req())).status,401);assert.equal(reads.length,0)
 signed=true;fail=true;assert.equal((await route.GET(req())).status,503)
 console.log('Private connection counts passed: deduplicated real sources, profile links, legacy follower lower bound, guest rejection, teen privacy and fail-closed storage.')
})().catch(e=>{console.error(e);process.exit(1)})
