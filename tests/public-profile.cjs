// Public projection integration with fake data only. Never connects to Supabase.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto')
const cache=new Map(),uid='11111111-1111-1111-1111-111111111111',hash=v=>createHash('sha256').update(v).digest('hex'),owner=hash('aempy-player:user:'+uid),id=hash('aempy-public-profile:'+owner),channel='Player '+owner.slice(0,7)
const row={public_id:id,channel_key:channel,username:'test_creator',display_name:'New Name',channel_name:'New Channel',created_at:'2026-12-28T12:00:00Z',tracking_since:'2026-12-29T12:00:00Z',username_changes:['2026-12-29T12:05:00Z'],display_name_changes:[],channel_name_changes:['2026-12-29T12:05:00Z','2026-12-29T12:07:00Z'],avatar_changes:[],has_avatar:false}
const post={id:'MockVideo01',article:true,title:'Original work',channel,owner:'member:'+owner,game:'Elden Ring',category:'Articles',created:1798412522000,reports:[]}
const video={...post,id:'MockVideo02',article:false,title:'A shared gameplay video',category:'Gameplay',sourceChannel:'Original source'}
const short={...video,id:'MockVideo03',short:true,title:'A quick game clip'}
const saved={id:'c'.repeat(32),owner:'b'.repeat(64),profileId:id,name:'Adventure favorites',description:'A curated set of favorite gaming posts.',created:1798412522000,updated:1798412522000,status:'approved',entries:[{id:'FYH9n37B7Yw',key:'FYH9n37B7Yw'}]}
const legacyProfile={bio:'Game and animation creator',location:'Hidden location',links:['https://example.com/creator','https://second.example/hidden'],showBio:true,showLocation:false,showLinks:true}
let fixturePin=null
const fixtureReposts={shares:[{player:'d'.repeat(20),id:'FYH9n37B7Yw',key:'FYH9n37B7Yw',time:1798412522000,profileId:id}],following:{}}
const fake={createClient:()=>({from(name){assert.equal(name,'aempy_public_profiles');return {select(){return this},eq(key,value){assert.equal(key,'public_id');return {maybeSingle:async()=>({data:value===id?row:null})}},in(key,values){assert.ok(['public_id','channel_key'].includes(key));return Promise.resolve({data:values.includes(key==='public_id'?id:channel)?[row]:[]})}}}})}
process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='test-only'
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file)
 const out={};cache.set(file,out)
 new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>{
  if(name==='server-only')return {}
  if(name==='@supabase/supabase-js')return fake
  if(name.endsWith('/age-session'))return {readAudience:req=>req.headers.get('x-test-audience')==='adult'?'adult':'guest',adultMember:async req=>!!req.headers.get('authorization')}
  if(name==='@/lib/private-storage')return {get:async key=>key==='profile-pins/'+id+'.json'&&fixturePin?{stream:JSON.stringify({pin:fixturePin}),blob:{etag:'synthetic'}}:key==='community/videos.json'?{stream:JSON.stringify([post,video,short])}:key==='community/reposts.json'?{stream:JSON.stringify(fixtureReposts)}:key==='community/subscriptions.json'?{stream:JSON.stringify([[channel,{manager:uid,members:[],visible:true,profile:legacyProfile}]]),blob:{etag:'synthetic'}}:key==='community/saved-collections-v1.json'?{stream:JSON.stringify({collections:[saved]}),blob:{etag:'synthetic'}}:null}
  if(name==='next/headers')return {cookies:async()=>({get:()=>undefined})}
  if(name.startsWith('.')){const target=path.resolve(path.dirname(file),name);return target.endsWith('.json')?require(target):load(target+'.ts')}
  return require(name)
 },out);return out
}
;(async()=>{
 const model=load('lib/public-profile.ts'),catalog=load('lib/gallery-posts.ts'),profile=load('app/profile/[id]/route.ts'),feed=load('lib/gallery-feed.ts')
 assert.equal(model.profileIdFromUser(uid),id)
 const cards=await model.getPublicProfileCards([id,id,'not-real']);assert.deepEqual(cards,[{id,name:'New Name',username:'test_creator',avatar:undefined}]);assert.ok(!JSON.stringify(cards).includes(uid)&&!JSON.stringify(cards).includes(owner))
 assert.equal(model.profileIdFromPost({...post,article:false}),id)
 assert.equal(model.profileIdFromPost({...post,channel:'External Channel'}),undefined)
 const [p]=(await catalog.readPublicCatalog()).community
 assert.equal(p.channel,channel);assert.equal(p.channelLabel,'New Name');assert.equal(p.profileId,id);assert.ok(!('owner' in p))
 const response=await profile.GET(new Request('https://www.aempy.com/profile/'+id,{headers:{'x-test-audience':'adult'}}),{params:Promise.resolve({id})}),html=await response.text()
 assert.equal(response.status,200);assert.ok(html.includes('New Name'));assert.ok(!html.includes('New Channel'));assert.ok(html.includes('Original work'));assert.ok(html.includes('@test_creator'));assert.ok(html.includes('Dec 29, 2026'));assert.ok(!html.includes('/channel/@'+encodeURIComponent(channel)));assert.ok(!html.includes(uid));assert.ok(!html.includes(owner));assert.ok(html.includes('noindex'))
 const guest=await (await profile.GET(new Request('https://www.aempy.com/profile/'+id),{params:Promise.resolve({id})})).text();assert.ok(!guest.includes('Original work'));assert.ok(!guest.includes('id="profileLatestComments"'));assert.ok(html.includes('id="profileLatestComments"')&&html.includes('id="profileMore"'));assert.ok(html.includes('Game and animation creator')&&html.includes('class="memberWebsite"')&&html.includes('https://example.com/creator'));assert.ok(!html.includes('Hidden location'));assert.ok(!html.includes('https://second.example/hidden'));fs.writeFileSync('/tmp/aempy-public-profile-fixture.html',guest);fs.writeFileSync('/tmp/aempy-member-profile-adult.html',html)
 assert.ok(html.includes('A shared gameplay video')&&html.includes('A quick game clip'))
 const filtered=await (await profile.GET(new Request('https://www.aempy.com/profile/'+id+'?type=video',{headers:{'x-test-audience':'adult'}}),{params:Promise.resolve({id})})).text();const filteredPosts=filtered.split('id="profilePosts"')[1].split('id="profileReposts"')[0];assert.ok(filteredPosts.includes('A shared gameplay video')&&!filteredPosts.includes('A quick game clip')&&!filteredPosts.includes('Original work'));assert.ok(html.includes('id="profileReposts"')&&html.includes('Reposted from')&&html.includes('id="profileComments"'));assert.ok(!html.includes('d'.repeat(20)));assert.ok(!html.includes('id="profileMedia"')&&!html.includes('id="profileCollections"')&&html.includes('<dialog class="memberAboutDialog" id="profileAbout"'))
 fixturePin={postId:short.id,created:short.created}
 const pinned=await (await profile.GET(new Request('https://www.aempy.com/profile/'+id,{headers:{'x-test-audience':'adult'}}),{params:Promise.resolve({id})})).text()
 const pinnedPosts=pinned.split('id="profilePosts"')[1].split('id="profileComments"')[0]
 assert.ok(pinnedPosts.includes('memberPinnedLabel')&&pinnedPosts.indexOf('A quick game clip')<pinnedPosts.indexOf('Original work'))
 assert.equal((pinnedPosts.match(/class="memberPinnedLabel"/g)||[]).length,1);assert.equal((pinnedPosts.match(/class="memberPost"/g)||[]).length,3)
 fs.writeFileSync('/tmp/aempy-member-profile-pinned.html',pinned)
 const pinnedGuest=await (await profile.GET(new Request('https://www.aempy.com/profile/'+id),{params:Promise.resolve({id})})).text()
 assert.ok(!pinnedGuest.includes('memberPinnedLabel')&&!pinnedGuest.includes(short.id))
 const redirect=load('app/channel/[name]/route.ts')
 const old=await redirect.GET(new Request('https://www.aempy.com/channel/@'+encodeURIComponent(channel)),{params:Promise.resolve({name:'@'+channel})})
 assert.equal(old.status,308);assert.equal(old.headers.get('location'),'/profile/'+id)
 assert.equal((await profile.GET(new Request('https://www.aempy.com/profile/not-real'),{params:Promise.resolve({id:'not-real'})})).status,404)
 const watch=await (await feed.galleryFeed({audience:'adult',kind:'article',id:post.id})).text()
 assert.ok(watch.includes('New Name'));assert.ok(watch.includes('/profile/'+id));assert.ok(watch.includes('class="watchAvatarLink" href="/profile/'+id+'"'));assert.ok(!watch.includes(owner))
 console.log('Public profile passed: stable channel link, current label, trustworthy public dates, no owner IDs, safe unavailable state.')
})().catch(e=>{console.error(e);process.exitCode=1})
