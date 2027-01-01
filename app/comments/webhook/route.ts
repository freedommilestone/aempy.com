import {get,put,del} from '@/lib/private-storage'
import {createHash} from 'node:crypto'
import Stripe from 'stripe'
import {publish,validUpload,verifyCommentPayout,holdCommentPayment} from '../../../lib/paid-comments'
import {verifyPayment,referenceId,paymentProducts,productionPaymentMode,type VerifiedPayment} from '../../../lib/payment-integrity'

export const dynamic='force-dynamic'
const reply=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'private, no-store'}})
const receipt=(id:string)=>createHash('sha256').update(id).digest('hex')
type Reason='provider-mismatch'|'payout-mismatch'|'refund-or-dispute'|'invalid-comment'
// Private review marker, not a payout or compensating Stripe transaction.
// Keep only the receipt hash and reason; never echo payment data or signatures.
async function review(id:string,reason:Reason,live:boolean){
 const path='payment-review/v1/'+(live?'live/':'test/')+receipt(id)+'.json'
 for(let attempt=0;attempt<5;attempt++){
  const old=await get(path,{access:'private',useCache:false})
  const record=old?.stream?await new Response(old.stream).json():null
  const reasons:Reason[]=Array.isArray(record?.reasons)?record.reasons:[]
  if(reasons.includes(reason))return
  try{await put(path,JSON.stringify({receipt:receipt(id),reasons:[...reasons,reason],firstSeen:record?.firstSeen||Date.now()}),{access:'private',addRandomSuffix:false,allowOverwrite:!!old,ifMatch:old?.blob.etag,contentType:'application/json'});return}
  catch(e){if(attempt===4)throw e}
 }
}
const maximumBody=1024*1024
async function rawBody(req:Request){
 if(Number(req.headers.get('content-length'))>maximumBody||!req.body)return null
 const reader=req.body.getReader(),chunks:Uint8Array[]=[];let size=0
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maximumBody){await reader.cancel();return null}chunks.push(value)}
  return Buffer.concat(chunks,size)
 }finally{reader.releaseLock()}
}
async function verifiedSession(stripe:Stripe,id:string,live:boolean){
 if(!/^cs_[A-Za-z0-9_]+$/.test(id)||id.length>250)return null
 const s=await stripe.checkout.sessions.retrieve(id,{expand:['payment_intent.latest_charge.transfer']})
 if(!s.metadata||!paymentProducts.has(s.metadata.product))return null
 const payment=verifyPayment(s,id,live)
 if(!payment){await review(id,'provider-mismatch',live);return null}
 return payment
}
async function settle(payment:VerifiedPayment,forceHold=false){
 const {session:s,intent}=payment
 const isComment=s.metadata!.product==='aempy-comment'
 if(isComment){
  // No new earnings or public content if the actual Stripe transfer does not
  // match the creator payout account and server-calculated amount.
  const payout=await verifyCommentPayout(payment)
  if(payout==='pending')throw Error('Transfer verification pending')
  if(!payout){
   await review(s.id,'payout-mismatch',s.livemode)
   // If provider confirms a refund/dispute, suppress this receipt even if
   // legacy account metadata cannot now be reconciled. No new payout initiated.
   if(forceHold||payment.held)await holdCommentPayment(s,false)
   return
  }
  if(payout==='held')forceHold=true
 }else if(intent.transfer_data||intent.application_fee_amount){
  await review(s.id,'provider-mismatch',s.livemode);return
 }
 const held=forceHold||payment.held
 if(held)await review(s.id,'refund-or-dispute',s.livemode)
 if(isComment){
  if(held){if(!await holdCommentPayment(s))await review(s.id,'invalid-comment',s.livemode)}
  else if(!await publish(s))await review(s.id,'invalid-comment',s.livemode)
 }else{
  const {activate}=await import('../../../lib/boosts')
  await activate(s,held)
 }
}

export async function POST(req:Request){
 const secret=process.env.STRIPE_SECRET_KEY,hook=process.env.STRIPE_COMMENT_WEBHOOK_SECRET
 if(!secret||!hook||!/^sk_(live|test)_/.test(secret))return reply(503)
 const live=secret.startsWith('sk_live_')
 let stripe:Stripe,event:Stripe.Event
 try{
  const raw=await rawBody(req);if(!raw)return reply(413)
  stripe=new Stripe(secret)
  event=stripe.webhooks.constructEvent(raw,req.headers.get('stripe-signature')||'',hook)
 }catch{return reply(400)}
 // Connected-account events are not the platform's own events; test events
 // must never publish comments or ads into production, even with a test key.
 if(event.account||event.livemode!==live||!live&&productionPaymentMode())return reply(200)
 // A preview accidentally provisioned with live secrets must not write to
 // production financial state. Test processing requires isolated storage.
 if(live&&!productionPaymentMode()||!live&&process.env.AEMPY_TEST_STORAGE_ISOLATED!=='yes')return reply(503)
 try{
  if(event.type==='checkout.session.expired'){
   const id=event.data.object.id
   if(!/^cs_[A-Za-z0-9_]+$/.test(id)||id.length>250)return reply(200)
   const s=await stripe.checkout.sessions.retrieve(id)
   if(s.id===id&&s.livemode===live&&s.status==='expired'&&s.payment_status==='unpaid'&&s.metadata?.product==='aempy-comment'&&validUpload(s.metadata.media))await del('comment-media/'+s.metadata.media)
  }else if(event.type==='checkout.session.completed'||event.type==='checkout.session.async_payment_succeeded'){
   const payment=await verifiedSession(stripe,event.data.object.id,live)
   if(payment)await settle(payment)
  }else if(event.type==='charge.refunded'||event.type==='charge.dispute.created'||event.type==='charge.dispute.updated'||event.type==='charge.dispute.closed'||event.type==='charge.dispute.funds_withdrawn'||event.type==='charge.dispute.funds_reinstated'){
   const chargeId=event.type==='charge.refunded'?event.data.object.id:referenceId(event.data.object.charge)
   if(!/^ch_[A-Za-z0-9_]+$/.test(chargeId)||chargeId.length>250)return reply(200)
   const charge=await stripe.charges.retrieve(chargeId)
   if(charge.id!==chargeId||charge.livemode!==live)return reply(200)
   const intent=referenceId(charge.payment_intent)
   if(!/^pi_[A-Za-z0-9_]+$/.test(intent))return reply(200)
   const list=await stripe.checkout.sessions.list({payment_intent:intent,limit:2})
   if(!list.data.length)return reply(200)
   if(list.data.length!==1||list.has_more)return reply(503)
   const payment=await verifiedSession(stripe,list.data[0].id,live)
   if(payment&&payment.intent.id===intent&&payment.charge.id===chargeId)await settle(payment,true)
  }
  return reply(200)
 }catch{
  // Transient Stripe/storage outages must cause retry, never falsely ACK a
  // partially applied financial write. Receipt and hold writes are idempotent.
  return reply(503)
 }
}
