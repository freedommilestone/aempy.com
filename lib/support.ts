import 'server-only'
import {get,put} from '@/lib/private-storage'
import {createHmac,randomUUID} from 'node:crypto'

export const supportTopics={
 account:'Account or sign-in',developer:'Developer / API integration',payments:'Payments or payouts',advertising:'Advertising',privacy:'Privacy or data request',content:'Report a post or comment',
 copyright:'Copyright concern',intimate:'Nonconsensual intimate image or video',other:'Other question'
} as const
export type Topic=keyof typeof supportTopics
type TicketStatus='new'|'reviewing'|'resolved'|'closed'
export type Ticket={id:string,created:number,updated:number,topic:Topic,name:string,email:string,location:string,details:string,attested:boolean,status:TicketStatus,rateKey?:string}
const PATH='support/requests.json'
const idPattern=/^[a-f0-9-]{36}$/
export async function readTickets(){
 const blob=await get(PATH,{access:'private',useCache:false})
 const tickets:Ticket[]=blob?.stream?await new Response(blob.stream).json():[]
 return {tickets,etag:blob?.blob.etag}
}
const clean=(value:unknown,max:number)=>typeof value==='string'&&value.trim().length<=max?value.trim():null
export function validateRequest(input:unknown){
 if(!input||typeof input!=='object')return null
 const x=input as Record<string,unknown>
 const topic=x.topic
 if(typeof topic!=='string'||!Object.hasOwn(supportTopics,topic))return null
 const email=clean(x.email,254),name=clean(x.name??'',100),location=clean(x.location??'',600),details=clean(x.details,3000)
 if(!email||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/).test(email)||name===null||location===null||!details||details.length<10||x.website)return null
 // Prevent accidentally storing a developer's active posting credential.
 if(topic==='developer'&&/aempy_post_[A-Za-z0-9_-]{43}|Bearer\s+[A-Za-z0-9_.-]{20,}/i.test([name,email,location,details].join(' ')))return null
 if(location){
  try{const url=new URL(location);if(url.protocol!=='https:'||!['aempy.com','www.aempy.com'].includes(url.hostname)||url.username||url.password||url.port)return null}catch{return null}
 }
 if(['content','copyright','intimate'].includes(topic)&&!location)return null
 if(topic==='intimate'&&(!name||x.attested!==true))return null
 return {topic:topic as Topic,email:email.toLowerCase(),name,location,details,attested:topic==='intimate'&&x.attested===true}
}
const rateDigest=(fingerprint:string)=>process.env.STUDIO_SESSION_SECRET&&fingerprint?createHmac('sha256',process.env.STUDIO_SESSION_SECRET).update('support:'+fingerprint).digest('hex'):undefined
export async function createTicket(input:NonNullable<ReturnType<typeof validateRequest>>,fingerprint:string){
 const day=Date.now()-86400000
 const rateKey=rateDigest(fingerprint)
 const ticket:Ticket={...input,id:randomUUID(),created:Date.now(),updated:Date.now(),status:'new',rateKey}
 for(let n=0;n<5;n++){
  const {tickets,etag}=await readTickets()
  const recent=tickets.filter(t=>t.created>=day)
  // Limit abuse without requiring an account to report sensitive content.
  // Requests concerning intimate content retain a separate, higher allowance.
  const matching=recent.filter(t=>t.email===input.email||(rateKey&&t.rateKey===rateKey))
  const limit=input.topic==='intimate'?30:8
  if(matching.filter(t=>input.topic==='intimate'?t.topic==='intimate':t.topic!=='intimate').length>=limit)return {limited:true as const}
  try{
   // Keep status edits and submissions atomic, and do not expose private blob URLs.
   await put(PATH,JSON.stringify([ticket,...tickets]),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag})
   return {id:ticket.id}
  }catch(error){if(n===4)throw error}
 }
 throw Error('Unable to save')
}
export async function getTicketStatus(id:string){
 if(!idPattern.test(id))return null
 const {tickets}=await readTickets()
 const ticket=tickets.find(t=>t.id===id)
 return ticket?{id:ticket.id,status:ticket.status,created:ticket.created,updated:ticket.updated}:null
}
export async function setTicketStatus(id:string,status:string){
 if(!idPattern.test(id)||!['new','reviewing','resolved','closed'].includes(status))return false
 for(let n=0;n<5;n++){
  const {tickets,etag}=await readTickets()
  const t=tickets.find(row=>row.id===id)
  if(!t)return false
  t.status=status as TicketStatus;t.updated=Date.now()
  try{
   await put(PATH,JSON.stringify(tickets),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag})
   return true
  }catch(error){if(n===4)throw error}
 }
 return false
}
