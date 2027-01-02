import 'server-only'
import {get,put} from '@/lib/private-storage'
import {randomUUID} from 'node:crypto'

export const communityCategories=['Gaming','Anime','Movies','AI entertainment','Trading cards','Other'] as const
type Category=typeof communityCategories[number]
type Role='owner'|'moderator'|'member'
type PartyAudience='adult'|'teen'
type Person={id:string;name:string;username:string}
type Member=Person&{role:Role;joined:number;discussionSeen?:string}
type Post={id:string;author:Person;title:string;body:string;created:number;hidden?:boolean;replyTo?:string}
type ResponseChoice='going'|'maybe'|'declined'
type PlayDate={id:string;name:string;start:number;duration:number;format:'online'|'in-person';organizer:string;created:number;updated:number;updatedBy:string;cancelled?:boolean;hidden?:boolean;rsvps:{id:string;choice:ResponseChoice}[]}
type Report={id:string;postId?:string;playDateId?:string;by:string;reason:string;created:number;resolved?:boolean}
export type Community={titleKey?:string;audience?:PartyAudience;maxMembers?:number|null;visibility?:'public'|'invite';slug:string;name:string;description:string;rules:string;category:Category;mode:'free'|'paid';priceCents:number;owner:Person;created:number;updated:number;review:'pending'|'approved'|'hidden';archived:boolean;members:Member[];banned:string[];posts:Post[];reports:Report[];playDates?:PlayDate[];invites?:{target:string;by:string;at:number}[]}
type State={communities:Community[]}
const PATH='community/creator-communities-v1.json'
const reserved=new Set(['api','create','new','admin','studio','support','aempy','collections','communities','settings','login','account','official','help','search','mine','title'])
export const validSlug=(s:unknown):s is string=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{2,39}$/.test(s)&&!s.endsWith('-')&&!s.includes('--')&&!reserved.has(s)
const clean=(x:unknown,min:number,max:number)=>typeof x==='string'&&x.trim().length>=min&&x.trim().length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\p{Cf}]/u.test(x)?x.trim():null
const line=(x:unknown,min:number,max:number)=>typeof x==='string'&&!/[\r\n\t]/.test(x)?clean(x,min,max):null
export const communityReasons=['Spam or scam','Harassment or hate','Copyright concern','Sexual or unsafe content','Threat or violence','Other policy concern']
function settings(x:Record<string,unknown>){
 const limit=x.maxMembers==null?null:typeof x.maxMembers==='number'&&Number.isInteger(x.maxMembers)&&x.maxMembers>=1&&x.maxMembers<=500?x.maxMembers:undefined
 const name=line(x.name,3,60),description=clean(x.description,20,500),rules=clean(x.rules,10,1200)
 const category=communityCategories.find(c=>c===x.category)
 const mode:Community['mode']|null=x.mode==='paid'?'paid':x.mode==='free'?'free':null
 const priceCents=mode==='paid'&&Number.isInteger(x.priceCents)&&Number(x.priceCents)>=100&&Number(x.priceCents)<=10000?Number(x.priceCents):mode==='free'?0:null
 return name&&description&&rules&&category&&mode&&priceCents!==null&&limit!==undefined?{name,description,rules,category,mode,priceCents,maxMembers:limit}:null
}
export async function readCommunities(){
 const blob=await get(PATH,{access:'private',useCache:false})
 const state:State=blob?.stream?await new Response(blob.stream).json():{communities:[]}
 if(!state||!Array.isArray(state.communities))throw Error('Invalid community store')
 return {state,etag:blob?.blob.etag}
}
export function visibleCommunity(c:Community){return !c.archived&&c.review!=='hidden'}
export const listedCommunity=(c:Community)=>visibleCommunity(c)&&c.visibility!=='invite'&&c.audience!=='teen'
export function partyInvitation(c:Community,id:string,now=Date.now()){
 return !(c.banned||[]).includes(id)&&(c.invites||[]).some(i=>i.target===id&&i.at>now-30*86400000&&i.at<=now&&c.members.some(m=>m.id===i.by&&['owner','moderator'].includes(m.role)))
}
export function partyAccessible(c:Community,id:string,now=Date.now()){
 return c.visibility!=='invite'||c.members.some(m=>m.id===id)||partyInvitation(c,id,now)
}
export function publicCommunity(c:Community){
 return {slug:c.slug,...(c.titleKey?{titleKey:c.titleKey}:{}),visibility:c.visibility||'public',name:c.name,description:c.description,rules:c.rules,category:c.category,mode:c.mode,priceCents:c.priceCents,owner:{id:c.owner.id,name:c.owner.name,username:c.owner.username},memberCount:c.members.length,maxMembers:c.maxMembers??null,full:c.maxMembers!=null&&c.members.length>=c.maxMembers,created:c.created,review:c.review,archived:c.archived,checkoutAvailable:false}
}
const DAY=86400000
const dateChoices=['going','maybe','declined'] as const
const durations=[30,60,90,120,180,240,360,480]
const endOf=(d:PlayDate)=>d.start+d.duration*60000
function dateFields(x:Record<string,unknown>,now:number){
 const name=line(x.name,3,80),start=x.start,duration=x.duration,format=x.format
 if(!name||typeof start!=='number'||!Number.isSafeInteger(start)||start<now+60000||start>now+180*DAY||typeof duration!=='number'||!durations.includes(duration)||(format!=='online'&&format!=='in-person'))return null
 return {name,start,duration,format:format as PlayDate['format']}
}
function nextPlayDate(c:Community,now:number){
 if(!visibleCommunity(c))return null
 const event=(c.playDates||[]).filter(d=>!d.cancelled&&!d.hidden&&d.start>now).sort((a,b)=>a.start-b.start)[0]
 return event?{start:event.start,name:event.name}:null
}
function memberDates(c:Community,person:Person,manager:boolean,now:number){
 const members=new Map(c.members.map(m=>[m.id,m]))
 return (c.playDates||[]).filter(d=>!d.hidden&&(d.cancelled?d.updated>now-7*DAY:endOf(d)>now)).sort((a,b)=>Number(!!a.cancelled)-Number(!!b.cancelled)||a.start-b.start).map(d=>{
  const rsvps=(d.rsvps||[]).filter(r=>members.has(r.id))
  return {id:d.id,name:d.name,start:d.start,duration:d.duration,format:d.format,updated:d.updated,cancelled:!!d.cancelled,
   organizer:members.get(d.organizer)?.name||'Former member',response:rsvps.find(r=>r.id===person.id)?.choice||null,
   going:rsvps.filter(r=>r.choice==='going').length,maybe:rsvps.filter(r=>r.choice==='maybe').length,
   attendees:rsvps.filter(r=>r.choice==='going').slice(0,8).map(r=>({id:r.id,name:members.get(r.id)!.name})),
   canManage:!d.cancelled&&d.start>now&&(manager||d.organizer===person.id),canRespond:!d.cancelled&&d.start>now}
 })
}
function removeDateResponses(c:Community,id:string){for(const d of c.playDates||[])d.rsvps=d.rsvps.filter(r=>r.id!==id)}
function visibleDiscussion(c:Community,p:Post){
 return !p.hidden&&(!p.replyTo||c.posts.some(q=>q.id===p.replyTo&&!q.hidden))
}
// The private per-membership cursor is a post ID, not a client clock.
// The array is newest first and retains removed posts, so a new discussion
// arriving after an earlier snapshot cannot accidentally be marked read.
function unreadDiscussions(c:Community,member:Member){
 if(!visibleCommunity(c)||c.banned.includes(member.id))return 0
 const seen=member.discussionSeen?c.posts.findIndex(p=>p.id===member.discussionSeen):-1
 return c.posts.slice(0,seen<0?c.posts.length:seen).filter(p=>p.created>=member.joined&&p.author.id!==member.id&&visibleDiscussion(c,p)).length
}
export function communityDetail(c:Community,person:Person,now=Date.now()){
 const membership=c.members.find(m=>m.id===person.id),role=membership?.role
 const active=visibleCommunity(c)
 const manage=active&&(role==='owner'||role==='moderator')
 const access=active&&!!role&&!c.banned.includes(person.id)
 return {...publicCommunity(c),...(c.audience==='teen'?{onlineOnly:true,discussionEnabled:false}:{}),invited:partyInvitation(c,person.id),role:role||null,banned:c.banned.includes(person.id),...(access?{discussionCursor:membership&&unreadDiscussions(c,membership)>0?c.posts.find(p=>visibleDiscussion(c,p))?.id||null:null}:{}),posts:access&&c.audience!=='teen'?c.posts.filter(p=>visibleDiscussion(c,p)).map(p=>({id:p.id,author:p.author,title:p.title,body:p.body,created:p.created,replyTo:p.replyTo,canRemove:manage||p.author.id===person.id})):[],members:manage||access&&!!c.titleKey?c.members.map(m=>({id:m.id,name:m.name,username:m.username,role:m.role})):[],reports:manage?c.reports.filter(r=>!r.resolved).map(r=>({id:r.id,postId:r.postId,playDateId:r.playDateId,reason:r.reason,created:r.created})):[],playDates:access?memberDates(c,person,manage,now):[]}
}
type Outcome={status:number;data:unknown;changed?:boolean}
const fail=(status:number,error:string):Outcome=>({status,data:{error}})
const done=(data:unknown,changed=false):Outcome=>({status:200,data,changed})
const detail=(c:Community,p:Person,changed=false,now=Date.now())=>done({community:communityDetail(c,p,now)},changed)
// All mutations act on a private, conditional-write store. No user-supplied role,
// payment state, member ID or author identity may grant access.
export function communityAction(state:State,p:Person,x:Record<string,unknown>,now=Date.now(),titleKeys:ReadonlySet<string>=new Set(),targetKeys:ReadonlySet<string>=new Set(),audience:PartyAudience='adult'):Outcome{
 const list=state.communities
 const eligible=(c:Community)=>(c.audience||'adult')===audience
 if(x.action==='mine')return done({communities:list.filter(c=>eligible(c)&&c.members.some(m=>m.id===p.id)&&(visibleCommunity(c)||c.owner.id===p.id)).map(c=>({...publicCommunity(c),role:c.members.find(m=>m.id===p.id)!.role,unreadDiscussions:unreadDiscussions(c,c.members.find(m=>m.id===p.id)!),nextPlayDate:nextPlayDate(c,now)})),invitations:list.filter(c=>eligible(c)&&visibleCommunity(c)&&!c.members.some(m=>m.id===p.id)&&partyInvitation(c,p.id,now)).map(publicCommunity)})
 if(x.action==='titleParties')return done({parties:list.filter(c=>eligible(c)&&c.titleKey===x.titleKey&&visibleCommunity(c)&&partyAccessible(c,p.id,now)&&(audience==='adult'||c.review==='approved'||c.members.some(m=>m.id===p.id))).map(c=>({...publicCommunity(c),role:c.members.find(m=>m.id===p.id)?.role||null,invited:partyInvitation(c,p.id,now)}))})
 if(x.action==='create'||x.action==='createParty'){
  const isParty=x.action==='createParty',visibility=x.visibility==='invite'?'invite':x.visibility==='public'?'public':null
  if(isParty&&(typeof x.titleKey!=='string'||!titleKeys.has(x.titleKey)||!visibility))return fail(403,'Join the title community before creating a party.')
  if(audience==='teen'&&(!isParty||x.mode!=='free'||visibility!=='public'))return fail(403,'This account can create free peer parties.')
  const values=settings(isParty?{...x,description:typeof x.description==='string'&&x.description.trim()?x.description:'A party for people who enjoy this title.',rules:typeof x.rules==='string'&&x.rules.trim()?x.rules:'Be kind, keep personal details private and follow Aempy community guidelines.'}:x)
  const slug=typeof x.slug==='string'&&x.slug?x.slug:isParty&&values?(values.name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,28).replace(/-$/,'')||'party')+'-'+randomUUID().slice(0,8):x.slug
  if(!values||!validSlug(slug)||x.accept!==true)return fail(400,'Complete the community details and accept the rules.')
  if(list.some(c=>c.slug===slug))return fail(409,'That community URL is already taken.')
  if(list.length>=500||list.filter(c=>c.owner.id===p.id).length>=5)return fail(429,'Community creation limit reached.')
  const c:Community={...values,...(isParty?{titleKey:String(x.titleKey),visibility:visibility!,audience}:{}),slug:slug as string,owner:p,created:now,updated:now,review:'pending',archived:false,members:[{...p,role:'owner',joined:now}],posts:[],banned:[],reports:[]}
  list.push(c);return detail(c,p,true)
 }
 if(!validSlug(x.slug))return fail(404,'Community not found.')
 const c=list.find(c=>c.slug===x.slug)
 if(!c||!eligible(c)||audience==='teen'&&c.review!=='approved'&&!c.members.some(m=>m.id===p.id))return fail(404,'Community not found.')
 const member=c.members.find(m=>m.id===p.id),owner=member?.role==='owner',manager=owner||member?.role==='moderator'
 if(!partyAccessible(c,p.id,now)||!visibleCommunity(c)&&!owner)return fail(404,'Community not found.')
 if(x.action==='read')return detail(c,p)
 if(c.review==='hidden')return fail(403,'Aempy moderation has restricted this community.')
 if(x.action==='archive'){
  if(!owner||typeof x.value!=='boolean')return fail(403,'Only the owner can archive or restore.')
  c.archived=x.value;c.updated=now;return detail(c,p,true)
 }
 if(c.archived)return fail(403,'This community is archived.')
 if(x.action==='settings'){
  if(!owner)return fail(403,'Only the owner can edit community settings.')
  // Do not change access terms of existing members or grant paid membership.
  const values=settings({...x,mode:c.mode,maxMembers:Object.hasOwn(x,'maxMembers')?x.maxMembers:c.maxMembers})
  if(!values||x.accept!==true)return fail(400,'Check the settings and confirm the rules.')
  if(values.maxMembers!==null&&values.maxMembers<c.members.length)return fail(400,'The member limit cannot be below the current member count.')
  Object.assign(c,values,{review:'pending',updated:now});return detail(c,p,true)
 }
 if(x.action==='invite'){
  if(audience==='teen')return fail(403,'Teen parties use reviewed peer listings.')
  if(!manager||c.review!=='approved'&&c.visibility!=='invite')return fail(403,'Only owners or moderators of approved communities can send invitations.')
  if(c.titleKey&&!targetKeys.has(c.titleKey))return fail(403,'This member has not joined the title community or does not accept invitations.')
  if(typeof x.target!=='string'||!/^[a-f0-9]{64}$/.test(x.target)||x.target===p.id||c.banned.includes(x.target)||c.members.some(m=>m.id===x.target))return fail(400,'This member cannot be invited.')
  const recent=(c.invites||[]).filter(i=>i.at>now-30*86400000)
  if(recent.some(i=>i.target===x.target))return done({invited:true})
  if(recent.length>=100||recent.filter(i=>i.by===p.id&&i.at>now-86400000).length>=5||list.reduce((n,g)=>n+(g.invites||[]).filter(i=>i.by===p.id&&i.at>now-86400000).length,0)>=10)return fail(429,'Daily invitation limit reached.')
  c.invites=[...recent,{target:x.target,by:p.id,at:now}]
  return done({invited:true},true)
 }
 if(x.action==='join'){
  if(member)return detail(c,p)
  if(c.banned.includes(p.id))return fail(403,'Membership is unavailable.')
  if(c.titleKey&&!titleKeys.has(c.titleKey))return fail(403,'Join the title community before joining a party.')
  if(c.visibility==='invite'&&!partyInvitation(c,p.id,now))return fail(404,'Party not found.')
  if(c.mode==='paid')return fail(409,'Paid memberships are not available yet. No charge has been made.')
  if(c.maxMembers!=null&&c.members.length>=c.maxMembers)return fail(409,'This party is full.')
  if(c.members.length>=500||list.filter(row=>row.members.some(m=>m.id===p.id)).length>=100)return fail(429,'Membership limit reached.')
  c.members.push({...p,role:'member',joined:now,...(c.posts[0]?{discussionSeen:c.posts[0].id}:{})});if(c.invites)c.invites=c.invites.filter(i=>i.target!==p.id);return detail(c,p,true)
 }
 if(x.action==='report'){
  const reason=communityReasons.find(r=>r===x.reason)
  const post=x.postId?c.posts.find(q=>q.id===x.postId&&!q.hidden):null
  const playDate=x.playDateId?(c.playDates||[]).find(d=>d.id===x.playDateId&&!d.hidden):null
  if(!reason||(x.postId&&(!member||!post))||(x.playDateId&&(!member||!playDate||x.postId)))return fail(400,'Select a valid report reason.')
  const postId=post?.id,playDateId=playDate?.id
  if(c.reports.some(r=>r.by===p.id&&r.postId===postId&&r.playDateId===playDateId&&!r.resolved))return done({reported:true})
  if(c.reports.length>=200||c.reports.filter(r=>r.by===p.id&&r.created>now-86400000).length>=10)return fail(429,'Report limit reached. Use Help & safety for urgent concerns.')
  c.reports.push({id:randomUUID(),by:p.id,reason,postId,playDateId,created:now});return done({reported:true},true)
 }
 if(!member)return fail(403,'Join the community to participate.')
 if(audience==='teen'&&['post','readDiscussions'].includes(String(x.action)))return fail(403,'Discussion posting is not enabled for these parties yet.')
 if(x.action==='readDiscussions'){
  if(c.banned.includes(p.id)||typeof x.through!=='string')return fail(403,'Discussion access unavailable.')
  const at=c.posts.findIndex(post=>post.id===x.through)
  if(at<0||!visibleDiscussion(c,c.posts[at]))return fail(400,'Discussion snapshot unavailable.')
  const old=member.discussionSeen?c.posts.findIndex(post=>post.id===member.discussionSeen):-1
  if(old>=0&&old<=at)return done({unreadDiscussions:unreadDiscussions(c,member)})
  member.discussionSeen=c.posts[at].id
  return done({unreadDiscussions:unreadDiscussions(c,member)},true)
 }

 // Member-only dates use the same private conditional-write document as
 // the party. No public schedule, external invites or location information.
 if(x.action==='schedulePlayDate'){
  if(audience==='teen'&&x.format!=='online')return fail(403,'Choose an online play date.')
  const values=dateFields(audience==='teen'?{...x,name:'Online session'}:x,now)
  if(!values)return fail(400,'Choose a name, a future date and time, a duration and a meeting type.')
  const old=c.playDates||[]
  const recent=old.filter(d=>endOf(d)>now-30*DAY||c.reports.some(r=>r.playDateId===d.id&&!r.resolved))
  if(recent.length>=80||recent.filter(d=>!d.cancelled&&!d.hidden&&endOf(d)>now).length>=12||old.filter(d=>d.organizer===p.id&&d.created>now-DAY).length>=3)return fail(429,'Play date limit reached. Try again later.')
  c.playDates=[...recent,{...values,id:randomUUID(),organizer:p.id,created:now,updated:now,updatedBy:p.id,rsvps:[{id:p.id,choice:'going'}]}]
  return detail(c,p,true,now)
 }
 if(['editPlayDate','cancelPlayDate','respondPlayDate'].includes(String(x.action))){
  const event=(c.playDates||[]).find(d=>d.id===x.playDateId&&!d.hidden)
  if(!event||event.cancelled)return fail(404,'Play date unavailable.')
  if(event.start<=now)return fail(409,'This play date has already started.')
  if(x.updated!==event.updated)return fail(409,'Play date changed. Reload and review the new time.')
  if(x.action==='respondPlayDate'){
   const choice=dateChoices.find(r=>r===x.choice)
   if(!choice&&x.choice!==null)return fail(400,'Choose your RSVP.')
   event.rsvps=(event.rsvps||[]).filter(r=>r.id!==p.id)
   if(choice)event.rsvps.push({id:p.id,choice})
   return detail(c,p,true,now)
  }
  if(!manager&&event.organizer!==p.id)return fail(403,'Only the organizer or a party moderator can change this play date.')
  if(x.action==='cancelPlayDate'){
   if(x.confirm!==true)return fail(400,'Confirm cancellation.')
   event.cancelled=true
  }else{
   if(audience==='teen'&&x.format!=='online')return fail(403,'Choose an online play date.')
   const values=dateFields(audience==='teen'?{...x,name:'Online session'}:x,now)
   if(!values)return fail(400,'Choose a valid future date and time.')
   // Stale RSVPs must not be carried over to a different time or meeting type.
   if(values.start!==event.start||values.duration!==event.duration||values.format!==event.format)event.rsvps=[]
   Object.assign(event,values)
  }
  event.updated=Math.max(now,event.updated+1);event.updatedBy=p.id
  return detail(c,p,true,now)
 }
 if(x.action==='leave'){
  if(owner)return fail(403,'Owners can archive their community instead.')
  c.members=c.members.filter(m=>m.id!==p.id);removeDateResponses(c,p.id);return detail(c,p,true)
 }
 if(x.action==='post'){
  const parent=x.replyTo?c.posts.find(q=>q.id===x.replyTo&&!q.hidden&&!q.replyTo):null
  if(x.replyTo&&!parent)return fail(404,'Discussion not found.')
  const title=parent?'Reply':line(x.title,3,100),body=clean(x.body,5,2500)
  if(!title||!body)return fail(400,'Write a title and a message.')
  if(c.posts.length>=300||c.posts.filter(q=>q.author.id===p.id&&q.created>now-60000).length>=5)return fail(429,'Posting limit reached. Please try again later.')
  c.posts.unshift({id:randomUUID(),author:p,title,body,created:now,...(parent?{replyTo:parent.id}:{})});return detail(c,p,true)
 }
 if(x.action==='removePost'){
  const post=c.posts.find(q=>q.id===x.postId&&!q.hidden)
  if(!post)return fail(404,'Post not found.')
  if(!manager&&post.author.id!==p.id)return fail(403,'You cannot remove this post.')
  post.hidden=true;return detail(c,p,true)
 }
 if(x.action==='memberRole'||x.action==='removeMember'){
  // Moderators can remove posts, only owners can change memberships/roles.
  if(!owner)return fail(403,'Only the owner can manage membership.')
  const target=c.members.find(m=>m.id===x.memberId&&m.role!=='owner')
  if(!target)return fail(404,'Member not found.')
  if(x.action==='memberRole'){
   if(x.role!=='member'&&x.role!=='moderator')return fail(400,'Invalid member role.')
   target.role=x.role
  }else{if(c.banned.length>=500)return fail(429,'Member removal limit reached. Contact support.');c.members=c.members.filter(m=>m!==target);removeDateResponses(c,target.id);c.banned.push(target.id)}
  return detail(c,p,true)
 }
 if(x.action==='resolveReport'){
  if(!manager)return fail(403,'Only community moderators can review reports.')
  const row=c.reports.find(r=>r.id===x.reportId)
  // Community moderators may resolve their post report locally, but cannot
  // dismiss an Aempy review or hide the report evidence from administrators.
  if(!row||!row.postId)return fail(404,'Report not found.')
  return fail(400,'Use Remove post to act on a report. Aempy reviews reports independently.')
 }
 return fail(400,'Unknown action.')
}
export async function updateCommunities(action:(s:State)=>Outcome){
 for(let attempt=0;attempt<5;attempt++){
  const {state,etag}=await readCommunities()
  const result=action(state)
  if(!result.changed)return result
  const data=JSON.stringify(state)
  if(Buffer.byteLength(data)>3_000_000)return fail(503,'Community storage has reached capacity. Contact support.')
  try{await put(PATH,data,{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return result}catch{if(attempt===4)throw Error('Could not save community');await new Promise(r=>setTimeout(r,70*(attempt+1)))}
 }
 return fail(503,'Could not save community.')
}
export async function moderateCommunity(slug:string,action:string,target:string,version:number){
 return updateCommunities(state=>{
  const c=state.communities.find(c=>c.slug===slug)
  if(!c)return fail(404,'Community missing.')
  if(action==='approve'){
   if(c.updated!==version||c.archived)return fail(409,'Listing changed. Review the current version.')
   c.review='approved'
  }else if(action==='hide')c.review='hidden'
  else if(action==='restore')c.review='pending'
  else if(action==='hidePost'){
   const row=c.posts.find(p=>p.id===target)
   if(!row)return fail(404,'Post missing.')
   row.hidden=true
  }else if(action==='hidePlayDate'){
   const row=(c.playDates||[]).find(d=>d.id===target)
   if(!row)return fail(404,'Play date missing.')
   if(row.updated!==version)return fail(409,'Play date changed. Review the current version.')
   row.hidden=true
  }else if(action==='resolve'){
   const row=c.reports.find(r=>r.id===target)
   if(!row)return fail(404,'Report missing.')
   row.resolved=true
  }else return fail(400,'Unknown action.')
  return done({ok:true},true)
 })
}
