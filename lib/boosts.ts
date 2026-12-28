import {get,put} from '@vercel/blob'
import {createHash} from 'node:crypto'
import type Stripe from 'stripe'

export const plans:Record<string,number>={'250':200,'1000':700,'2500':1500}
export const enabled=()=>!!(process.env.STUDIO_SESSION_SECRET&&process.env.STRIPE_SECRET_KEY&&process.env.STRIPE_COMMENT_WEBHOOK_SECRET&&process.env.BOOST_CHECKOUT==='enabled')
type Campaign={key:string,total:number,remaining:number,receipt:string,day:string,seen:string[]}
const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
const today=()=>new Date().toISOString().slice(0,10)
function path(){
 return 'community/boosts-'+(process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')?'live':'test')+'.json'
}
async function load(){
 const blob=await get(path(),{access:'private',useCache:false})
 const campaigns:Campaign[]=blob?.stream?await new Response(blob.stream).json():[]
 return {campaigns,etag:blob?.blob.etag}
}
async function update(change:(campaigns:Campaign[])=>boolean){
 for(let attempt=0;attempt<5;attempt++){
  const {campaigns,etag}=await load()
  if(!change(campaigns))return false
  try{
   await put(path(),JSON.stringify(campaigns),{access:'private',allowOverwrite:!!etag,ifMatch:etag,addRandomSuffix:false,contentType:'application/json'})
   return true
  }catch(error){if(attempt===4)throw error}
 }
}
export async function active(visitor:string){
 const {campaigns}=await load()
 return campaigns.filter(c=>c.remaining>0&&(c.day!==today()||!c.seen.includes(hash(c.receipt+visitor)))).map(c=>({key:c.key,campaign:c.receipt}))
}
export async function impression(visitor:string,receipt:string,key:string){
 return update(rows=>{
  const c=rows.find(r=>r.receipt===receipt&&r.key===key)
  if(!c||!c.remaining)return false
  const tag=hash(receipt+visitor)
  if(c.day!==today()){c.day=today();c.seen=[]}
  if(c.seen.includes(tag))return false
  c.remaining--
  if(c.remaining)c.seen.push(tag)
  else c.seen=[]
  return true
 })
}
export async function progress(session:string){
 const {campaigns}=await load()
 const c=campaigns.find(c=>c.receipt===hash(session))
 return c?{total:c.total,remaining:c.remaining}:null
}
export async function activate(s:Stripe.Checkout.Session){
 const m=s.metadata
 if(!m||m.product!=='aempy-boost'||s.status!=='complete'||s.mode!=='payment'||s.payment_status!=='paid'||s.currency!=='usd'||!Object.hasOwn(plans,m.quantity)||s.amount_total!==plans[m.quantity]||!/^[-\w]{11}(-\d+)?$/.test(m.key))return
 const receipt=hash(s.id)
 await update(rows=>{
  if(rows.some(c=>c.receipt===receipt))return false
  const total=Number(m.quantity)
  rows.push({key:m.key,total,remaining:total,receipt,day:today(),seen:[]})
  return true
 })
}
