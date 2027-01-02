import 'server-only'
import {get,put} from '@/lib/private-storage'
import {createHash} from 'node:crypto'
import {readPublicCatalog,postPath,channelPath,type PublicPost} from './gallery-posts'
import {getPublicProfile,profileIdFromUser} from './public-profile'
import {validPublicId,type ProfileDetails} from './profile'
import {contentAllowed,type Audience} from './age'
import {readCommunities,visibleCommunity} from './communities'
import {readCommentNotices} from './comment-notices'
import {noticeWindow,noticeDay,type ActorNotices,type SaveNotice} from './notification-events'
import {repostKey} from './repost-discovery'
export const noticeKinds=['follows','engagement','comments','communities','mentions'] as const
export type NoticeKind=typeof noticeKinds[number]
type Event={id:string;kind:NoticeKind;type:string;at:number;title:string;text:string;href:string;count:number;direct?:boolean;actor?:{name:string;username:string;avatar?:string}}
type Preferences=Record<NoticeKind,boolean>
type ReadState={through:number;read:Record<string,number>;preferences:Preferences}
type Timeline={reactions?:Record<string,{liked:string[];videos:string[];noticeLikes?:ActorNotices;noticeSaves?:SaveNotice[]}>,following?:Record<string,string[]>,followNotices?:Record<string,ActorNotices>,shares?:{player:string;id:string;key:string;time:number}[]}
type Channel={members:string[];manager?:string;noticeFollows?:ActorNotices}
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
const defaults=():Preferences=>({follows:true,engagement:true,comments:true,communities:true,mentions:true})
const validTime=(t:unknown,now:number):t is number=>typeof t==='number'&&Number.isFinite(t)&&t>now-noticeWindow&&t<=now
async function readBlob<T>(path:string,empty:T){const b=await get(path,{access:'private',useCache:false});return {data:b?.stream?await new Response(b.stream).json() as T:empty,etag:b?.blob.etag}}
function grouped(kind:NoticeKind,type:string,key:string,at:number,title:string,text:string,href:string,count=1):Event{
 // Stable per target and UTC day. No actor ID, receipt or private identity
 // makes it into a notification ID, URL, or payload.
 return {id:digest([type,key,Math.floor(at/noticeDay)].join(':')),kind,type,at,title,text,href,count}
}
const countText=(n:number,singular:string,plural:string)=>n+' '+(n===1?singular:plural)
const postTitle=(p:PublicPost)=>p.title.slice(0,160)
// Match only standalone handles in text, never in a URL or email. Binding to
// the date the recipient acquired their current username prevents old posts
// from notifying a new holder of the same handle.
function mentionTarget(p:ProfileDetails|null|undefined){
 if(!p||!(/^[a-z0-9_]{3,20}$/).test(p.username))return null
 const dates=[p.createdAt,p.trackingSince,...(p.history?.username||[])].map(x=>Date.parse(x||'')).filter(Number.isFinite)
 return dates.length?{username:p.username,since:Math.max(...dates)}:null
}
export function mentionsHandle(value:string|undefined,username:string){
 if(typeof value!=='string')return false
 const text=value.slice(0,20000).replace(/https?:\/\/\S+/gi,' ')
 return [...text.matchAll(/(?:^|[^\p{L}\p{N}_@.\/-])@([a-z0-9_]{3,20})(?![\p{L}\p{N}_])/giu)].some(m=>m[1].toLowerCase()===username)
}
function publicActor(p:PublicPost):Event['actor']{
 if(!p.profileId||!validPublicId(p.profileId)||!p.username||!(/^[a-z0-9_]{3,20}$/).test(p.username))return undefined
 const avatar=typeof p.channelAvatar==='string'&&p.channelAvatar.match(/^\/profile-avatar\/([a-f0-9]{64})\?v=\d{1,8}$/)?.[1]===p.profileId?p.channelAvatar:undefined
 return {name:(p.channelLabel||p.username).slice(0,40),username:p.username,...(avatar?{avatar}:{})}
}

