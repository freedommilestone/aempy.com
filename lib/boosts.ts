import {get,put} from '@/lib/private-storage'
import {createHash} from 'node:crypto'
import type Stripe from 'stripe'

export const plans:Record<string,number>={'250':200,'1000':700,'2500':1500}
export const enabled=()=>process.env.AEMPY_STORAGE_BACKEND!=='vercel-readonly'&&(process.env.AEMPY_STORAGE_BACKEND!=='supabase-fresh'||process.env.AEMPY_PAYMENT_HISTORY_RECONCILED==='yes')&&!!(process.env.STUDIO_SESSION_SECRET&&process.env.STRIPE_SECRET_KEY&&process.env.STRIPE_COMMENT_WEBHOOK_SECRET&&process.env.BOOST_CHECKOUT==='enabled')
export type Creative={title:string,sponsor:string,pitch:string,url:string,theme:string}
export function creative(input:Partial<Creative>):Creative|null{
 const {title,sponsor,pitch,url,theme}=input
 if(!title||!sponsor||!pitch||!url||!theme||![title,sponsor,pitch,url,theme].every(x=>typeof x==='string'&&x.trim()===x&&x.length>0))return null
 if(title.length>60||sponsor.length>48||pitch.length>150||url.length>300||!['forest','night','sunset'].includes(theme))return null
 if(!/^https:\/\/(?:store\.steampowered\.com\/app\/[1-9]\d{0,9}(?:\/[a-z0-9_-]*)?|[a-z0-9-]+\.itch\.io\/[a-z0-9_-]+)\/?$/i.test(url))return null
 return {title,sponsor,pitch,url,theme}
}
export const gameEnabled=()=>process.env.AEMPY_STORAGE_BACKEND!=='vercel-readonly'&&(process.env.AEMPY_STORAGE_BACKEND!=='supabase-fresh'||process.env.AEMPY_PAYMENT_HISTORY_RECONCILED==='yes')&&!!(process.env.STUDIO_SESSION_SECRET&&process.env.STRIPE_SECRET_KEY&&process.env.STRIPE_COMMENT_WEBHOOK_SECRET&&process.env.GAME_AD_CHECKOUT==='enabled')
type Campaign={ad?:Creative,owner?:string,key:string,total:number,remaining:number,receipt:string,day:string,seen:string[]}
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
export async function active(visitor:string,games=false){
 const {campaigns}=await load()
 return campaigns.filter(c=>!!c.ad===games&&c.remaining>0&&(c.day!==today()||!c.seen.includes(hash(c.receipt+visitor)))).map(c=>({key:c.key,campaign:c.receipt,ad:c.ad}))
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
export async function sponsorStats(owner:string){
 const {campaigns}=await load()
 return campaigns.filter(c=>c.ad&&c.owner===owner).map(c=>({title:c.ad!.title,total:c.total,remaining:c.remaining}))
}
export async function activate(s:Stripe.Checkout.Session){
 const m=s.metadata
 if(!m)return
 const ad=m.product==='aempy-game-ad'?creative(m):null
 if(m.product==='aempy-game-ad'){
  if(!ad||!m.owner||!/^game-[a-f0-9-]{36}$/.test(m.key))return
 }else if(m.product!=='aempy-boost'||!/^[-\w]{11}(-\d+)?$/.test(m.key))return
 if(s.status!=='complete'||s.mode!=='payment'||s.payment_status!=='paid'||s.currency!=='usd'||!Object.hasOwn(plans,m.quantity)||s.amount_total!==plans[m.quantity])return
 const receipt=hash(s.id)
 await update(rows=>{
  if(rows.some(c=>c.receipt===receipt))return false
  const total=Number(m.quantity)
  rows.push({...(ad?{ad,owner:m.owner}:{}),key:m.key,total,remaining:total,receipt,day:today(),seen:[]})
  return true
 })
}
