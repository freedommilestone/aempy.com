import {parseProfile,publicProfile,type ChannelProfile} from '../../lib/channel-profile'
import { get, put } from '@vercel/blob'
import { cookies } from 'next/headers'
import { randomUUID, createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { hasStudioSession } from '../../lib/studio-auth'

type Row={members:string[], visible:boolean, manager?:string,profile?:ChannelProfile}
const path='community/subscriptions.json'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
const curated=['DKGames','BANDAI NAMCO Europe','Xbox','Cyberpunk 2077','ConcernedApe','Team Cherry','PlayStation','GameSpot','dota2','PUBG: BATTLEGROUNDS']
async function known(){
 const blob=await get('community/videos.json',{access:'private',useCache:false})
 const posts:{channel:string}[]=blob?.stream?await new Response(blob.stream).json():[]
 return new Set([...curated,...posts.map(p=>p.channel)])
}
async function identity(req:Request){
 const bearer=req.headers.get('authorization')
 if(!bearer?.startsWith('Bearer '))return
 const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
 return (await client.auth.getUser(bearer.slice(7))).data.user?.id
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply(null,403)
 const input=await req.json().catch(()=>null)
 if(!input||!['read','follow','visibility','manager','profile'].includes(input.action))return reply(null,400)
 const {action,name,value}=input
 const studio=await hasStudioSession()
 const user=await identity(req)
 const jar=await cookies()
 if(req.headers.has('authorization')&&!user)return reply(null,401)
 const guest=jar.get('aempy_subscriber')?.value||randomUUID()
 const browser=user?'member:'+user:guest
 if(!user)jar.set('aempy_subscriber',guest,{httpOnly:true,secure:true,sameSite:'lax',path:'/subscriptions',maxAge:31536000})
 const legacy=action==='read'&&Array.isArray(input.legacy)?input.legacy.slice(0,2000):[]
 const channels=action!=='read'||legacy.length?await known():new Set<string>()
 if(action!=='read'&&!channels.has(name))return reply(null,404)
 for(let attempt=0;attempt<5;attempt++){
  const blob=await get(path,{access:'private',useCache:false})
  const rows=new Map<string,Row>(blob?.stream?await new Response(blob.stream).json():[])
  let changed=false
  const manages=(row:Row)=>!!user&&user===row.manager
  function follow(channel:string,on:boolean){
   const row=rows.get(channel)||{members:[],visible:false}
   const key=hash(browser+':'+channel)
   if(row.members.includes(key)===on)return
   row.members=on?[...row.members,key]:row.members.filter(x=>x!==key)
   rows.set(channel,row)
   changed=true
  }
  for(const channel of legacy)if(channels.has(channel))follow(channel,true)
  if(action!=='read'){
   const row=rows.get(name)||{members:[],visible:false}
   if(action==='profile'){
    if(!manages(row)&&!(studio&&!row.manager))return reply(null,403)
    const profile=parseProfile(value)
    if(!profile)return reply(null,400)
    row.profile=profile
    rows.set(name,row)
    changed=true
   }else if(action==='manager'){
    if(!studio)return reply(null,403)
    if(typeof value!=='string'||(value&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)))return reply(null,400)
    if(row.manager!==value.toLowerCase())delete row.profile
    row.manager=value.toLowerCase()
    row.visible=false
    rows.set(name,row)
    changed=true
   }else{
    if(typeof value!=='boolean')return reply(null,400)
    if(action==='follow')follow(name,value)
    else{
     if(!manages(row)&&!(studio&&!row.manager))return reply(null,403)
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
  return reply({studio,channels:[...rows].map(([channel,row])=>({
   channel,count:row.members.length,visible:row.visible,following:row.members.includes(hash(browser+':'+channel)),
   profile:channel===input.profileChannel?publicProfile(row.profile):undefined,
   draft:channel===input.profileChannel&&(manages(row)||(studio&&!row.manager))?row.profile:undefined,
   editable:manages(row)||(studio&&!row.manager),manager:studio?row.manager:undefined
  }))})
 }
 return reply(null,503)
}
