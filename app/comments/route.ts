import {apiRateGuard,readBoundedJson} from '../../lib/security-rate-limit'
import {readAudience,adultMember} from '../../lib/age-session'
import {hasStudioSession} from '../../lib/studio-auth'
import {creditsPreviewEnabled} from '../../lib/credits-preview'
import {profileIdFromUser} from '../../lib/public-profile'
import {verifiedProfile,verifiedMember} from '../../lib/member'
import {put,del} from '@/lib/private-storage'
import {randomUUID,createHash} from 'node:crypto'
import {subject,read,update,payment,destination,uploadFormat,commentReference,type Entry} from '../../lib/paid-comments'
import {safeSponsorUrl,validSponsorId} from '../../lib/sponsor-url'
import {readSponsorClicks} from '../../lib/comment-sponsors'
import {isApprovedSearchComment,eligibleSearchComment,searchableCommentStatus} from '../../lib/comment-search-policy'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error:string,status=400)=>reply({error},status)
// Public thread JSON is a projection, not raw payment storage. A separate
// opaque comment reference works for reports/media/payment confirmation.
async function publicEntry(e:Entry,viewer:string|undefined,studio:boolean){
 const mine=!!viewer&&e.profileId===viewer,approved=isApprovedSearchComment(e)
 const url=approved&&validSponsorId(e.sponsorId)?safeSponsorUrl(e.sponsorUrl):null
 let count:number|undefined
 if(mine&&e.live===true&&validSponsorId(e.sponsorId)){
  try{count=(await readSponsorClicks(e.sponsorId)).row.count}catch{/* Do not block thread reads */}
 }
 return {ref:commentReference(e.receipt),name:e.name,username:e.username,profileId:e.profileId,message:e.message,created:e.created,amount:e.amount,...(e.ownerReply?{ownerReply:true,replyTo:e.replyTo}:{}),
  ...(e.media?{media:e.media.startsWith('yt:')?e.media:'attachment.'+e.media.split('.').pop()}:{}),
  ...(url?{sponsorUrl:url,sponsorId:e.sponsorId}:{}),
  ...(mine||studio?{searchStatus:e.searchConsent===true?searchableCommentStatus(e):undefined}:{}),
  ...(mine?{mine:true,...(e.sponsorId?{sponsorRequested:true,sponsorClicks:count}: {})}: {})
 }
}
export async function POST(req:Request){
 const multipart=req.headers.get('content-type')?.startsWith('multipart/form-data;')
 if(Number(req.headers.get('content-length'))>4300000)return fail('Maximum upload size is 4 MB.',413)
 if(req.headers.get('origin')!==new URL(req.url).origin||!multipart&&req.headers.get('content-type')!=='application/json')return fail('Invalid request.',403)
 if(multipart&&!req.headers.get('authorization'))return fail('Sign in to upload comment attachments.',401)
 const rate=await apiRateGuard(req,'comment-api');if(rate)return rate
 try{
  const form=multipart?await req.formData():null
  const input=form?JSON.parse(String(form.get('payload'))):await readBoundedJson(req,32000)
  if(input instanceof Response)return input
  if(!input||typeof input!=='object'||Array.isArray(input))return fail('Invalid request.')
  const {id,action,price,message,ref,youtube,sponsorUrl:rawSponsor,searchConsent:rawConsent}=input
  const studioAccess=await hasStudioSession()
  const badge=typeof id==='string'&&id.startsWith('badge:')
  if(!studioAccess){
   const adult=!badge&&(action==='preview'||action==='read')?readAudience(req)==='adult':await adultMember(req)
   if(!adult)return action==='preview'?reply({ageRestricted:true,enabled:false}):fail('Comments and paid interactions require an eligible adult account.',403)
  }
  // The signed-in profile is authoritative; a client cannot choose a different
  // name or username for a checkout. On read, preserve access to old comments
  // even if the account profile service is temporarily unavailable.
  let identity:Awaited<ReturnType<typeof verifiedProfile>>=null
  let profileUnavailable=false
  if(action!=='preview'&&(req.headers.has('authorization')||action==='checkout')){
   try{identity=await verifiedProfile(req)}catch{
    if(action==='checkout')return fail('Could not verify your Aempy profile.',503)
    profileUnavailable=true
    // Privacy withdrawal must not require a working profile table. Verify the
    // account itself, without choosing an identity from submitted fields.
    if(action==='search-withdraw'){const user=await verifiedMember(req);if(user)identity={user,profile:null}}
   }
  }
  if(action==='checkout'&&!identity)return fail('Sign in to comment.',401)
  if(action==='checkout'&&!identity?.profile)return reply({error:'Complete your Aempy profile before commenting.',needsProfile:true},409)
  const upload=form?.get('upload')
  if(form&&(action!=='checkout'||!(upload instanceof File)))return fail('Invalid upload.')
  const item=typeof id==='string'&&await subject(id,req)
  if(!item)return fail('Post unavailable.',404)
  const {key,owner,studio,back,payee}=item
  const base='https://www.aempy.com'+back+'?comments='+encodeURIComponent(id)
  const config=badge&&!process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')?null:payment()
  const minimum=badge?200:100
  // Lightweight public feed preview, never return receipts, attachment URLs or account identity.
  // Only the visible feed requests this; the full thread remains a separate action.
  if(action==='preview'){
   const {thread}=await read(key)
   const entries=thread.entries.filter(e=>e.message||e.media)
   const top=entries.filter(e=>e.name&&Number.isInteger(e.amount)&&e.amount!>=100&&e.amount!<=50000)
    .sort((a,b)=>b.amount!-a.amount!||b.created-a.created)[0]
   const validPrice=Number.isInteger(thread.price)&&thread.price>=minimum&&thread.price<=50000
   let enabled=false
   if(config&&validPrice){
    try{
     const account=await destination(config.stripe,payee)
     enabled=account?.capabilities?.transfers==='active'&&account.payouts_enabled===true
    }catch{/* Fail closed for checkout; the verified public comment can still be shown. */}
   }
   const text=top?[...top.message]:[]
   return reply({count:entries.length,price:validPrice?thread.price:0,enabled,top:top?{
    name:top.name,username:top.username,profileId:top.profileId,amount:top.amount,message:text.slice(0,180).join('')+(text.length>180?'…':''),hasMedia:!!top.media
   }:null})
  }
  if(action==='connect'){
   if(!owner||!config)return fail('Payout setup unavailable.',403)
   const account=await destination(config.stripe,payee,true)
   if(!account||account.payouts_enabled&&account.capabilities?.transfers==='active')return fail('Payout setup unavailable.',503)
   const link=await config.stripe.accountLinks.create({account:account.id,type:'account_onboarding',refresh_url:base,return_url:base})
   return reply({url:link.url})
  }
  if(action==='price'){
   if(!owner)return fail('Only the publisher can set the price.',403)
   if(!Number.isInteger(price)||price<minimum||price>50000)return fail('Choose $'+minimum/100+' to $500.')
   await update(key,t=>{t.price=price})
  }else if(action==='owner-reply'){
   if(!badge||!owner||!identity?.profile)return fail('Only the badge owner can reply.',403)
   if(typeof message!=='string'||!message.trim()||message.length>400||typeof ref!=='string')return fail('Write a reply of 1–400 characters.')
   let found=false
   await update(key,t=>{
    const parent=t.entries.find(e=>commentReference(e.receipt)===ref&&!e.ownerReply&&!!e.name&&!!e.amount)
    if(!parent)return false
    found=true
    const receipt=createHash('sha256').update('aempy-badge-owner-reply:'+key+':'+parent.receipt).digest('hex'),previous=t.entries.find(e=>e.receipt===receipt)
    const data={receipt,name:identity!.profile!.displayName,username:identity!.profile!.username,profileId:profileIdFromUser(identity!.user.id),message:message.trim(),created:previous?.created||Date.now(),replyTo:ref,ownerReply:true as const}
    if(previous)Object.assign(previous,data);else t.entries.unshift(data)
   })
   if(!found)return fail('Comment unavailable.',404)
  }else if(action==='hide'){
   if(!studio)return fail('Studio access required.',403)
   await update(key,t=>{const entry=t.entries.find(e=>commentReference(e.receipt)===ref);if(entry){entry.name='';entry.message='';delete entry.username;delete entry.profileId;delete entry.media;delete entry.searchConsent;delete entry.searchReview;delete entry.sponsorUrl;delete entry.sponsorId}})
  }else if(action==='search-withdraw'){
   if(!identity)return fail('Sign in to manage this comment.',401)
   const profileId=profileIdFromUser(identity.user.id)
   let found=false
   await update(key,t=>{const entry=t.entries.find(e=>commentReference(e.receipt)===ref&&e.profileId===profileId&&!!e.name);found=!!entry;if(!entry)return false;delete entry.searchConsent;delete entry.searchReview;delete entry.sponsorUrl})
   if(!found)return fail('Comment unavailable.',404)
  }else if(action!=='read'&&action!=='checkout')return fail('Invalid action.')
  const {thread}=await read(key)
  // A successful privacy withdrawal/hide stays successful even when Stripe
  // is offline. Checkout itself still fails closed without verified payouts.
  const account=config?await destination(config.stripe,payee).catch(()=>null):null
  const enabled=!!config&&account?.capabilities?.transfers==='active'&&account.payouts_enabled&&(!badge||thread.price>=minimum)
  const share=config?.share
  if(action!=='checkout'){
   const viewer=identity?profileIdFromUser(identity.user.id):undefined
   const entries=await Promise.all(thread.entries.filter(e=>(e.message||e.media)&&(!e.replyTo||thread.entries.some(parent=>commentReference(parent.receipt)===e.replyTo&&!!parent.name))).map(e=>publicEntry(e,viewer,studio)))
   return reply({owner,studio,share,enabled,liveCheckout:process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')===true,profile:identity?.profile??null,profileUnavailable,creditsPreview:!badge&&creditsPreviewEnabled(),badge,minimum,price:thread.price,entries})
  }
  if(badge&&(form||youtube||rawSponsor||rawConsent===true))return fail('Badge discussions support text comments only.')
  if(badge&&owner)return fail('Reply to your supporters without paying.',403)
  if(!config||!account||!enabled||!thread.price)return fail('Paid comments are not open yet.',409)
  if(price!==thread.price)return fail('The price changed. Reopen comments to review it.',409)
  if(typeof message!=='string'||(!message.trim()&&!upload&&!youtube)||message.length>400)return fail('Enter a comment or attachment.')
  const consent=rawConsent===true
  const sponsorUrl=rawSponsor===undefined||rawSponsor===''?null:safeSponsorUrl(rawSponsor)
  if(rawSponsor!==undefined&&rawSponsor!==''&&!sponsorUrl)return fail('Enter a valid public HTTPS website link.')
  if(sponsorUrl&&!process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_'))return fail('Sponsored links are not available in test checkout.')
  const profile=identity!.profile!
  if(sponsorUrl&&!consent)return fail('Sponsored links require your consent to public search review.')
  if(consent&&!eligibleSearchComment({live:true,searchConsent:true,name:profile.displayName,username:profile.username,profileId:profileIdFromUser(identity!.user.id),message:message.trim(),created:Date.now(),media:upload||youtube?'attachment':''}))return fail('Search review requires a meaningful text-only comment (30+ characters), without other links, email addresses, or media. Uncheck review to submit an ordinary comment.')
  let media=''
  if(youtube){
   if(upload||typeof youtube!=='string'||!/^[-\w]{11}$/.test(youtube))return fail('Invalid YouTube video.')
   media='yt:'+youtube
  }
  if(upload instanceof File){
   if(!upload.size||upload.size>4000000)return fail('Choose a file up to 4 MB.',413)
   const bytes=Buffer.from(await upload.arrayBuffer())
   const ext=uploadFormat(bytes)
   if(!ext)return fail('Choose a JPEG, PNG, WebP, GIF, MP4 or WebM file.')
   media=randomUUID()+'.'+ext
   await put('comment-media/'+media,bytes,{access:'private',addRandomSuffix:false,contentType:'application/octet-stream'})
  }
  const session=await config.stripe.checkout.sessions.create({
   mode:'payment',payment_method_types:['card'],success_url:base+'&paid={CHECKOUT_SESSION_ID}',cancel_url:base,
   line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:thread.price,product_data:{name:'One public comment on Aempy',description:badge?'Interest badge discussion':'Post: '+id}}}],
   payment_intent_data:{transfer_data:{destination:account.id,amount:Math.round(thread.price*config.share/100)}},
   metadata:{product:'aempy-comment',paymentVersion:'2',payee,destination:account.id,thread:key,id,...(item.recipientProfileId?{recipientProfileId:item.recipientProfileId}:{}),creatorAmount:String(Math.round(thread.price*config.share/100)),name:profile.displayName,username:profile.username,profileId:profileIdFromUser(identity!.user.id),message:message.trim(),media,price:String(thread.price),...(consent?{searchConsent:'yes'}:{}),...(sponsorUrl?{sponsorUrl}:{})}
  }).catch(async error=>{
   if(upload)await del('comment-media/'+media)
   throw error
  })
  return reply({url:session.url})
 }catch{return fail('Comments are temporarily unavailable. Please try again.',503)}
}
