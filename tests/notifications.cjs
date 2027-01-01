// Exercise source event grouping, account isolation, private saves, moderation
// and synced read/preferences through the real notification API.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const db=new Map(),mods=new Map()
const digest=s=>crypto.createHash('sha256').update(s).digest('hex')
const profile=u=>digest('profile:'+u),player=u=>digest('aempy-player:user:'+u).slice(0,20)
const now=Date.now(),day=86400000,previous=now-day-1000
const A='owner-private-id',B='viewer-private-id',C='outsider-private-id',D='mention-author-private-id'
const owner={id:profile(A),name:'Owner',username:'owner'},viewer={id:profile(B),name:'Viewer',username:'viewer'}
const p={id:'Video000001',created:now-2*day,title:'My original video',channel:'Owned channel',game:'Test',category:'Gameplay',profileId:profile(A),ageSuitable:false}
const other={id:'Video000002',created:p.created,title:'Unrelated post',channel:'Unrelated',game:'Test',category:'Gameplay',profileId:profile(C),ageSuitable:true}
const managed={id:'Video000003',created:p.created,title:'Managed video',channel:'Managed channel',game:'Test',category:'Gameplay',ageSuitable:true}
const key=p.id+'-'+p.created,otherKey=other.id+'-'+other.created,managedKey=managed.id+'-'+managed.created
const hidden={...p,id:'Video000004',title:'Removed title'}
const mention={...other,id:'Mention0001',created:previous,title:'Shoutout to @owner',description:'Hello @OWNER! @owner again.',profileId:profile(D),username:'creator_d',channelLabel:'Creator D',channelAvatar:'/profile-avatar/'+profile(D)+'?v=1'}
const falseMention={...mention,id:'Mention0002',title:'Link and email',description:'https://example.test/@owner hello@owner.test @owner123'}
let recipient={username:'owner',displayName:'Owner',createdAt:new Date(now-60*day).toISOString(),trackingSince:new Date(now-60*day).toISOString(),history:{username:[]}}
let eligible=[p,other,managed,mention,falseMention],adult=true,available=true,etag=0,conflict=false
const set=(k,value)=>db.set(k,{stream:JSON.stringify(value),blob:{etag:String(++etag)}})
const blob={get:async k=>db.get(k)||null,put:async(k,v,opts)=>{assert.equal(opts.access,'private');if(conflict){conflict=false;throw Error('conflict')}assert.equal(opts.ifMatch,db.get(k)?.blob.etag);db.set(k,{stream:v,blob:{etag:String(++etag)}})}}
function load(file){
 file=path.resolve(file);if(mods.has(file))return mods.get(file)
 const out={};mods.set(file,out)
 new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>{
  if(name==='@/lib/private-storage')return blob
  if(name==='server-only')return {}
  if(name.endsWith('/gallery-posts'))return {readPublicCatalog:async()=>({available,posts:eligible}),postPath:p=>'/watch/'+p.id,channelPath:n=>'/channel/@'+encodeURIComponent(n)}
  if(name.endsWith('/public-profile'))return {profileIdFromUser:profile,getPublicProfile:async id=>id===profile(A)?recipient:null}
  if(name.endsWith('/repost-discovery'))return {repostKey:p=>p.id+'-'+p.created}
  if(name.endsWith('/member'))return {verifiedMember:async r=>r.headers.get('authorization')?{id:r.headers.get('authorization').slice(7)}:null}
  if(name.endsWith('/age-session'))return {memberAudience:async()=>adult?'adult':'teen'}
  if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts')
  return require(name)
 },out);return out
}
const notifications=load('lib/notifications.ts'),model=load('lib/notification-events.ts'),comments=load('lib/comment-notices.ts'),route=load('app/notifications/api/route.ts')
const timeline={reactions:{[key]:{liked:[player(A),player(B),player(C)],videos:['SECRET_SAVER_1','SECRET_SAVER_2','SECRET_SAVER_3'],noticeLikes:{[player(A)]:previous,[player(B)]:previous+100,[player(C)]:previous+200},noticeSaves:[{count:3,availableAt:Math.floor(now/day)*day},{count:5,availableAt:Math.floor(now/day+1)*day}]},[otherKey]:{liked:[player(B)],videos:[],noticeLikes:{[player(B)]:previous}},[hidden.id+'-'+hidden.created]:{liked:[player(C)],videos:[],noticeLikes:{[player(C)]:previous}}},following:{[player(B)]:[player(A)]},followNotices:{[player(A)]:{[player(B)]:previous,[player(C)]:previous}},shares:[{player:player(B),id:p.id,key,time:previous+100},{player:player(B),id:p.id,key,time:previous+100},{player:player(C),id:p.id,key:p.id+'-1',time:previous}]}
set('community/reposts.json',timeline)
set('community/subscriptions.json',[['Owned channel',{members:[digest('member:'+B+':Owned channel'),digest('member:'+A+':Owned channel')],noticeFollows:{[digest('member:'+B+':Owned channel')]:previous,[digest('member:'+A+':Owned channel')]:previous}}],['Managed channel',{manager:A,members:['fake-member-hash'],noticeFollows:{'fake-member-hash':previous}}]])
const community={slug:'indie-devs',name:'Indie Devs',archived:false,review:'approved',owner,members:[{...owner,role:'owner',joined:now-3*day},{...viewer,role:'member',joined:now-2*day}],posts:[{id:'root1',author:owner,title:'PRIVATE_TOPIC',body:'PRIVATE_ROOT',created:now-2*day-1000},{id:'reply1',author:viewer,replyTo:'root1',title:'Reply',body:'PRIVATE_REPLY',created:previous},{id:'root2',author:viewer,title:'PRIVATE_OTHER',body:'PRIVATE_BODY @owner',created:previous},{id:'hidden',author:viewer,title:'SECRET_HIDDEN',hidden:true,created:previous}],reports:[]}
community.playDates=[{id:'date-private-id',name:'PRIVATE_PLAY_DATE',start:now+day,duration:60,format:'online',organizer:profile(B),created:previous,updated:previous,updatedBy:profile(B),rsvps:[]},{id:'date-cancelled-id',name:'PRIVATE_CANCELLED',start:now+day,duration:60,format:'online',organizer:profile(B),created:previous-100,updated:previous,updatedBy:profile(B),cancelled:true,rsvps:[]},{id:'date-hidden-id',name:'PRIVATE_HIDDEN_DATE',start:now+day,duration:60,format:'online',organizer:profile(B),created:previous,updated:previous,updatedBy:profile(B),hidden:true,rsvps:[]}]
const invitation={...community,slug:'invite-club',name:'Invite Club',mode:'free',members:[{...owner,role:'owner',joined:now-day}],posts:[],playDates:[],invites:[{target:profile(C),by:profile(A),at:previous}]}
set('community/creator-communities-v1.json',{communities:[community,invitation,{...invitation,slug:'private-party',name:'Private Party',visibility:'invite',review:'pending'}]})
set('community/profile-follows-v1.json',[{from:profile(B),to:profile(A),at:previous}])
const badgeKey='badge:'+profile(A)+':game:elden-ring:legacy'
const call=async(uid,action={action:'read'},origin='https://www.aempy.com')=>{
 const r=await route.POST(new Request('https://www.aempy.com/notifications/api',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(uid?{Authorization:'Bearer '+uid}:{})},body:JSON.stringify(action)}))
 assert.equal(r.headers.get('cache-control'),'private, no-store');return {status:r.status,data:await r.json()}
}
;(async()=>{
 assert.deepEqual(model.recordActor(model.recordActor(undefined,'actor',now), 'actor',now+100),{actor:now})
 assert.equal(Object.keys(model.recordActor({old:now-31*day},'actor',now)).length,1)
 assert.equal(model.saveMilestones(undefined,2,now).length,0)
 assert.deepEqual(model.saveMilestones(undefined,3,now),[{count:3,availableAt:(Math.floor(now/day)+1)*day}])
 assert.equal(model.saveMilestones(undefined,6,now).length,0)
 await comments.recordCommentNotice(key,'a'.repeat(64),previous,profile(B),now)
 await comments.recordCommentNotice(key,'a'.repeat(64),previous,profile(B),now)
 await comments.recordCommentNotice(key,'b'.repeat(64),previous,profile(A),now)
 await comments.recordCommentNotice(otherKey,'c'.repeat(64),previous,profile(B),now)
 assert.equal((await comments.readCommentNotices()).entries.length,3)
 await comments.recordCommentNotice(badgeKey,'d'.repeat(64),previous,profile(B),now)
 assert.equal((await call(null)).status,401)
 assert.equal((await call(A,{action:'read'},'https://evil.test')).status,403)
 let {data}=await call(A)
 assert.ok(data.unread>=9)
 for(const type of ['like','repost','save','comment','player-follow','channel-follow','community-join','community-post','community-reply','play-date-scheduled','play-date-cancelled'])assert.ok(data.items.some(e=>e.type===type),type)
 assert.ok(data.items.some(e=>e.type==='profile-follow'));assert.ok(data.items.some(e=>e.type==='badge-comment'&&e.href.includes('/badge/game%3Aelden-ring/legacy')));
 assert.equal(data.items.find(e=>e.type==='like').count,2)
 assert.equal(data.items.find(e=>e.type==='repost').count,1)
 assert.equal(data.items.find(e=>e.type==='save').count,3)
 assert.equal(data.items.find(e=>e.type==='comment').count,1)
 const dm=data.items.find(e=>e.type==='mention')
 assert.ok(dm&&dm.direct&&dm.href==='/watch/'+mention.id&&dm.actor.name==='Creator D'&&dm.actor.avatar===mention.channelAvatar)
 assert.equal(dm.count,1)
 assert.equal(data.items.filter(e=>e.type==='mention').length,1)
 assert.ok(data.items.some(e=>e.type==='community-mention'&&e.direct))
 assert.ok(data.items.find(e=>e.type==='community-reply').direct)
 assert.ok(data.items.find(e=>e.type==='comment').direct)
 assert.equal(notifications.mentionsHandle('email owner@example.com or https://x.com/@owner','owner'),false)
 assert.equal(notifications.mentionsHandle('(@OWNER), hello','owner'),true)
 recipient.history.username=[new Date(now-1000).toISOString()]
 assert.ok((await call(A)).data.items.every(e=>e.kind!=='mentions'),'old handle must not notify new holder')
 recipient.history.username=[]

 assert.equal(data.items.filter(e=>e.type==='channel-follow').length,2)
 const output=JSON.stringify(data)
 for(const secret of ['SECRET_SAVER','PRIVATE_','SECRET_HIDDEN','Removed title','Unrelated post',player(B),profile(B),A,B,C,D,'fake-member-hash','a'.repeat(64)])assert.ok(!output.includes(secret),secret)
 const first=data.items.find(e=>e.type==='like')
 conflict=true
 let marked=await call(A,{action:'mark',id:first.id,at:first.at})
 assert.equal(marked.data.items.find(e=>e.id===first.id).unread,false)
 assert.equal((await call(A,{action:'read',summary:true})).data.items,undefined)
 assert.equal((await call(B,{action:'mark',id:first.id,at:first.at})).status,404)
 const invited=(await call(C)).data;assert.ok(!invited.items.some(e=>e.type.startsWith('play-date')));assert.equal(invited.items.filter(e=>e.type==='community-invite').length,2);assert.ok(invited.items.some(e=>e.type==='community-invite'&&e.href==='/communities/invite-club'));assert.ok(invited.items.some(e=>e.type==='community-invite'&&e.href==='/communities/private-party'));assert.ok(!data.items.some(e=>e.type==='community-invite'));
 const b=(await call(B)).data;assert.ok(!b.items.some(e=>e.type.startsWith('play-date')));assert.ok(!b.items.some(e=>e.type==='community-invite'));assert.ok(!b.items.some(e=>['like','repost','save','comment','channel-follow','community-join'].includes(e.type)))
 assert.ok(b.items.some(e=>e.type==='community-post')===false,'joined after owner discussion')
 const all=await call(A,{action:'markAll',through:now})
 assert.equal(all.data.unread,0)
 const pref=await call(A,{action:'preferences',preferences:{communities:false}})
 assert.ok(pref.data.items.every(e=>e.kind!=='communities'))
 assert.equal((await call(A)).data.preferences.communities,false)
 assert.equal((await call(B)).data.preferences.communities,true)
 adult=false
 const teen=(await call(A)).data
 assert.ok(teen.items.every(e=>e.title!==p.title&&e.kind!=='communities'&&e.kind!=='comments'&&e.kind!=='mentions'))
 adult=true
 community.members=[community.members[0]]
 const invitation={...community,slug:'invite-club',name:'Invite Club',mode:'free',members:[{...owner,role:'owner',joined:now-day}],posts:[],playDates:[],invites:[{target:profile(C),by:profile(A),at:previous}]}
set('community/creator-communities-v1.json',{communities:[community,invitation]})

 assert.ok((await call(B)).data.items.every(e=>e.kind!=='communities'))
 eligible=[other,managed]
 assert.ok((await call(A)).data.items.every(e=>e.title!==p.title))
 available=false;assert.equal((await call(A)).status,503)
 console.log('Notifications passed: source grouping, true confirmed comment deduplication, private-save delay, self/hidden/age exclusion, member access, isolated read state, categories and auth.')
})().catch(e=>{console.error(e);process.exit(1)})
