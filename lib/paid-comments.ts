import {get,put} from '@vercel/blob'
import {createHash} from 'node:crypto'
import {cookies} from 'next/headers'
import {hasStudioSession} from './studio-auth'
import Stripe from 'stripe'

const picks = new Set(['c80dVYcL69E','-cSFPIwMEq4','fDLAFIhfFy4','0d-U2QL2Qvc','E3Huy2cdih0','FYH9n37B7Yw','8X2kIfS6fb8','ot7uXNQskhs','UAO2urG23S4','gOE2BVRCUkM','JldMvQMO_5U'])
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
type Entry={receipt:string, name:string, message:string, created:number}
type Thread={price:number, entries:Entry[]}
export async function subject(id:string){
 const article=id==='ai-tools-for-indie-game-developers'
 if(!article&&!/^[\w-]{11}$/.test(id))return null
 const studio=await hasStudioSession()
 const back=article?'/articles/'+id:'/'
 if(article||picks.has(id))return {key:id,owner:studio,studio,back,payee:'studio-'+id}
 const blob=await get('community/videos.json',{access:'private',useCache:false})
 if(!blob?.stream)return null
 const posts:{id:string,created:number,owner:string,reports:string[]}[]=await new Response(blob.stream).json()
 const post=posts.find(p=>p.id===id)
 if(!post||post.reports.length>=3)return null
 const cookie=(await cookies()).get('aempy_clips')?.value
 return {key:id+'-'+post.created,owner:!!cookie&&digest(cookie)===post.owner,studio,back,payee:digest('comments:'+post.owner)}
}
export async function read(key:string){
 const blob=await get('comments/'+key+'.json',{access:'private',useCache:false})
 const thread:Thread=blob?.stream?await new Response(blob.stream).json():{price:0,entries:[]}
 return {thread,etag:blob?.blob.etag}
}
export async function update(key:string,change:(t:Thread)=>void){
 for(let n=0;n<4;n++){
  const {thread,etag}=await read(key)
  change(thread)
  try{
   await put('comments/'+key+'.json',JSON.stringify(thread),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'})
   return
  }catch(e){if(n===3)throw e}
 }
}
export function payment(){
 const secret=process.env.STRIPE_SECRET_KEY
 const share=70
 if(!secret||!process.env.STRIPE_COMMENT_WEBHOOK_SECRET||!Number.isInteger(share)||share<1||share>99)return null
 return {stripe:new Stripe(secret),share}
}
export async function destination(stripe:Stripe,payee:string,create=false){
 const path='comment-payouts/'+(process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')?'live':'test')+'/'+payee+'.json'
 const blob=await get(path,{access:'private',useCache:false})
 if(blob?.stream){
  const {id}=await new Response(blob.stream).json()
  return stripe.accounts.retrieve(id)
 }
 if(!create)return null
 const account=await stripe.accounts.create({type:'express',capabilities:{transfers:{requested:true}}},{idempotencyKey:'comment-'+payee})
 await put(path,JSON.stringify({id:account.id}),{access:'private',addRandomSuffix:false,allowOverwrite:false})
 return account
}
export async function publish(s:Stripe.Checkout.Session){
 const m=s.metadata
 if(!m||m.product!=='aempy-comment'||s.mode!=='payment'||s.payment_status!=='paid'||s.currency!=='usd'||s.amount_total!==Number(m.price)||Number(m.price)<100||!m.name||!m.message)return
 const item=await subject(m.id)
 if(!item||item.key!==m.thread)return
 const receipt=digest(s.id)
 await update(item.key,t=>{
  if(!t.entries.some(e=>e.receipt===receipt))t.entries.unshift({receipt,name:m.name,message:m.message,created:s.created*1000})
 })
}
