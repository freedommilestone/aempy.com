import {apiRateGuard,readBoundedJson} from '../../lib/security-rate-limit'
import {postMemberOwner} from '../../lib/post-identity'
import {getPublicProfile,profileIdFromUser,getProfilesByChannelKeys} from '../../lib/public-profile'
import {changeProfileFollow} from '../../lib/profile-social'
import {recordActor,type ActorNotices} from '../../lib/notification-events'
import {memberAudience} from '../../lib/age-session'
import {contentAllowed} from '../../lib/age'
import {readPublicCatalog} from '../../lib/gallery-posts'
import {parseProfile,parsePublicMemberProfile,publicProfile,type ChannelProfile} from '../../lib/channel-profile'
import { get, put } from '@/lib/private-storage'
import { cookies } from 'next/headers'
import { randomUUID, createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { hasStudioSession } from '../../lib/studio-auth'
import {hiddenPost,readVisibility} from '../../lib/post-moderation'

type Row={members:string[], visible:boolean, manager?:string,profile?:ChannelProfile,noticeFollows?:ActorNotices}
const path='community/subscriptions.json'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
const curated=['DKGames','BANDAI NAMCO Europe','Xbox','Cyberpunk 2077','ConcernedApe','Team Cherry','PlayStation','GameSpot','dota2','PUBG: BATTLEGROUNDS']
async function channelPosts(){
 const blob=await get('community/videos.json',{access:'private',useCache:false})
 return (blob?.stream?await new Response(blob.stream).json():[]) as {id:string,channel:string,owner?:string,article?:boolean,ai?:unknown,accountOwner?:string,sourceChannel?:string,reports?:string[]}[]
}
async function identity(req:Request){
 const bearer=req.headers.get('authorization')
 if(!bearer?.startsWith('Bearer '))return
 const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
 return (await client.auth.getUser(bearer.slice(7))).data.user?.id
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply(null,403)
 const rate=await apiRateGuard(req,'subscription-api');if(rate)return rate
 const input=await readBoundedJson(req,65536);if(input instanceof Response)return input
 if(!input||!['read','follow','followMany','visibility','manager','profile','public-profile'].includes(input.action))return reply(null,400)
 const {action,name,value}=input
 const studio=await hasStudioSession()
 const user=await identity(req)
 const jar=await cookies()
 if(req.headers.has('authorization')&&!user)return reply(null,401)
 if(user&&action!=='read'){const memberRate=await apiRateGuard(req,'social-member',user);if(memberRate)return memberRate}
 let selected:string[]=[]
 if(action==='followMany'){
  if(!user)return reply({error:'Sign in to follow creators.'},401)
  if(!Array.isArray(input.names)||input.names.length>12||!input.names.every((v:unknown)=>typeof v==='string'&&v.length<=90))return reply({error:'Select up to 12 creators.'},400)
  const audience=await memberAudience(req)
  if(audience==='guest')return reply({error:'Confirm your age first.'},403)
  const catalog=await readPublicCatalog()
  if(!catalog.available)return reply({error:'Creator suggestions temporarily unavailable.'},503)
  const eligible=new Set(catalog.posts.filter(p=>contentAllowed(p,audience)).map(p=>p.channel))
  selected=[...new Set<string>(input.names)]
  if(selected.some(name=>!eligible.has(name)))return reply({error:'A selected creator is no longer available. Refresh suggestions.'},409)
  // Onboarding uses the same profile relationship as the Follow button.
  const memberId=profileIdFromUser(user)
  const accounts=new Map(catalog.posts.filter(p=>p.profileId).map(p=>[p.channel,p.profileId!]))
  for(const name of selected.filter(k=>accounts.has(k))){
   if(audience!=='adult')continue // safe legacy source follows only, no adult social feature
   if(accounts.get(name)===memberId)continue
   const result=await changeProfileFollow(memberId,accounts.get(name)!,true,user)
   if(result.status!==200)return reply({error:result.error||'Could not follow this profile.'},result.status)
  }
  if(audience==='adult')selected=selected.filter(k=>!accounts.has(k))
 }
 const guest=jar.get('aempy_subscriber')?.value||randomUUID()
 const browser=user?'member:'+user:guest
 if(!user)jar.set('aempy_subscriber',guest,{httpOnly:true,secure:true,sameSite:'lax',path:'/subscriptions',maxAge:31536000})
 const legacy=action==='read'&&Array.isArray(input.legacy)?input.legacy.slice(0,2000):[]
 const memberOwner=user?'member:'+hash('aempy-player:user:'+user):''
 const playerChannel=user?'Player '+memberOwner.slice(7,14):''
 const checkOwn=!!user&&(input.accountOverview===true||input.profileChannel===playerChannel||name===playerChannel)
 const posts=(action!=='read'&&action!=='followMany')||legacy.length||checkOwn?await channelPosts():[]
 const decisions=posts.length?await readVisibility():{}
 const visiblePosts=posts.filter(p=>!hiddenPost(p.id,p.reports?.length??0,decisions))
 const channels=new Set([...curated,...visiblePosts.flatMap(p=>p.sourceChannel?[p.channel,p.sourceChannel]:[p.channel])])
 // Only account-owned content publishers may self-manage their generated channel. Never infer
 // ownership of similarly named external channels or override assigned managers.
 const sameName=checkOwn?posts.filter(p=>p.channel===playerChannel):[]
 let selfChannel=sameName.some(p=>postMemberOwner(p)===memberOwner&&!hiddenPost(p.id,p.reports?.length??0,decisions))&&sameName.every(p=>postMemberOwner(p)===memberOwner)?playerChannel:''
 if(checkOwn&&user&&!selfChannel&&sameName.length===0){
  try{const p=(await getProfilesByChannelKeys([playerChannel])).get(playerChannel);if(p?.publicId===profileIdFromUser(user)){selfChannel=playerChannel;channels.add(playerChannel)}}catch{}
 }
 if(action!=='read'&&action!=='followMany'&&!channels.has(name))return reply(null,404)
 for(let attempt=0;attempt<5;attempt++){
  const blob=await get(path,{access:'private',useCache:false})
  const rows=new Map<string,Row>(blob?.stream?await new Response(blob.stream).json():[])
  let changed=false
  const manages=(row:Row,channel:string)=>!!user&&(user===row.manager||(!row.manager&&channel===selfChannel))
  function follow(channel:string,on:boolean,notify=true){
   const row=rows.get(channel)||{members:[],visible:false}
   const key=hash(browser+':'+channel)
   if(row.members.includes(key)===on)return
   row.members=on?[...row.members,key]:row.members.filter(x=>x!==key)
   if(on&&notify)row.noticeFollows=recordActor(row.noticeFollows,key)
   rows.set(channel,row)
   changed=true
  }
  for(const channel of legacy)if(channels.has(channel))follow(channel,true,false)
  if(action==='followMany'){for(const channel of selected)follow(channel,true)}
  else if(action!=='read'){
   const row=rows.get(name)||{members:[],visible:false}
   if(action==='profile'||action==='public-profile'){
    if(action==='public-profile'&&(!user||name!==selfChannel||!manages(row,name)))return reply(null,403)
    if(!manages(row,name)&&!(studio&&!row.manager))return reply(null,403)
    const profile=action==='public-profile'?parsePublicMemberProfile(value,row.profile):parseProfile(value)
    if(!profile)return reply(null,400)
    if(name===selfChannel&&!row.manager)row.manager=user
    row.profile=profile
    rows.set(name,row)
    changed=true
   }else if(action==='manager'){
    if(!studio)return reply(null,403)
    if(typeof value!=='string'||(value&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)))return reply(null,400)
    if(row.manager!==value.toLowerCase()){delete row.profile;delete row.noticeFollows}
    row.manager=value.toLowerCase()
    row.visible=false
    rows.set(name,row)
    changed=true
   }else{
    if(typeof value!=='boolean')return reply(null,400)
    if(action==='follow')follow(name,value)
    else{
     if(!manages(row,name)&&!(studio&&!row.manager))return reply(null,403)
     row.visible=value
     rows.set(name,row)
     changed=true
    }
   }
  }
  if(changed){
   try{
    const etag=blob?.blob.etag
    await put(path,JSON.stringify([...rows]),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'})
   }catch{await new Promise(resolve=>setTimeout(resolve,120*(attempt+1)));continue}
  }
  if(selfChannel&&!rows.has(selfChannel))rows.set(selfChannel,{members:[],visible:false})
  return reply({studio,channels:[...rows].map(([channel,row])=>({
   channel,count:row.members.length,visible:row.visible,following:row.members.includes(hash(browser+':'+channel)),
   profile:channel===input.profileChannel?publicProfile(row.profile):undefined,
   draft:channel===input.profileChannel&&(manages(row,channel)||(studio&&!row.manager))?row.profile:undefined,
   editable:manages(row,channel)||(studio&&!row.manager),managedByMe:manages(row,channel),manager:studio?row.manager:undefined
  }))})
 }
 return reply(null,503)
}
