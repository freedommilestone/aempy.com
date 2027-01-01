import {apiRateGuard,readBoundedJson} from '../../lib/security-rate-limit'
import {get,put} from '@/lib/private-storage'
import {createHash,randomUUID} from 'node:crypto'
import {cookies} from 'next/headers'
import {subject} from '../../lib/paid-comments'
import {recordNewViewer,lifetimeViews,type ViewerStore} from '../../lib/viewer-growth'

export const dynamic='force-dynamic'
const path='community/viewers.json'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function load(){
 const blob=await get(path,{access:'private',useCache:false})
 const viewers:ViewerStore=blob?.stream?await new Response(blob.stream).json():{}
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
export async function GET(req:Request){
 const rate=await apiRateGuard(req,'viewers-read');if(rate)return rate
 await browser()
 const {viewers}=await load()
 return reply(lifetimeViews(viewers))
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply(null,403)
 const rate=await apiRateGuard(req,'viewers-write');if(rate)return rate
 const body=await readBoundedJson(req,1024);if(body instanceof Response)return body
 const id=body?.id
 if(typeof id!=='string'||!/^[-\w]{11}$/.test(id))return reply(null,404)
 const target=await subject(id)
 if(!target)return reply(null,404)
 const hash=createHash('sha256').update(id+await browser()).digest('hex')
 for(let n=0;n<5;n++){
  const {viewers,etag}=await load()
  const result=recordNewViewer(viewers,id,target.key,hash)
  if(!result.changed)return reply(result.count)
  try{
   await put(path,JSON.stringify(viewers),{access:'private',allowOverwrite:!!etag,ifMatch:etag,addRandomSuffix:false,contentType:'application/json'})
   return reply(result.count)
  }catch{await new Promise(resolve=>setTimeout(resolve,100*(n+1)))}
 }
 return reply(null,503)
}
