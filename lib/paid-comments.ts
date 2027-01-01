import {ownsPost,postMemberOwner} from './post-identity'
import {recordCreatorEarning,estimatedShare,validEarningThread} from './earnings-ledger'
import {recordCommentNotice,holdCommentNotice} from './comment-notices'
import {articleAuthor,verifiedMember} from './member'
import {normalizedUsername,validDisplayName,validPublicId} from './profile'
import {get,put} from '@/lib/private-storage'
import {createHash,randomBytes} from 'node:crypto'
import {safeSponsorUrl} from './sponsor-url'
import {cookies} from 'next/headers'
import {hasStudioSession} from './studio-auth'
import Stripe from 'stripe'
import {checkoutAllowed,productionPaymentMode,referenceId,type VerifiedPayment} from './payment-integrity'
import {hiddenPost,readVisibility} from './post-moderation'

export const picks = new Set(['c80dVYcL69E','-cSFPIwMEq4','fDLAFIhfFy4','0d-U2QL2Qvc','E3Huy2cdih0','FYH9n37B7Yw','8X2kIfS6fb8','ot7uXNQskhs','UAO2urG23S4','gOE2BVRCUkM','JldMvQMO_5U'])
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
export const commentReference=(receipt:string)=>digest('aempy-comment-ref:'+receipt)
export type Entry={amount?:number,media?:string,receipt:string, name:string, username?:string, profileId?:string, message:string, created:number, confirmedAt?:number,live?:true,searchConsent?:boolean,searchReview?:{at:number;version:string;status:'approved'|'rejected'},sponsorUrl?:string,sponsorId?:string,replyTo?:string,ownerReply?:true,paymentHeld?:true}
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
// Never share test Stripe threads with the canonical production comment store,
// even when a preview deployment accidentally uses the same private database.
const liveThread=()=>productionPaymentMode()||process.env.VERCEL_ENV!=='preview'&&!process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_')
const commentPath=(key:string,live=liveThread())=>(live?'comments/':'comments-test/')+key+'.json'
async function readRaw(key:string,live=liveThread()){
 const blob=await get(commentPath(key,live),{access:'private',useCache:false})
 const thread:Thread=blob?.stream?await new Response(blob.stream).json():{price:0,entries:[]}
 return {thread,etag:blob?.blob.etag}
}
export async function read(key:string){
 const {thread,etag}=await readRaw(key)
 // Held entries/tombstones stay in private storage. No refunded/disputed
 // comment, attachment, or public-search link is returned by read paths.
 return {thread:{...thread,entries:thread.entries.filter(e=>!e.paymentHeld)},etag}
}
export async function update(key:string,change:(t:Thread)=>void|false,live=liveThread()){
 for(let n=0;n<4;n++){
  const {thread,etag}=await readRaw(key,live)
  if(change(thread)===false)return
  try{
   await put(commentPath(key,live),JSON.stringify(thread),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'})
   return
  }catch(e){if(n===3)throw e}
 }
}
export function payment(){
 if(!checkoutAllowed())return null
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
// Stripe metadata is not a general write API. Validate the product, thread,
// participant identity, bounded amounts and immutable recipient association.
function commentDetails(s:Stripe.Checkout.Session){
 const m=s.metadata
 if(!m||m.product!=='aempy-comment'||s.status!=='complete'||s.mode!=='payment'||s.payment_status!=='paid'||s.currency!=='usd'||!/^cs_[A-Za-z0-9_]+$/.test(s.id)||!Number.isSafeInteger(s.created)||s.created<1||s.created*1000>Date.now()+60000)return null
 const gross=Number(m.price),amount=Number(m.creatorAmount)
 if(!/^\d+$/.test(m.price)||!Number.isSafeInteger(gross)||gross<100||gross>50000||s.amount_total!==gross||!/^\d+$/.test(m.creatorAmount)||amount!==estimatedShare(gross))return null
 if(!m.name||!validDisplayName(m.name)||m.username&&normalizedUsername(m.username)!==m.username||m.profileId&&!validPublicId(m.profileId)||m.recipientProfileId&&!validPublicId(m.recipientProfileId)||typeof m.message!=='string'||m.message.length>400||(!m.message.trim()&&!validUpload(m.media)&&!/^yt:[\w-]{11}$/.test(m.media))||m.media&&!validUpload(m.media)&&!/^yt:[\w-]{11}$/.test(m.media))return null
 const key=m.thread
 if(typeof key!=='string'||typeof m.id!=='string')return null
 const badge=key===m.id&&key.startsWith('badge:')&&validEarningThread(key)
 const memberPost=/^[\w-]{11}$/.test(m.id)&&key.startsWith(m.id+'-')&&validEarningThread(key)
 const studio=m.id===key&&(picks.has(m.id)||m.id==='ai-tools-for-indie-game-developers')
 if(!badge&&!memberPost&&!studio||badge&&(gross<200||!s.livemode||!!m.media||m.searchConsent==='yes')||badge&&m.recipientProfileId!==key.split(':')[1])return null
 return {m,gross,amount,key,badge,studio,receipt:digest(s.id),ledgerAt:s.created*1000,live:s.livemode===true}
}
const payoutKey=(key:unknown)=>typeof key==='string'&&(/^[a-f0-9]{64}$/.test(key)||/^badge-profile-[a-f0-9]{64}$/.test(key)||/^studio-(?:[\w-]{11}|ai-tools-for-indie-game-developers)$/.test(key))
// New checkouts bind the destination with metadata generated on the server;
// older receipts whose subject still exists can be verified by its saved payout
// account. Unknown legacy destinations require reconciliation, not guesswork.
export async function verifyCommentPayout(payment:VerifiedPayment){
 const d=commentDetails(payment.session);if(!d)return false
 const transfer=payment.intent.transfer_data
 if(!transfer||transfer.amount!==d.amount||!/^acct_[A-Za-z0-9_]+$/.test(referenceId(transfer.destination)))return false
 const item=await subject(d.m.id,undefined,true)
 if(item&&item.key!==d.key)return false
 const payee=d.m.payee||item?.payee
 if(!payoutKey(payee)||item&&item.payee!==payee||d.m.destination&&d.m.destination!==referenceId(transfer.destination))return false
 if(d.m.paymentVersion==='2'&&(!d.m.destination||!d.m.payee)||d.m.paymentVersion&&d.m.paymentVersion!=='2')return false
 if(item?.recipientProfileId&&d.m.recipientProfileId&&item.recipientProfileId!==d.m.recipientProfileId)return false
 const b=await get('comment-payouts/'+(d.live?'live':'test')+'/'+payee+'.json',{access:'private',useCache:false})
 const registered=b?.stream?(await new Response(b.stream).json()).id:null
 const actual=payment.charge.transfer
 if(!actual||typeof actual==='string')return 'pending'
 if(actual.object!=='transfer'||!/^tr_[A-Za-z0-9_]+$/.test(actual.id)||actual.livemode!==d.live||actual.currency!=='usd'||actual.amount!==d.amount||referenceId(actual.source_transaction)!==payment.charge.id||referenceId(actual.destination)!==registered||referenceId(transfer.destination)!==registered||!Number.isSafeInteger(actual.amount_reversed)||actual.amount_reversed<0||actual.amount_reversed>actual.amount||typeof actual.reversed!=='boolean')return false
 return actual.amount_reversed>0||actual.reversed?'held':true
}
export async function publish(s:Stripe.Checkout.Session,_eventAt?:number){
 const d=commentDetails(s)
 if(!d||d.live!==productionPaymentMode())return false
 const {m,receipt,ledgerAt,gross,amount,key,live}=d
 const item=await subject(m.id,undefined,true)
 if(item&&item.key!==key||item?.recipientProfileId&&m.recipientProfileId&&item.recipientProfileId!==m.recipientProfileId)return false
 const recipient=validPublicId(m.recipientProfileId)?m.recipientProfileId:item?.recipientProfileId
 const actor=m.profileId,firstConfirmation=Date.now()
 async function earning(){
  if(live&&recipient&&recipient!==actor&&validEarningThread(key))await recordCreatorEarning(recipient,{receipt,thread:key,at:ledgerAt,gross,share:amount})
 }
 if(!item){if(validPublicId(m.recipientProfileId))await earning();return true}
 const searchConsent=!item.badge&&live&&m.searchConsent==='yes'
 const sponsorUrl=searchConsent?safeSponsorUrl(m.sponsorUrl):null
 let noticeAt=firstConfirmation,held=false
 await update(key,t=>{
  const existing=t.entries.find(e=>e.receipt===receipt)
  held=existing?.paymentHeld===true
  if(existing){noticeAt=existing.confirmedAt||existing.created;return false}
  noticeAt=firstConfirmation
  t.entries.unshift({receipt,amount:gross,name:m.name,...(m.username?{username:m.username}:{}),...(validPublicId(m.profileId)?{profileId:m.profileId}:{}),message:m.message||'',media:m.media,created:ledgerAt,confirmedAt:firstConfirmation,...(live?{live:true as const}:{}),...(searchConsent?{searchConsent:true}:{}),...(sponsorUrl?{sponsorUrl,sponsorId:randomBytes(16).toString('hex')}:{})})
 },live)
 if(live&&!held){await recordCommentNotice(key,receipt,noticeAt,m.profileId);await earning()}
 return true
}
// A refund/dispute suppresses delivery even if the hold arrives before the
// completion event. Retain text, receipt and historical finance data privately;
// never fabricate a net balance or initiate a transfer/refund here.
export async function holdCommentPayment(s:Stripe.Checkout.Session,verifiedRecipient=true){
 const d=commentDetails(s);if(!d||d.live!==productionPaymentMode())return false
 const {key,receipt,ledgerAt,m,gross,amount,live}=d
 await update(key,t=>{
  const existing=t.entries.find(e=>e.receipt===receipt)
  if(existing){if(existing.paymentHeld)return false;existing.paymentHeld=true}
  else t.entries.unshift({receipt,name:'',message:'',created:ledgerAt,paymentHeld:true,...(live?{live:true as const}:{})})
 },live)
 if(live)await holdCommentNotice(key,receipt)
 const item=await subject(m.id,undefined,true)
 const recipient=validPublicId(m.recipientProfileId)?m.recipientProfileId:item?.key===key?item.recipientProfileId:undefined
 if(verifiedRecipient&&live&&recipient&&recipient!==m.profileId&&validEarningThread(key))await recordCreatorEarning(recipient,{receipt,thread:key,at:ledgerAt,gross,share:amount,held:true})
 return true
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
