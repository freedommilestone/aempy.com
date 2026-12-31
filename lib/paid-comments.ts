import {ownsPost,postMemberOwner} from './post-identity'
import {recordCreatorEarning,estimatedShare,validEarningThread} from './earnings-ledger'
import {recordCommentNotice} from './comment-notices'
import {articleAuthor,verifiedMember} from './member'
import {normalizedUsername,validDisplayName,validPublicId} from './profile'
import {get,put} from '@/lib/private-storage'
import {createHash,randomBytes} from 'node:crypto'
import {safeSponsorUrl} from './sponsor-url'
import {cookies} from 'next/headers'
import {hasStudioSession} from './studio-auth'
import Stripe from 'stripe'
import {hiddenPost,readVisibility} from './post-moderation'

export const picks = new Set(['c80dVYcL69E','-cSFPIwMEq4','fDLAFIhfFy4','0d-U2QL2Qvc','E3Huy2cdih0','FYH9n37B7Yw','8X2kIfS6fb8','ot7uXNQskhs','UAO2urG23S4','gOE2BVRCUkM','JldMvQMO_5U'])
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
export const commentReference=(receipt:string)=>digest('aempy-comment-ref:'+receipt)
export type Entry={amount?:number,media?:string,receipt:string, name:string, username?:string, profileId?:string, message:string, created:number, confirmedAt?:number,live?:true,searchConsent?:boolean,searchReview?:{at:number;version:string;status:'approved'|'rejected'},sponsorUrl?:string,sponsorId?:string,replyTo?:string,ownerReply?:true}
type Thread={price:number, entries:Entry[]}
type CommentSubject={key:string;owner:boolean;studio:boolean;back:string;payee:string;badge?:true;recipientProfileId?:string}
export async function subject(id:string,req?:Request,allowHidden=false):Promise<CommentSubject|null>{
 if(typeof id==='string'&&id.startsWith('badge:')){
  const model=await import('./interest-library'),parsed=model.parseBadgeThread(id)
  if(!parsed)return null
  // A cleared/hidden badge cannot be read or charged. A signed checkout
  // already in flight still records its confirmed receipt privately.
  if(!allowHidden&&!await model.sharedBadge(id))return null
  const studio=await hasStudioSession()
  const user=req?await verifiedMember(req):null
  const owner=!!user&&(await import('./public-profile')).profileIdFromUser(user.id)===parsed.id
  return {key:id,owner,studio,back:parsed.href,payee:'badge-profile-'+parsed.id,badge:true,recipientProfileId:parsed.id}
 }

 const article=id==='ai-tools-for-indie-game-developers'
 if(!article&&!/^[\w-]{11}$/.test(id))return null
 const moderation=allowHidden?{}:await readVisibility()
 if(!allowHidden&&hiddenPost(id,0,moderation))return null
 const studio=await hasStudioSession()
 const back=article?'/articles/'+id:'/watch/'+id
 if(article||picks.has(id))return {key:id,owner:studio,studio,back,payee:'studio-'+id}
 const blob=await get('community/videos.json',{access:'private',useCache:false})
 if(!blob?.stream)return null
 const posts:{article?:boolean,ai?:unknown,id:string,created:number,owner:string,accountOwner?:string,channel:string,reports:string[]}[]=await new Response(blob.stream).json()
 const post=posts.find(p=>p.id===id)
 if(!post||!allowHidden&&hiddenPost(id,post.reports.length,moderation))return null
 const cookie=(await cookies()).get('aempy_clips')?.value
 const owner=ownsPost(post,cookie?digest(cookie):'',req?(await articleAuthor(req))?.owner:undefined)
 const account=postMemberOwner(post)
 return {key:id+'-'+post.created,owner,studio,back:post.article?'/articles/'+id:back,payee:digest('comments:'+post.owner),...(account?{recipientProfileId:(await import('./public-profile')).profileIdFromHash(account.slice(7))}:{})}
}
export async function read(key:string){
 const blob=await get('comments/'+key+'.json',{access:'private',useCache:false})
 const thread:Thread=blob?.stream?await new Response(blob.stream).json():{price:0,entries:[]}
 return {thread,etag:blob?.blob.etag}
}
export async function update(key:string,change:(t:Thread)=>void|false){
 for(let n=0;n<4;n++){
  const {thread,etag}=await read(key)
  if(change(thread)===false)return
  try{
   await put('comments/'+key+'.json',JSON.stringify(thread),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'})
   return
  }catch(e){if(n===3)throw e}
 }
}
export function payment(){
 if(process.env.AEMPY_STORAGE_BACKEND==='vercel-readonly'||process.env.AEMPY_STORAGE_BACKEND==='supabase-fresh'&&process.env.AEMPY_PAYMENT_HISTORY_RECONCILED!=='yes')return null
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
export async function publish(s:Stripe.Checkout.Session,eventAt?:number){
 const m=s.metadata
 if(!m||m.product!=='aempy-comment'||s.mode!=='payment'||s.payment_status!=='paid'||s.currency!=='usd'||s.amount_total!==Number(m.price)||Number(m.price)<100||!m.name||(!m.message&&!validUpload(m.media)&&!/^yt:[\w-]{11}$/.test(m.media)))return
 if(m.username&&(!normalizedUsername(m.username)||normalizedUsername(m.username)!==m.username||!validDisplayName(m.name)))return
 const item=await subject(m.id,undefined,true)
 const receipt=digest(s.id),firstConfirmation=Date.now(),live=s.livemode===true
 const ledgerAt=Number.isSafeInteger(eventAt)&&eventAt!>0&&eventAt!<=Date.now()+60000?eventAt!:Number.isSafeInteger(s.created)&&s.created>0?s.created*1000:firstConfirmation
 const gross=Number(m.price),share=Number(m.creatorAmount)
 const amount=/^\d+$/.test(m.creatorAmount||'')&&Number.isSafeInteger(share)&&share>=0&&share<=gross?share:estimatedShare(gross)
 // Recipient metadata is set only by Aempy's checkout code, then received
 // through a verified, retrieved Stripe session. If a post was removed
 // while checkout was open, retain the payment record independently of visibility.
 const recipient=validPublicId(m.recipientProfileId)?m.recipientProfileId:item?.recipientProfileId
 const actor=m.profileId,threadKey=m.thread
 async function earning(){
  if(live&&recipient&&recipient!==actor&&Number.isSafeInteger(gross)&&gross>=100&&gross<=50000&&typeof threadKey==='string'&&validEarningThread(threadKey))
   await recordCreatorEarning(recipient,{receipt,thread:threadKey,at:ledgerAt,gross,share:amount})
 }
 if(!item){if(validPublicId(m.recipientProfileId)&&typeof m.thread==='string'&&typeof m.id==='string'&&(m.thread.startsWith(m.id+'-')||m.thread===m.id&&m.id.startsWith('badge:')))await earning();return}
 if(item.key!==m.thread||item.badge&&(gross<200||!live))return
 const searchConsent=!item.badge&&live&&m.searchConsent==='yes'
 const sponsorUrl=searchConsent?safeSponsorUrl(m.sponsorUrl):null
 let noticeAt=firstConfirmation
 await update(item.key,t=>{
  const existing=t.entries.find(e=>e.receipt===receipt)
  if(existing){noticeAt=existing.confirmedAt||existing.created;return}
  noticeAt=firstConfirmation
  t.entries.unshift({receipt,amount:s.amount_total!,name:m.name,...(m.username?{username:m.username}:{}),...(validPublicId(m.profileId)?{profileId:m.profileId}:{}),message:m.message||'',media:m.media,created:s.created*1000,confirmedAt:firstConfirmation,...(live?{live:true as const}:{}),...(searchConsent?{searchConsent:true}:{}),...(sponsorUrl?{sponsorUrl,sponsorId:randomBytes(16).toString('hex')}:{})})
 })
 if(s.livemode===true){await recordCommentNotice(item.key,receipt,noticeAt,m.profileId);await earning()}
}

export const formats:Record<string,string>={jpg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',mp4:'video/mp4',webm:'video/webm'}
export function uploadFormat(b:Buffer){
 if(b.length<16)return
 const sig=b.toString('hex',0,8)
 if(sig.startsWith('ffd8ff'))return 'jpg'
 if(sig==='89504e470d0a1a0a')return 'png'
 if(/^GIF8[79]a/.test(b.toString('latin1',0,6)))return 'gif'
 if(b.toString('latin1',0,4)==='RIFF'&&b.toString('latin1',8,12)==='WEBP')return 'webp'
 if(sig.startsWith('1a45dfa3')&&b.subarray(0,256).includes('webm'))return 'webm'
 if(/^ftyp(isom|iso[2-9]|mp4[12]|avc1|M4V |dash)/.test(b.toString('latin1',4,12)))return 'mp4'
}
export function validUpload(key:string){
 return /^[a-f0-9-]{36}\.(jpg|png|gif|webp|mp4|webm)$/.test(key)
}
