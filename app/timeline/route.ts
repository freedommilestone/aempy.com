import {get,put} from '@vercel/blob'
import {cookies} from 'next/headers'
import {randomUUID,createHash} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {subject} from '../../lib/paid-comments'

type Repost={player:string,id:string,key:string,time:number}
type State={reactions?:Record<string,{liked:string[],videos:string[]}>,shares:Repost[],following:Record<string,string[]>}
const path='community/reposts.json'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply(null,403)
 const body=await req.json().catch(()=>null)
 if(!body||!['read','follow','repost','liked','videos'].includes(body.action))return reply(null,400)
 const {action,id,value}=body
 if(action!=='read'&&typeof value!=='boolean')return reply(null,400)
 const token=req.headers.get('authorization')
 let identity:string
 if(token){
  const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
  const user=(await client.auth.getUser(token.replace(/^Bearer /,''))).data.user
  if(!user)return reply(null,401)
  identity='user:'+user.id
 }else{
  const jar=await cookies()
  const key=jar.get('aempy_player')?.value||randomUUID()
  jar.set('aempy_player',key,{path:'/timeline',maxAge:31536000,secure:true,httpOnly:true,sameSite:'lax'})
  identity='guest:'+key
 }
 const me=createHash('sha256').update('aempy-player:'+identity).digest('hex').slice(0,20)
 const reaction=action==='liked'||action==='videos'
 if((reaction||action==='repost')&&(typeof id!=='string'||!/^[-\w]{11}$/.test(id)))return reply(null,400)
 const video=reaction||(action==='repost'&&value)?await subject(id):null
 if(reaction&&!video)return reply(null,404)
 if(action==='repost'&&value&&(!video||video.owner))return reply(null,403)
 for(let attempt=0;attempt<5;attempt++){
  const blob=await get(path,{access:'private',useCache:false})
  const state:State=blob?.stream?await new Response(blob.stream).json():{shares:[],following:{}}
  const following=new Set(state.following[me]||[])
  const reactions=state.reactions??={}
  if(video&&(action==='liked'||action==='videos')){
   const row=reactions[video.key]??={liked:[],videos:[]}
   const field:'liked'|'videos'=action
   const people=new Set(row[field])
   if(value)people.add(me)
   else people.delete(me)
   row[field]=[...people]
  }
  if(action==='follow'){
   if(typeof id!=='string'||id===me||!(/^[a-f0-9]{20}$/).test(id)||value&&!state.shares.some(s=>s.player===id))return reply(null,400)
   if(value)following.add(id)
   else following.delete(id)
   state.following[me]=[...following]
  }
  if(action==='repost'){
   const existing=state.shares.find(s=>s.player===me&&s.id===id)
   state.shares=state.shares.filter(s=>s!==existing)
   if(video)state.shares.unshift(existing?.key===video.key?existing:{player:me,id,key:video.key,time:Date.now()})
  }
  if(action!=='read'){
   try{
    const etag=blob?.blob.etag
    await put(path,JSON.stringify(state),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'})
   }catch{await new Promise(resolve=>setTimeout(resolve,100*(attempt+1)));continue}
  }
  const totals=Object.fromEntries(Object.entries(reactions).map(([key,row])=>[key,{
   liked:row.liked.length,videos:row.videos.length,
   myLike:row.liked.includes(me),mySave:row.videos.includes(me)
  }]))
  return reply({me,following:[...following],shares:state.shares,totals})
 }
 return reply(null,503)
}
