const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const db=new Map(),mods=new Map(),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),adult='adult',other='other',teen='teen'
let etag=0,conflict=false
const blob={get:async key=>db.get(key)||null,put:async(key,data,opts)=>{assert.equal(opts.access,'private');assert.equal(opts.ifMatch,db.get(key)?.blob.etag);if(conflict){conflict=false;throw Error('conflict')}db.set(key,{stream:data,blob:{etag:String(++etag)}})}}
function load(file){
 file=path.resolve(file);if(mods.has(file))return mods.get(file)
 const out={};mods.set(file,out)
 new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>{
  if(name==='@/lib/private-storage')return blob
  if(name==='server-only')return {}
  if(name.endsWith('/member'))return {memberContext:async req=>{const id=req.headers.get('authorization')?.slice(7);return id?{user:{id},client:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{birth_date:id===teen?'2010-01-01':'1990-01-01'}})})})})}}:null},verifiedProfile:async req=>{const id=req.headers.get('authorization')?.slice(7);return id?{user:{id},profile:{displayName:'Test Member',username:'test_member'}}:null}}
  if(name.endsWith('/age-session'))return {memberAudience:async req=>req.headers.get('authorization')==='Bearer teen'?'teen':'adult'}
  if(name.endsWith('/public-profile')){const make=id=>({publicId:id,channelKey:'Player '+id.slice(0,7),displayName:id===hash(adult)?'Test Adult':'Test Member',username:'test_member'});return {getPublicProfile:async id=>make(id),getPublicProfileCards:async ids=>ids.map(id=>({id,name:make(id).displayName,username:make(id).username,avatar:'/profile-avatar/'+id+'?v=1'})),profileIdFromUser:hash,getProfilesByChannelKeys:async keys=>new Map([adult,other,teen].map(hash).map(make).filter(p=>keys.includes(p.channelKey)).map(p=>[p.channelKey,p]))}}
  if(name.endsWith('/gallery-posts'))return {readPublicCatalog:async()=>({posts:[],available:true})}
  if(name.endsWith('/game-directory'))return {readDirectory:async()=>({available:true,games:[{id:'elden-ring',name:'Elden Ring',genre:'RPG'}]})}
  if(name.endsWith('/media-directory'))return {mediaTitles:[{id:'one-piece',name:'One Piece'}],mediaPath:t=>'/entertainment/title/'+t.id,mediaType:()=> 'Anime'}
  if(name.endsWith('.json'))return require(path.resolve(path.dirname(file),name))
  if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts')
  return require(name)
 },out);return out
}
const route=load('app/interests/api/route.ts'),model=load('lib/interest-library.ts'),communities=load('lib/communities.ts'),social=load('app/profiles/social/route.ts'),communityApi=load('app/communities/api/route.ts')
const origin='https://www.aempy.com',game='game:elden-ring',show='show:one-piece'
async function req(uid,body,query='',requestOrigin=origin){
 const r=await route[body?'POST':'GET'](new Request(origin+'/interests/api'+query,{method:body?'POST':'GET',headers:{Origin:requestOrigin,'Content-Type':'application/json',...(uid?{Authorization:'Bearer '+uid}:{})},...(body?{body:JSON.stringify(body)}:{})}))
 assert.equal(r.headers.get('cache-control'),'private, no-store');return {status:r.status,data:await r.json()}
}
async function sendInvite(uid,x){const r=await communityApi.POST(new Request(origin+'/communities/api',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+uid},body:JSON.stringify(x)}));return {status:r.status,data:await r.json()}}
async function follow(uid,target,value){const r=await social.POST(new Request(origin+'/profiles/social',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+uid},body:JSON.stringify({profile:target,value})}));return {status:r.status,data:await r.json()}}
async function counts(uid,target){const r=await social.GET(new Request(origin+'/profiles/social'+(target?'?profile='+target:''),{headers:{Authorization:'Bearer '+uid}}));return {status:r.status,data:await r.json()}}
;(async()=>{
 assert.equal((await req(null)).status,401)
 assert.equal((await req(adult,{action:'upsert',key:'game:fake',status:'Played',visible:true})).status,400)
 assert.equal((await req(adult,{action:'upsert',key:game,status:'Watched',visible:true})).status,400)
 assert.equal((await req(adult,{action:'upsert',key:game,status:'Played',visible:false},'','https://evil.test')).status,403)
 assert.equal((await req(null,{action:'add',key:game})).status,401)
 assert.equal((await req(adult,{action:'add',key:'game:fake'})).status,400)
 assert.equal((await req(adult,{action:'add',key:game,visible:'yes'})).status,400)
 assert.equal((await req(adult,{action:'add',key:game},'','https://evil.test')).status,403)
 conflict=true
 const fresh=await req(adult,{action:'add',key:game});assert.equal(fresh.data.entries[0].status,'Played');assert.equal(fresh.data.entries[0].visible,false);assert.equal(fresh.status,200);assert.equal(fresh.data.addedKey,game)
 assert.equal((await req(adult,{action:'add',key:game})).data.addedKey,null)
 const ownerOnly=await req(adult,null,'?profile='+hash(adult));assert.equal(ownerOnly.data.privateEntries[0].key,game);assert.equal(ownerOnly.data.entries.length,0)
 const otherView=await req(other,null,'?profile='+hash(adult));assert.equal(otherView.data.entries.length,0);assert.equal(otherView.data.privateEntries,undefined)
 assert.equal((await req(other,null,'?people='+encodeURIComponent(game))).data.people.length,0)
 const playerQuery='?players='+encodeURIComponent(game)
 assert.equal((await req(null,null,playerQuery)).status,401)
 assert.equal((await req(teen,null,playerQuery)).status,403)
 assert.deepEqual((await req(other,null,playerQuery)).data.players[game],[])
 assert.equal((await req(other,null,'?players='+encodeURIComponent(show))).status,400)
 assert.equal((await req(other,null,'?players='+encodeURIComponent(Array.from({length:25},(_,i)=>'game:sample-'+i).join(',')))).status,400)
 const visible=await req(adult,{action:'visibility',key:game,visible:true});assert.equal(visible.data.entries[0].status,'Played');assert.equal(visible.data.entries[0].visible,true);assert.equal(visible.data.addedKey,null);assert.equal((await req(adult,{action:'visibility',key:show,visible:true})).status,404)
 const edit=await req(adult,{action:'upsert',key:game,status:'Completed',visible:true});assert.equal(edit.data.entries[0].status,'Completed');assert.equal(edit.data.addedKey,null)
 const repeated=await req(adult,{action:'add',key:game})
 assert.equal(repeated.data.addedKey,null);assert.equal(repeated.data.entries[0].status,'Completed');assert.equal(repeated.data.entries[0].visible,true)
 const watched=await req(adult,{action:'add',key:show});assert.notEqual(watched.data.entries[0].hue,watched.data.entries[1].hue);assert.equal(watched.data.addedKey,show);assert.equal(watched.data.entries[0].status,'Watched');assert.equal(watched.data.entries[0].visible,false)
 const publicResult=await req(other,null,'?profile='+hash(adult))
 const faces=await req(other,null,playerQuery)
 assert.equal(faces.status,200);assert.deepEqual(faces.data.players[game],[{id:hash(adult),name:'Test Adult',username:'test_member',avatar:'/profile-avatar/'+hash(adult)+'?v=1',status:'Completed'}])
 assert.deepEqual((await req(adult,null,playerQuery)).data.players[game],[])
 assert.equal((await req(other,null,playerQuery+'&people='+encodeURIComponent(game))).status,400)
 assert.equal(publicResult.data.entries.length,1);assert.equal(publicResult.data.entries[0].key,game);assert.equal(publicResult.data.entries[0].visible,undefined);assert.ok(!JSON.stringify(publicResult).includes('One Piece'))
 const shared=publicResult.data.entries[0],thread=model.badgeThread(hash(adult),game,shared.version)
 assert.ok(shared.badgeHref.includes('/badge/'));assert.equal((await model.sharedBadge(thread)).status,'Completed')
 assert.equal((await req(other,null,'?badge='+encodeURIComponent(thread))).status,200)
 assert.equal((await req(teen,null,'?badge='+encodeURIComponent(thread))).status,403)
 assert.equal((await follow(teen,hash(adult),true)).status,403)
 assert.equal((await follow(adult,hash(other),true)).status,404)
 assert.equal((await follow(other,hash(adult),true)).status,200)
 assert.equal((await follow(other,hash(adult),true)).data.followers,1)
 assert.equal((await counts(other)).data.following,1);assert.equal((await counts(other)).data.people[0].id,hash(adult))
 assert.equal((await counts(other,hash(adult))).data.people,undefined)
 assert.equal((await counts(adult)).data.followers,1)
 assert.equal((await follow(other,hash(adult),false)).data.followers,0)
 // Import the existing member relationship into the same profile view.
 const legacy=load('lib/legacy-follows.ts'),ck='Player '+hash(adult).slice(0,7),legacyKey=legacy.memberLegacyKey(other,ck)
 db.set('community/subscriptions.json',{stream:JSON.stringify([[ck,{members:[legacyKey],visible:false}]]),blob:{etag:String(++etag)}})
 assert.equal((await counts(other,hash(adult))).data.followed,true)
 assert.equal((await counts(other)).data.following,1)
 assert.equal((await counts(adult)).data.followers,1)
 assert.equal((await follow(other,hash(adult),false)).data.followers,0)
 const enable=async(uid)=>social.POST(new Request(origin+'/profiles/social',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+uid},body:JSON.stringify({action:'enable',value:true})}))
 assert.equal((await enable(teen)).status,403)
 assert.equal((await enable(other)).status,200)
 assert.equal((await follow(adult,hash(other),true)).status,200)
 assert.equal((await follow(adult,hash(other),false)).status,200)
 assert.equal((await req(other,null,'?people='+encodeURIComponent(game))).data.people[0].id,hash(adult))
 assert.equal((await req(other,null,'?people='+encodeURIComponent(show))).data.people.length,0)
 const viewerQuery='?viewers='+encodeURIComponent(show)
 assert.deepEqual((await req(other,null,viewerQuery)).data.viewers[show],[])
 assert.equal((await req(null,null,viewerQuery)).status,401)
 assert.equal((await req(teen,null,viewerQuery)).status,403)
 assert.equal((await req(other,null,'?viewers='+encodeURIComponent(game))).status,400)
 await req(adult,{action:'upsert',key:show,status:'Watched',visible:true})
 assert.equal((await req(other,null,viewerQuery)).data.viewers[show][0].status,'Watched')
 await req(adult,{action:'upsert',key:show,status:'Watching',visible:false})
 assert.deepEqual((await req(other,null,viewerQuery)).data.viewers[show],[])
 assert.equal((await req(other)).data.entries.length,0)
 assert.equal((await req(teen,null,'?profile='+hash(adult))).status,403)
 const publicAdd=await req('new_adult',{action:'add',key:show,visible:true});assert.equal(publicAdd.data.entries[0].visible,true);assert.equal(publicAdd.data.entries[0].status,'Watched')
 const repeatedPublic=await req('new_adult',{action:'add',key:show});assert.equal(repeatedPublic.data.entries[0].visible,true)
 await req('new_adult',{action:'delete',key:show})
 assert.equal((await req(teen,{action:'add',key:game,visible:true})).data.entries[0].visible,false)
 assert.equal((await req(teen,{action:'visibility',key:game,visible:true})).status,403)
 assert.equal((await req(teen,{action:'upsert',key:game,status:'Played',visible:true})).data.entries[0].visible,false)
 assert.equal((await req(teen,{action:'invites',value:true})).data.invites,false)
 assert.equal(await model.canInvite(hash(adult)),false)
 assert.equal((await req(adult,{action:'invites',value:true})).data.invites,true)
 assert.equal(await model.canInvite(hash(adult)),true)
 const state={communities:[]},owner={id:hash(other),name:'Owner',username:'owner'},target=hash(adult),outsider={id:hash('outsider'),name:'Outsider',username:'outside'}
 const c=communities.communityAction(state,owner,{action:'create',slug:'interest-club',name:'Interest Club',description:'A genuine gaming community for fans.',rules:'Be kind to others.',category:'Gaming',mode:'free',accept:true});assert.equal(c.status,200)
 const invite={action:'invite',slug:'interest-club',target}
 assert.equal(communities.communityAction(state,owner,invite).status,403)
 state.communities[0].review='approved'
 assert.equal(communities.communityAction(state,outsider,invite).status,403)
 assert.equal(communities.communityAction(state,owner,invite).status,200)
 assert.equal(communities.communityAction(state,owner,invite).changed,false)
 assert.equal(state.communities[0].members.length,1);assert.equal(state.communities[0].invites.length,1)
 assert.ok(!JSON.stringify(communities.publicCommunity(state.communities[0])).includes(target))
 db.set('community/creator-communities-v1.json',{stream:JSON.stringify(state),blob:{etag:String(++etag)}});assert.equal((await sendInvite(other,invite)).status,200);assert.equal((await sendInvite('outsider',invite)).status,403);assert.equal((await sendInvite(teen,invite)).status,403);assert.equal((await sendInvite(other,{...invite,target:hash(teen)})).status,403)
 await req(adult,{action:'upsert',key:game,status:'Completed',visible:false})
 assert.equal(await model.canInvite(hash(adult)),false)
 assert.equal(await model.sharedBadge(thread),null)
 assert.deepEqual((await req(other,null,playerQuery)).data.players[game],[])
 assert.equal((await follow(other,hash(adult),true)).status,404)
 assert.equal((await sendInvite(other,invite)).status,403)
 assert.equal((await req(other,null,'?profile='+hash(adult))).data.entries.length,0)
 assert.equal((await req(other,null,'?people='+encodeURIComponent(game))).data.people.length,0)
 await req(adult,{action:'delete',key:show})
 assert.equal((await req(adult)).data.entries.length,1)
 await req(adult,{action:'delete',key:game});const newBadge=await req(adult,{action:'upsert',key:game,status:'Played',visible:true});assert.equal(newBadge.data.addedKey,game);assert.notEqual(newBadge.data.entries[0].version,shared.version);assert.equal(await model.sharedBadge(thread),null)
 console.log('Interest library passed: account isolation, guest and teen gates, private default, public opt-in, hide/delete, shared discovery, invitation opt-in, moderator-only deduplicated invitation, no automatic membership.')
})().catch(e=>{console.error(e);process.exit(1)})
