import {get,put} from '@/lib/private-storage'
import {createHash,randomUUID} from 'node:crypto'
import {cookies} from 'next/headers'
import {subject} from '../../lib/paid-comments'

export const dynamic='force-dynamic'
const path='community/viewers.json'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function load(){
 const blob=await get(path,{access:'private',useCache:false})
 const viewers:Record<string,string[]>=blob?.stream?await new Response(blob.stream).json():{}
 return {viewers,etag:blob?.blob.etag}
}
async function browser(){
 const jar=await cookies()
 let id=jar.get('aempy_viewer')?.value
 if(!id||!/^[-a-f0-9]{36}$/.test(id)){
  id=randomUUID()
  jar.set('aempy_viewer',id,{httpOnly:true,secure:true,sameSite:'lax',path:'/viewers',maxAge:31536000})
 }
 return id
}
export async function GET(){
 await browser()
 const {viewers}=await load()
 return reply(Object.fromEntries(Object.entries(viewers).map(([id,ids])=>[id,ids.length])))
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply(null,403)
 const id=(await req.json().catch(()=>null))?.id
 if(typeof id!=='string'||!/^[-\w]{11}$/.test(id)||!await subject(id))return reply(null,404)
 const hash=createHash('sha256').update(id+await browser()).digest('hex')
 for(let n=0;n<5;n++){
  const {viewers,etag}=await load()
  const ids=viewers[id]??=[]
  if(ids.includes(hash))return reply(ids.length)
  ids.push(hash)
  try{
   await put(path,JSON.stringify(viewers),{access:'private',allowOverwrite:!!etag,ifMatch:etag,addRandomSuffix:false,contentType:'application/json'})
   return reply(ids.length)
  }catch{await new Promise(resolve=>setTimeout(resolve,100*(n+1)))}
 }
 return reply(null,503)
}
