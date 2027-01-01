import {apiRateGuard,readBoundedJson} from '../../lib/security-rate-limit'
import {get,put} from '@/lib/private-storage'
import {cookies} from 'next/headers'
import {after} from 'next/server'
import {syncUserCollections} from '../../lib/saved-collections'
import {randomUUID,createHash} from 'node:crypto'
import {verifiedMember} from '../../lib/member'
import {subject} from '../../lib/paid-comments'
import {profileIdFromUser,profileNames} from '../../lib/public-profile'
import {readAudience} from '../../lib/age-session'
import {contentAllowed} from '../../lib/age'
import {readPublicCatalog} from '../../lib/gallery-posts'
import {repostKey} from '../../lib/repost-discovery'
import {recordActor,recordPlayerFollow,saveMilestones,type ActorNotices,type SaveNotice} from '../../lib/notification-events'

type Repost={player:string,id:string,key:string,time:number,profileId?:string}
type State={reactions?:Record<string,{liked:string[],videos:string[],noticeLikes?:ActorNotices,noticeSaves?:SaveNotice[],savedAt?:Record<string,number>}>,shares:Repost[],following:Record<string,string[]>,followNotices?:Record<string,ActorNotices>}
const path='community/reposts.json'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply(null,403)
 const rate=await apiRateGuard(req,'timeline-api');if(rate)return rate
 const body=await readBoundedJson(req,4096);if(body instanceof Response)return body
 if(!body||!['read','follow','repost','liked','videos'].includes(body.action))return reply(null,400)
 const {action,id,value}=body
 if(action!=='read'&&typeof value!=='boolean')return reply(null,400)
 const token=req.headers.get('authorization')
 let identity:string,accountId:string|undefined
 if(token||['liked','videos','repost'].includes(action)){
  const user=await verifiedMember(req)
  if(!user)return reply(null,401)
  identity='user:'+user.id;accountId=user.id
  if(action!=='read'){const memberRate=await apiRateGuard(req,'interaction-member',user.id);if(memberRate)return memberRate}
 }else{
  const jar=await cookies()
  const key=jar.get('aempy_player')?.value||randomUUID()
  jar.set('aempy_player',key,{path:'/timeline',maxAge:31536000,secure:true,httpOnly:true,sameSite:'lax'})
  identity='guest:'+key
 }
 const me=createHash('sha256').update('aempy-player:'+identity).digest('hex').slice(0,20)
 const reaction=action==='liked'||action==='videos'
 if((reaction||action==='repost')&&(typeof id!=='string'||!/^[-\w]{11}$/.test(id)))return reply(null,400)
 const video=reaction||(action==='repost'&&value)?await subject(id,req):null
 if(reaction&&!video)return reply(null,404)
 if(action==='repost'&&value&&(!video||video.owner))return reply(null,403)
 if(action==='repost'&&value&&video){
  const catalog=await readPublicCatalog()
  if(!catalog.available)return reply(null,503)
  if(!catalog.posts.some(p=>p.id===id&&repostKey(p)===video.key&&contentAllowed(p,readAudience(req))))return reply(null,403)
 }
 const linkedProfile=action==='repost'&&value&&body.publishProfile===true&&readAudience(req)==='adult'&&accountId?profileIdFromUser(accountId):undefined
 for(let attempt=0;attempt<5;attempt++){
  const blob=await get(path,{access:'private',useCache:false})
  const state:State=blob?.stream?await new Response(blob.stream).json():{shares:[],following:{}}
  const following=new Set(state.following[me]||[])
  const reactions=state.reactions??={}
  if(video&&(action==='liked'||action==='videos')){
   const row=reactions[video.key]??={liked:[],videos:[]}
   const field:'liked'|'videos'=action
   const people=new Set(row[field])
   if(value){
    const fresh=!people.has(me);people.add(me)
    if(fresh&&field==='liked')row.noticeLikes=recordActor(row.noticeLikes,me)
    if(fresh&&field==='videos'){row.noticeSaves=saveMilestones(row.noticeSaves,people.size);(row.savedAt??={})[me]=Date.now()}
   }else{people.delete(me);if(field==='videos'&&row.savedAt)delete row.savedAt[me]}
   row[field]=[...people]
  }
  if(action==='follow'){
   if(typeof id!=='string'||id===me||!(/^[a-f0-9]{20}$/).test(id)||value&&!state.shares.some(s=>s.player===id))return reply(null,400)
   if(value){if(!following.has(id))state.followNotices=recordPlayerFollow(state.followNotices,id,me);following.add(id)}
   else following.delete(id)
   state.following[me]=[...following]
  }
  if(action==='repost'){
   const existing=state.shares.find(s=>s.player===me&&s.id===id)
   state.shares=state.shares.filter(s=>s.player!==me||s.id!==id)
   if(video){
    // Preserve a legacy pseudonymous repost on duplicate/idempotent requests.
    // Only a fresh repost with explicit consent can appear on the public profile.
    if(existing?.key===video.key)state.shares.unshift(existing)
    else{
     if(state.shares.filter(s=>s.player===me).length>=500||state.shares.length>=20000)return reply(null,429)
     state.shares.unshift({player:me,id,key:video.key,time:Date.now(),...(linkedProfile?{profileId:linkedProfile}:{})})
    }
   }
  }
  if(action!=='read'){
   try{
    const etag=blob?.blob.etag
    await put(path,JSON.stringify(state),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'})
   }catch{await new Promise(resolve=>setTimeout(resolve,100*(attempt+1)));continue}
  }
  // Save/repost actions remain the authoritative engagement. Persist their
  // corresponding automatic collections after the response, without slowing
  // the feed. The manager also reconciles the authoritative activity on load.
  if(accountId&&(action==='videos'||action==='repost')){
   const uid=accountId
   try{after(async()=>{try{await syncUserCollections(uid)}catch{/* Manager reload retries against the timeline. */}})}catch{/* A committed engagement still succeeds if background scheduling is unavailable. */}
  }
  // Return only aggregate recent activity, intersected with current likes.
  // The bounded private notice map retains first activity on re-likes; no
  // actor identities or timestamps are exposed and no legacy dates invented.
  const now=Date.now()
  const totals=Object.fromEntries(Object.entries(reactions).map(([key,row])=>{
   const liked=new Set(row.liked),saved=new Set(row.videos)
   const recentLikes=Object.entries(row.noticeLikes||{}).filter(([actor,at])=>liked.has(actor)&&Number.isFinite(at)&&at<=now&&at>=now-7*86400000).length
   return [key,{liked:liked.size,videos:saved.size,recentLikes,myLike:liked.has(me),mySave:saved.has(me)}]
  }))
  let profileFollowing:string[]|undefined
  if(action==='read'&&accountId&&readAudience(req)==='adult'){
   try{profileFollowing=await (await import('../../lib/profile-social')).effectiveProfileFollowing(accountId,profileIdFromUser(accountId))}catch{}
  }
  let names=new Map<string,string>()
  try{if(state.shares.some(s=>s.profileId))names=await profileNames(state.shares.flatMap(s=>s.profileId?[s.profileId]:[]))}catch{}
  return reply({me,following:[...following],...(profileFollowing?{profileFollowing}:{}),shares:state.shares.map(({player,id,key,time,profileId})=>({player,id,key,time,...(profileId?{profileId,...(names.get(profileId)?{username:names.get(profileId)}:{})}:{})})),totals})
 }
 return reply(null,503)
}