export function deriveNotifications({uid,audience,posts,timeline,channels,communities,comments,profileFollows=[],recipient=null,now=Date.now()}:{uid:string;audience:Audience;posts:PublicPost[];timeline:Timeline;channels:[string,Channel][];communities:Awaited<ReturnType<typeof readCommunities>>['state']['communities'];comments:Awaited<ReturnType<typeof readCommentNotices>>['entries'];profileFollows?:{from:string;to:string;at:number}[];recipient?:ProfileDetails|null;now?:number}){
 const me=digest('aempy-player:user:'+uid).slice(0,20),profile=profileIdFromUser(uid)
 const managed=new Set(channels.filter(([,c])=>c.manager===uid).map(([name])=>name))
 const eligible=posts.filter(p=>contentAllowed(p,audience))
 const own=eligible.filter(p=>p.profileId===profile||managed.has(p.channel))
 const mine=new Map(own.map(p=>[repostKey(p),p]))
 const ownedChannels=new Set(own.map(p=>p.channel))
 const groups=new Map<string,Event>()
 const add=(e:Event)=>{if(!validTime(e.at,now))return;const previous=groups.get(e.id);if(previous){previous.count+=e.count;previous.at=Math.max(previous.at,e.at);previous.direct=previous.direct||e.direct}else groups.set(e.id,e)}
 function actorEvents(entry:ActorNotices|undefined,active:(actor:string)=>boolean,create:(at:number)=>Event){
  for(const [actor,at] of Object.entries(entry||{}))if(validTime(at,now)&&active(actor))add(create(at))
 }
 for(const [key,p] of mine){
  const row=timeline.reactions?.[key]
  const title=postTitle(p),href=postPath(p)
  if(row){
   actorEvents(row.noticeLikes,actor=>actor!==me&&row.liked.includes(actor),at=>grouped('engagement','like',key,at,title,'liked your post',href))
   const save=(row.noticeSaves||[]).filter(s=>validTime(s.availableAt,now)&&row.videos.length>=s.count).sort((a,b)=>b.count-a.count)[0]
   if(save)add(grouped('engagement','save',key+':'+save.count,save.availableAt,title,'Your post reached a private-save milestone',href,save.count))
  }
 }
 const seen=new Set<string>()
 for(const share of timeline.shares||[]){
  const p=mine.get(share.key)
  if(!p||p.id!==share.id||share.player===me||seen.has(share.key+':'+share.player)||!validTime(share.time,now))continue
  seen.add(share.key+':'+share.player);add(grouped('engagement','repost',share.key,share.time,postTitle(p),'reposted your post',postPath(p)))
 }
 // A follow of a pseudonymous player is a current relationship, not a public
 // identity disclosure; only the owner of that authenticated player receives it.
 actorEvents(timeline.followNotices?.[me],actor=>actor!==me&&!!timeline.following?.[actor]?.includes(me),at=>grouped('follows','player-follow',me,at,'Your public collection','followed your player profile','/collections/player/'+me))
 for(const [name,row] of channels){
  if(!ownedChannels.has(name)||row.manager&&row.manager!==uid)continue
  const self=digest('member:'+uid+':'+name)
  actorEvents(row.noticeFollows,actor=>actor!==self&&row.members.includes(actor),at=>grouped('follows','channel-follow',name,at,own.find(p=>p.channel===name)?.channelLabel||name,'followed your profile or source',channelPath(name)))
 }
 if(audience==='adult'){
  const target=mentionTarget(recipient)
  // Only member-created, currently visible posts: no curated material,
  // external content, private drafts, or removed posts.
  if(target)for(const p of eligible){
   if(!p.profileId||p.profileId===profile||!validPublicId(p.profileId)||!validTime(p.created,now)||p.created<target.since)continue
   if(mentionsHandle(p.title,target.username)||mentionsHandle(p.description,target.username)){
    add({...grouped('mentions','mention',repostKey(p)+':'+profile,p.created,postTitle(p),'',postPath(p)),direct:true,actor:publicActor(p)})
   }
  }
  for(const follow of profileFollows)if(follow.to===profile&&follow.from!==profile)add(grouped('follows','profile-follow',profile,follow.at,'Your Aempy profile','followed your profile','/profile/'+profile))
  const receipts=new Set<string>()
  for(const c of comments){
   const p=mine.get(c.key)
   if(!validTime(c.at,now)||c.actor===profile||receipts.has(c.id))continue
   const badge=c.key.match(/^badge:([a-f0-9]{64}):((?:game|show):[a-z0-9][a-z0-9-]{0,99}):(legacy|[a-f0-9]{32})$/)
   if(badge&&badge[1]===profile){receipts.add(c.id);add(grouped('comments','badge-comment',c.key,c.at,'Your interest badge','left a confirmed paid comment','/profile/'+profile+'/badge/'+encodeURIComponent(badge[2])+'/'+badge[3]+'?comments='+encodeURIComponent(c.key)));continue}
   if(!p)continue
   receipts.add(c.id);add(grouped('comments','comment',c.key,c.at,postTitle(p),'left a confirmed paid comment',postPath(p)+'?comments='+encodeURIComponent(p.id)))
  }
  for(const c of communities){
   if((c.audience||'adult')!==audience)continue
   if(!visibleCommunity(c))continue
   const member=c.members.find(m=>m.id===profile)
   if(!member&&(c.review==='approved'||c.visibility==='invite')&&!c.banned?.includes(profile)){
    const invite=(c.invites||[]).find(i=>i.target===profile&&c.members.some(m=>m.id===i.by&&(m.role==='owner'||m.role==='moderator'))&&i.at>now-30*86400000&&validTime(i.at,now))
    if(invite)add(grouped('communities','community-invite',c.slug,invite.at,c.name,'invited you to join','/communities/'+c.slug))
   }
   if(!member||c.banned?.includes(profile))continue
   const manager=member.role==='owner'||member.role==='moderator',href='/communities/'+c.slug
   if(manager)for(const m of c.members)if(m.id!==profile&&m.joined>=member.joined)add(grouped('communities','community-join',c.slug,m.joined,c.name,'joined your community',href))
   // Only current members receive date changes, subject to their existing
   // Communities notification preference. No date title, RSVP or location
   // information is copied into the notification.
   for(const d of c.playDates||[]){
    if(d.hidden||d.updatedBy===profile||d.updated<member.joined||!validTime(d.updated,now)||(!d.cancelled&&d.start+d.duration*60000<=now))continue
    const type=d.cancelled?'play-date-cancelled':d.updated!==d.created?'play-date-updated':'play-date-scheduled'
    add(grouped('communities',type,c.slug+':'+d.id+':'+d.updated,d.updated,c.name,'',href+'#partyPlayDates'))
   }
   for(const post of c.posts){
    if(post.hidden||post.author.id===profile||post.created<member.joined||!validTime(post.created,now))continue
    if(post.replyTo){
     const root=c.posts.find(p=>p.id===post.replyTo&&!p.hidden)
     if(root&&(manager||root.author.id===profile))add({...grouped('communities','community-reply',c.slug,post.created,c.name,'new replies in your community',href),direct:root.author.id===profile})
     if(!root)continue
     if(target&&root.author.id!==profile&&post.created>=target.since&&(mentionsHandle(post.title,target.username)||mentionsHandle(post.body,target.username)))add({...grouped('mentions','community-mention',c.slug+':'+post.id+':'+profile,post.created,c.name,'',href),direct:true})
    }else{
     add(grouped('communities','community-post',c.slug,post.created,c.name,'new discussions in your community',href))
     if(target&&post.created>=target.since&&(mentionsHandle(post.title,target.username)||mentionsHandle(post.body,target.username)))add({...grouped('mentions','community-mention',c.slug+':'+post.id+':'+profile,post.created,c.name,'',href),direct:true})
    }
   }
  }
 }
 return [...groups.values()].sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id)).slice(0,200)
}
const pathFor=(uid:string)=>'notifications/preferences/'+digest('aempy-notification:'+uid)+'.json'
async function readSettings(uid:string){
 const {data,etag}=await readBlob<Partial<ReadState>>(pathFor(uid),{})
 const prefs=defaults()
 for(const key of noticeKinds)if(typeof data.preferences?.[key]==='boolean')prefs[key]=data.preferences[key]
 return {state:{through:Number.isFinite(data.through)?Number(data.through):0,read:data.read||{},preferences:prefs},etag}
}
async function sourceEvents(uid:string,audience:Audience,now:number){
 const [catalog,timeline,channels,communities,comments,profileFollows,recipient]=await Promise.all([readPublicCatalog(),readBlob<Timeline>('community/reposts.json',{}),readBlob<[string,Channel][]>('community/subscriptions.json',[]),audience==='adult'?readCommunities():Promise.resolve({state:{communities:[]}}),audience==='adult'?readCommentNotices():Promise.resolve({entries:[]}),audience==='adult'?(await import('./profile-social')).readProfileFollows().catch(()=>({rows:[]})):Promise.resolve({rows:[]}),audience==='adult'?getPublicProfile(profileIdFromUser(uid)).catch(()=>null):Promise.resolve(null)])
 if(!catalog.available||!Array.isArray(channels.data)||!Array.isArray(communities.state.communities))throw Error('Activity temporarily unavailable.')
 return deriveNotifications({uid,audience,posts:catalog.posts,timeline:timeline.data,channels:channels.data,communities:communities.state.communities,comments:comments.entries,profileFollows:profileFollows.rows,recipient,now})
}
function format(e:Event){
 let message:string
 if(e.type==='mention')message=e.actor?e.actor.name+' mentioned you in a post.':'You were mentioned in a post.'
 else if(e.type==='community-mention')message='You were mentioned in a party discussion.'
 else if(e.type==='save')message='Your post reached '+e.count+' total saves. Saver identities are private.'
 else if(e.type==='like')message=countText(e.count,'person','people')+' liked your post.'
 else if(e.type==='repost')message=countText(e.count,'person','people')+' reposted your post.'
 else if(e.type==='player-follow'||e.type==='channel-follow')message=countText(e.count,'new follower','new followers')+' followed '+(e.type==='player-follow'?'your player profile.':'your profile or source.')
 else if(e.type==='profile-follow')message=countText(e.count,'person','people')+' followed your profile.'
 else if(e.type==='badge-comment')message=countText(e.count,'confirmed paid badge comment','confirmed paid badge comments')+' received.'
 else if(e.type==='comment')message=countText(e.count,'confirmed paid comment','confirmed paid comments')+' received.'
 else if(e.type==='play-date-scheduled')message='A play date was scheduled. RSVP in your party.'
 else if(e.type==='play-date-updated')message='A play date changed. Review the time and RSVP again if needed.'
 else if(e.type==='play-date-cancelled')message='A play date was cancelled.'
 else if(e.type==='community-invite')message='You were invited to join this community. Review it before joining.'
 else if(e.type==='community-join')message=countText(e.count,'new member','new members')+' joined your community.'
 else if(e.type==='community-reply')message=countText(e.count,'new reply','new replies')+' in your community.'
 else message=countText(e.count,'new discussion','new discussions')+' in your community.'
 return {id:e.id,kind:e.kind,type:e.type,title:e.title,message,href:e.href,at:e.at,count:e.count,direct:!!e.direct||e.kind==='comments',...(e.actor?{actor:e.actor}:{})}
}
export async function notifications(uid:string,audience:Audience,action:Record<string,unknown>){
 const now=Date.now()
 const events=await sourceEvents(uid,audience,now)
 const valid=new Map(events.map(e=>[e.id,e]))
 for(let i=0;i<5;i++){
  const {state,etag}=await readSettings(uid)
  let changed=false
  if(action.action==='mark'){
   const e=typeof action.id==='string'?valid.get(action.id):null
   if(!e)return {status:404,data:{error:'Notification is no longer available.'}}
   // Mark only the rendered version. A newer event between click and save
   // remains unread. Never accept a timestamp beyond the server event.
   const shown=typeof action.at==='number'&&Number.isFinite(action.at)?Math.min(e.at,action.at):e.at
   state.read[e.id]=Math.max(state.read[e.id]||0,shown);changed=true
  }else if(action.action==='markAll'){
   state.through=Math.max(state.through,typeof action.through==='number'&&Number.isFinite(action.through)?Math.min(now,action.through):now);changed=true
  }else if(action.action==='preferences'){
   if(!action.preferences||typeof action.preferences!=='object')return {status:400,data:{error:'Invalid preferences.'}}
   const p=action.preferences as Record<string,unknown>
   for(const k of noticeKinds)if(typeof p[k]==='boolean')state.preferences[k]=p[k]
   changed=true
  }
  if(changed){
   state.read=Object.fromEntries(Object.entries(state.read).filter(([,t])=>Number.isFinite(t)&&t>now-noticeWindow&&t>state.through).sort((a,b)=>b[1]-a[1]).slice(0,200))
   try{await put(pathFor(uid),JSON.stringify(state),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag})}
   catch{if(i===4)throw Error('Could not update notifications.');continue}
  }
  const items=events.filter(e=>state.preferences[e.kind]).map(e=>({...format(e),unread:e.at>Math.max(state.through,state.read[e.id]||0)}))
  return {status:200,data:{unread:items.filter(e=>e.unread).length,preferences:state.preferences,through:now,...(action.summary===true?{}:{items})}}
 }
 throw Error('Could not update notifications.')
}
