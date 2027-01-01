import 'server-only'
import {randomUUID} from 'node:crypto'
import {get,put} from '@/lib/private-storage'
import {fields} from './advertiser-campaigns'
export const DAY=86400000,WEEK=7*DAY
export const LOTS=['game','entertainment'] as const
export type Lot=typeof LOTS[number]
export const slots=3,reserve=200,increment=100,maxOffer=50000
type Creative={title:string;sponsor:string;pitch:string;url:string;theme:string}
export type Bid={id:string;owner:string;lot:Lot;creative:Creative;maxCents:number;version:number;submittedAt:number;updatedAt:number;review:'pending'|'approved'|'rejected'|'withdrawn';note:string}
type Allocation={bidId:string;rank:number;priceCents:number}
export type Round={version:1;revision:number;id:string;bids:Bid[];final?:{at:number;allocations:Allocation[];note:string}}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
type Result={status:number;error?:string;bid?:Bid}
const fail=(status:number,error:string):Result=>({status,error})
const validLot=(x:unknown):x is Lot=>LOTS.includes(x as Lot)
const validPrice=(x:unknown):x is number=>Number.isSafeInteger(x)&&Number(x)>=reserve&&Number(x)<=maxOffer&&Number(x)%increment===0
export const roundDate=(id:string)=>/^\d{4}-\d{2}-\d{2}$/.test(id)?Date.parse(id+'T00:00:00.000Z'):NaN
export const validRound=(id:string)=>{const d=roundDate(id);return Number.isFinite(d)&&new Date(d).getUTCDay()===1&&new Date(d).toISOString().slice(0,10)===id}
export function nextRound(now=Date.now()){
 const d=new Date(now),day=Math.floor(now/DAY)*DAY
 return new Date(day+(7-(d.getUTCDay()+6)%7)*DAY).toISOString().slice(0,10)
}
export const roundOffset=(id:string,weeks:number)=>new Date(roundDate(id)+weeks*WEEK).toISOString().slice(0,10)
export function rules(id:string){const closes=roundDate(id);return {id,opensAt:closes-WEEK,closesAt:closes,endsAt:closes+WEEK,slots,reserve,increment,maxOffer,mode:'nonbinding-preview' as const}}
const pathname=(id:string)=>{if(!validRound(id))throw Error('Invalid auction round');return 'game-ad-drafts/auctions-v1/'+id+'.json'}
export async function readRound(id:string){
 const blob=await get(pathname(id),{access:'private',useCache:false})
 const round:Round=blob?.stream?await new Response(blob.stream).json():{version:1,revision:0,id,bids:[]}
 if(round?.version!==1||round.id!==id||!Number.isSafeInteger(round.revision)||!Array.isArray(round.bids)||round.bids.length>300)throw Error('Auction data unavailable')
 return {round,etag:blob?.blob.etag,exists:!!blob}
}
async function mutate(id:string,fn:(round:Round)=>Result){
 for(let attempt=0;attempt<5;attempt++){
  const {round,etag}=await readRound(id),r=fn(round)
  if(r.error)return r
  round.revision++
  try{await put(pathname(id),JSON.stringify(round),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return r}catch(e){if(attempt===4)throw e}
 }
 throw Error('Auction unavailable')
}
// Uniform clearing: highest three eligible sealed maxima, earliest submitted
// version wins a tie. The highest losing bid + increment sets the price,
// capped at the lowest winning maximum. With no losing offer, use reserve.
export function allocate(bids:Bid[]):Allocation[]{
 return LOTS.flatMap(lot=>{
  const unique=new Map<string,Bid>()
  const ordered=bids.filter(b=>b.lot===lot&&b.review==='approved'&&validPrice(b.maxCents)).sort((a,b)=>b.maxCents-a.maxCents||a.submittedAt-b.submittedAt||a.id.localeCompare(b.id))
  for(const bid of ordered)if(!unique.has(bid.owner))unique.set(bid.owner,bid)
  const ranked=[...unique.values()],winners=ranked.slice(0,slots),loser=ranked[slots]
  if(!winners.length)return []
  const price=loser?Math.max(reserve,Math.min(winners[winners.length-1].maxCents,loser.maxCents+increment)):reserve
  return winners.map((b,i)=>({bidId:b.id,rank:i+1,priceCents:price}))
 })
}
const creativeFor=(lot:Lot,input:unknown):Creative|null=>{
 if(!input||typeof input!=='object'||Array.isArray(input))return null
 const v=fields({...input,kind:lot,quantity:lot==='game'?'250':null})
 if(!v)return null
 const {title,sponsor,pitch,url,theme}=v
 return {title,sponsor,pitch,url,theme}
}
const own=(b:Bid,r:Round)=>({id:b.id,lot:b.lot,creative:b.creative,maxCents:b.maxCents,version:b.version,review:b.review,note:b.note,updatedAt:b.updatedAt,round:r.id,
 outcome:r.final?b.review==='approved'?r.final.allocations.find(a=>a.bidId===b.id)?'provisional-winner':'not-allocated':'not-eligible':null,
 allocation:r.final?.allocations.find(a=>a.bidId===b.id)?{rank:r.final.allocations.find(a=>a.bidId===b.id)!.rank,priceCents:r.final.allocations.find(a=>a.bidId===b.id)!.priceCents}:null})
export function lotSummaries(round:Round){
 return LOTS.map(lot=>({lot,approved:round.bids.filter(b=>b.lot===lot&&b.review==='approved').length,pending:round.bids.filter(b=>b.lot===lot&&b.review==='pending').length,slots,reserve}))
}
export async function auctionSnapshot(owner:string,now=Date.now()){
 if(!uuid.test(owner))throw Error('Invalid account')
 const id=nextRound(now),rounds=await Promise.all([0,-1,-2,-3].map(n=>readRound(roundOffset(id,n))))
 const current=rounds[0].round
 // The public aggregate includes only reviewed competition; no rival amounts,
 // identities, creative, pending offers, individual rank or account records.
 return {mode:'nonbinding-preview',serverNow:now,round:rules(id),lots:lotSummaries(current).map(({lot,approved,slots,reserve})=>({lot,approved,slots,reserve})),bids:rounds.flatMap(({round})=>round.bids.filter(b=>b.owner===owner).map(b=>own(b,round))),paymentAvailable:false}
}
export async function submitAuctionBid(owner:string,input:Record<string,unknown>,now:()=>number=Date.now){
 const id=String(input.round||''),lot=input.lot,action=input.action
 if(!uuid.test(owner)||!validRound(id)||!validLot(lot)||!['auction-submit','auction-withdraw'].includes(String(action)))return fail(400,'Invalid auction request.')
 if(id!==nextRound(now()))return fail(409,'This round is closed. Refresh for the next round.')
 const isSubmit=action==='auction-submit',creative=isSubmit?creativeFor(lot,input.creative):null
 if(isSubmit&&(!creative||!validPrice(input.maxCents)||input.nonbinding!==true))return fail(400,'Enter valid creative, a whole-dollar maximum and acknowledge the nonbinding auction.')
 return mutate(id,round=>{
  const time=now();if(id!==nextRound(time)||round.final)return fail(409,'This round is closed.')
  const previous=round.bids.find(b=>b.owner===owner&&b.lot===lot)
  if(previous?previous.version!==input.version:input.version!==0)return fail(409,'Offer changed. Refresh before editing.')
  if(!isSubmit){
   if(!previous||previous.review==='withdrawn')return fail(404,'Offer unavailable.')
   previous.review='withdrawn';previous.version++;previous.updatedAt=time;return {status:200,bid:previous}
  }
  if(!previous&&round.bids.length>=300)return fail(429,'This round has reached its offer limit.')
  const b:Bid={id:previous?.id||randomUUID(),owner,lot,creative:creative!,maxCents:Number(input.maxCents),version:(previous?.version||0)+1,submittedAt:time,updatedAt:time,review:'pending',note:''}
  // Editing any price or creative resets review and tie-break timestamp.
  if(previous)round.bids[round.bids.indexOf(previous)]=b;else round.bids.push(b)
  return {status:200,bid:b}
 })
}
export async function reviewAuctionBid(id:string,bidId:string,version:number,status:string,note:string,now:()=>number=Date.now){
 if(!validRound(id)||!uuid.test(bidId)||!Number.isSafeInteger(version)||!['approved','rejected'].includes(status)||!note.trim()||note.trim().length>1000)return fail(400,'A review note and current offer version are required.')
 return mutate(id,round=>{
  if(round.final||roundDate(id)<=now())return fail(409,'Review closed for this round.')
  const b=round.bids.find(b=>b.id===bidId)
  if(!b||b.version!==version||b.review!=='pending')return fail(409,'Offer changed or was withdrawn.')
  b.review=status as 'approved'|'rejected';b.version++;b.note=note.trim();b.updatedAt=now();return {status:200,bid:b}
 })
}
export async function finalizeAuction(id:string,revision:number,note:string,now:()=>number=Date.now){
 if(!validRound(id)||!Number.isSafeInteger(revision)||!note.trim()||note.trim().length>1000)return fail(400,'Enter a finalization note.')
 return mutate(id,round=>{
  if(roundDate(id)>now())return fail(409,'Wait until the round closes.')
  if(round.final)return fail(409,'This round is already finalized.')
  if(round.revision!==revision)return fail(409,'Auction changed. Refresh before finalizing.')
  // No invoice, payment, ad activation or public placement is created.
  round.final={at:now(),allocations:allocate(round.bids),note:note.trim()}
  return {status:200}
 })
}
export async function auctionWork(now=Date.now()){
 const id=nextRound(now)
 const current=(await readRound(id)).round
 const old=await Promise.all([-1,-2,-3].map(n=>readRound(roundOffset(id,n))))
 return [
  ...current.bids.filter(b=>b.review==='pending').map(b=>({id:b.id,label:'Auction creative review',timestamp:b.submittedAt,href:'/admin/auctions?round='+id+'#case-'+b.id})),
  ...old.filter(x=>x.exists&&!x.round.final&&x.round.bids.length).map(({round:r})=>({id:r.id,label:'Finalize closed auction',timestamp:roundDate(r.id),href:'/admin/auctions?round='+r.id}))
 ]
}

export async function auctionMarket(now=Date.now()){
 const id=nextRound(now),{round}=await readRound(id)
 return {mode:'nonbinding-preview',closesAt:roundDate(id),lots:lotSummaries(round).map(({lot,approved,slots,reserve})=>({lot,approved,slots,reserve}))}
}
