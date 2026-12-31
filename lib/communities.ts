import 'server-only'
import {get,put} from '@/lib/private-storage'
import {randomUUID} from 'node:crypto'

export const communityCategories=['Gaming','Anime','Movies','AI entertainment','Trading cards','Other'] as const
type Category=typeof communityCategories[number]
type Role='owner'|'moderator'|'member'
type Person={id:string;name:string;username:string}
type Member=Person&{role:Role;joined:number}
type Post={id:string;author:Person;title:string;body:string;created:number;hidden?:boolean;replyTo?:string}
type Report={id:string;postId?:string;by:string;reason:string;created:number;resolved?:boolean}
export type Community={titleKey?:string;visibility?:'public'|'invite';slug:string;name:string;description:string;rules:string;category:Category;mode:'free'|'paid';priceCents:number;owner:Person;created:number;updated:number;review:'pending'|'approved'|'hidden';archived:boolean;members:Member[];banned:string[];posts:Post[];reports:Report[];invites?:{target:string;by:string;at:number}[]}
type State={communities:Community[]}
const PATH='community/creator-communities-v1.json'
const reserved=new Set(['api','create','new','admin','studio','support','aempy','collections','communities','settings','login','account','official','help','search','mine','title'])
export const validSlug=(s:unknown):s is string=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{2,39}$/.test(s)&&!s.endsWith('-')&&!s.includes('--')&&!reserved.has(s)
const clean=(x:unknown,min:number,max:number)=>typeof x==='string'&&x.trim().length>=min&&x.trim().length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\p{Cf}]/u.test(x)?x.trim():null
const line=(x:unknown,min:number,max:number)=>typeof x==='string'&&!/[\r\n\t]/.test(x)?clean(x,min,max):null
export const communityReasons=['Spam or scam','Harassment or hate','Copyright concern','Sexual or unsafe content','Threat or violence','Other policy concern']
function settings(x:Record<string,unknown>){
 const name=line(x.name,3,60),description=clean(x.description,20,500),rules=clean(x.rules,10,1200)
 const category=communityCategories.find(c=>c===x.category)
 const mode:Community['mode']|null=x.mode==='paid'?'paid':x.mode==='free'?'free':null
 const priceCents=mode==='paid'&&Number.isInteger(x.priceCents)&&Number(x.priceCents)>=100&&Number(x.priceCents)<=10000?Number(x.priceCents):mode==='free'?0:null
 return name&&description&&rules&&category&&mode&&priceCents!==null?{name,description,rules,category,mode,priceCents}:null
}
export async function readCommunities(){
 const blob=await get(PATH,{access:'private',useCache:false})
 const state:State=blob?.stream?await new Response(blob.stream).json():{communities:[]}
 if(!state||!Array.isArray(state.communities))throw Error('Invalid community store')
 return {state,etag:blob?.blob.etag}
}
export function visibleCommunity(c:Community){return !c.archived&&c.review!=='hidden'}
export const listedCommunity=(c:Community)=>visibleCommunity(c)&&c.visibility!=='invite'
export function partyInvitation(c:Community,id:string,now=Date.now()){
 return !(c.banned||[]).includes(id)&&(c.invites||[]).some(i=>i.target===id&&i.at>now-30*86400000&&i.at<=now&&c.members.some(m=>m.id===i.by&&['owner','moderator'].includes(m.role)))
}
export function partyAccessible(c:Community,id:string,now=Date.now()){
 return c.visibility!=='invite'||c.members.some(m=>m.id===id)||partyInvitation(c,id,now)
}
export function publicCommunity(c:Community){
 return {slug:c.slug,...(c.titleKey?{titleKey:c.titleKey}:{}),visibility:c.visibility||'public',name:c.name,description:c.description,rules:c.rules,category:c.category,mode:c.mode,priceCents:c.priceCents,owner:{id:c.owner.id,name:c.owner.name,username:c.owner.username},memberCount:c.members.length,created:c.created,review:c.review,archived:c.archived,checkoutAvailable:false}
}
export function communityDetail(c:Community,person:Person){
 const role=c.members.find(m=>m.id===person.id)?.role
 const active=visibleCommunity(c)
 const manage=active&&(role==='owner'||role==='moderator')
 const access=active&&!!role
 return {...publicCommunity(c),invited:partyInvitation(c,person.id),role:role||null,banned:c.banned.includes(person.id),posts:access?c.posts.filter(p=>!p.hidden&&(!p.replyTo||c.posts.some(q=>q.id===p.replyTo&&!q.hidden))).map(p=>({id:p.id,author:p.author,title:p.title,body:p.body,created:p.created,replyTo:p.replyTo,canRemove:manage||p.author.id===person.id})):[],members:manage||access&&!!c.titleKey?c.members.map(m=>({id:m.id,name:m.name,username:m.username,role:m.role})):[],reports:manage?c.reports.filter(r=>!r.resolved).map(r=>({id:r.id,postId:r.postId,reason:r.reason,created:r.created})):[]}
}
type Outcome={status:number;data:unknown;changed?:boolean}
const fail=(status:number,error:string):Outcome=>({status,data:{error}})
const done=(data:unknown,changed=false):Outcome=>({status:200,data,changed})
const detail=(c:Community,p:Person,changed=false)=>done({community:communityDetail(c,p)},changed)
// All mutations act on a private, conditional-write store. No user-supplied role,
// payment state, member ID or author identity may grant access.
export function communityAction(state:State,p:Person,x:Record<string,unknown>,now=Date.now(),titleKeys:ReadonlySet<string>=new Set(),targetKeys:ReadonlySet<string>=new Set()):Outcome{
 const list=state.communities
 if(x.action==='mine')return done({communities:list.filter(c=>c.members.some(m=>m.id===p.id)&&(visibleCommunity(c)||c.owner.id===p.id)).map(c=>({...publicCommunity(c),role:c.members.find(m=>m.id===p.id)!.role})),invitations:list.filter(c=>visibleCommunity(c)&&!c.members.some(m=>m.id===p.id)&&partyInvitation(c,p.id,now)).map(publicCommunity)})
 if(x.action==='titleParties')return done({parties:list.filter(c=>c.titleKey===x.titleKey&&visibleCommunity(c)&&partyAccessible(c,p.id,now)).map(c=>({...publicCommunity(c),role:c.members.find(m=>m.id===p.id)?.role||null,invited:partyInvitation(c,p.id,now)}))})
 if(x.action==='create'||x.action==='createParty'){
  const isParty=x.action==='createParty',visibility=x.visibility==='invite'?'invite':x.visibility==='public'?'public':null
  if(isParty&&(typeof x.titleKey!=='string'||!titleKeys.has(x.titleKey)||!visibility))return fail(403,'Join the title community with a public badge before creating a party.')
  const values=settings(x)
  if(!values||!validSlug(x.slug)||x.accept!==true)return fail(400,'Complete the community details and accept the rules.')
  if(list.some(c=>c.slug===x.slug))return fail(409,'That community URL is already taken.')
  if(list.length>=500||list.filter(c=>c.owner.id===p.id).length>=5)return fail(429,'Community creation limit reached.')
  const c:Community={...values,...(isParty?{titleKey:String(x.titleKey),visibility:visibility!}:{}),slug:x.slug,owner:p,created:now,updated:now,review:'pending',archived:false,members:[{...p,role:'owner',joined:now}],posts:[],banned:[],reports:[]}
  list.push(c);return detail(c,p,true)
 }
 if(!validSlug(x.slug))return fail(404,'Community not found.')
 const c=list.find(c=>c.slug===x.slug)
 if(!c)return fail(404,'Community not found.')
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
  const values=settings({...x,mode:c.mode})
  if(!values||x.accept!==true)return fail(400,'Check the settings and confirm the rules.')
  Object.assign(c,values,{review:'pending',updated:now});return detail(c,p,true)
 }
 if(x.action==='invite'){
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
  if(c.titleKey&&!titleKeys.has(c.titleKey))return fail(403,'Join the title community with a public badge before joining a party.')
  if(c.visibility==='invite'&&!partyInvitation(c,p.id,now))return fail(404,'Party not found.')
  if(c.mode==='paid')return fail(409,'Paid memberships are not available yet. No charge has been made.')
  if(c.members.length>=500||list.filter(row=>row.members.some(m=>m.id===p.id)).length>=100)return fail(429,'Membership limit reached.')
  c.members.push({...p,role:'member',joined:now});if(c.invites)c.invites=c.invites.filter(i=>i.target!==p.id);return detail(c,p,true)
 }
 if(x.action==='report'){
  const reason=communityReasons.find(r=>r===x.reason)
  const post=x.postId?c.posts.find(q=>q.id===x.postId&&!q.hidden):null
  if(!reason||(x.postId&&(!member||!post)))return fail(400,'Select a valid report reason.')
  const postId=post?.id
  if(c.reports.some(r=>r.by===p.id&&r.postId===postId&&!r.resolved))return done({reported:true})
  if(c.reports.length>=200||c.reports.filter(r=>r.by===p.id&&r.created>now-86400000).length>=10)return fail(429,'Report limit reached. Use Help & safety for urgent concerns.')
  c.reports.push({id:randomUUID(),by:p.id,reason,postId,created:now});return done({reported:true},true)
 }
 if(!member)return fail(403,'Join the community to participate.')
 if(x.action==='leave'){
  if(owner)return fail(403,'Owners can archive their community instead.')
  c.members=c.members.filter(m=>m.id!==p.id);return detail(c,p,true)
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
  }else{if(c.banned.length>=500)return fail(429,'Member removal limit reached. Contact support.');c.members=c.members.filter(m=>m!==target);c.banned.push(target.id)}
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
  }else if(action==='resolve'){
   const row=c.reports.find(r=>r.id===target)
   if(!row)return fail(404,'Report missing.')
   row.resolved=true
  }else return fail(400,'Unknown action.')
  return done({ok:true},true)
 })
}
