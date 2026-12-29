import {creditsPreviewEnabled} from '../../lib/credits-preview'
import {verifiedMember} from '../../lib/member'
import {put,del} from '@vercel/blob'
import {randomUUID} from 'node:crypto'
import {subject,read,update,payment,destination,uploadFormat} from '../../lib/paid-comments'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error:string,status=400)=>reply({error},status)
export async function POST(req:Request){
 const multipart=req.headers.get('content-type')?.startsWith('multipart/form-data;')
 if(Number(req.headers.get('content-length'))>4300000)return fail('Maximum upload size is 4 MB.',413)
 if(req.headers.get('origin')!==new URL(req.url).origin||!multipart&&req.headers.get('content-type')!=='application/json')return fail('Invalid request.',403)
 try{
  const form=multipart?await req.formData():null
  const input=form?JSON.parse(String(form.get('payload'))):await req.json()
  const {id,action,price,name,message,receipt,youtube}=input
  if(action==='checkout'&&!await verifiedMember(req))return fail('Sign in to comment.',401)
  const upload=form?.get('upload')
  if(form&&(action!=='checkout'||!(upload instanceof File)))return fail('Invalid upload.')
  const item=typeof id==='string'&&await subject(id,req)
  if(!item)return fail('Post unavailable.',404)
  const {key,owner,studio,back,payee}=item
  const base='https://www.aempy.com'+back+'?comments='+encodeURIComponent(id)
  const config=payment()
  if(action==='connect'){
   if(!owner||!config)return fail('Payout setup unavailable.',403)
   const account=await destination(config.stripe,payee,true)
   if(!account||account.payouts_enabled&&account.capabilities?.transfers==='active')return fail('Payout setup unavailable.',503)
   const link=await config.stripe.accountLinks.create({account:account.id,type:'account_onboarding',refresh_url:base,return_url:base})
   return reply({url:link.url})
  }
  if(action==='price'){
   if(!owner)return fail('Only the publisher can set the price.',403)
   if(!Number.isInteger(price)||price<100||price>50000)return fail('Choose $1 to $500.')
   await update(key,t=>{t.price=price})
  }else if(action==='hide'){
   if(!studio)return fail('Studio access required.',403)
   await update(key,t=>{const entry=t.entries.find(e=>e.receipt===receipt);if(entry){entry.name='';entry.message='';delete entry.media}})
  }else if(action!=='read'&&action!=='checkout')return fail('Invalid action.')
  const {thread}=await read(key)
  const account=config?await destination(config.stripe,payee):null
  const enabled=!!config&&account?.capabilities?.transfers==='active'&&account.payouts_enabled
  const share=config?.share
  if(action!=='checkout')return reply({owner,studio,share,enabled,creditsPreview:creditsPreviewEnabled(),price:thread.price,entries:thread.entries.filter(e=>e.message||e.media)})
  if(!config||!account||!enabled||!thread.price)return fail('Paid comments are not open yet.',409)
  if(price!==thread.price)return fail('The price changed. Reopen comments to review it.',409)
  if(typeof name!=='string'||!name.trim()||name.length>32||typeof message!=='string'||(!message.trim()&&!upload&&!youtube)||message.length>400)return fail('Enter a display name and a comment.')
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
   line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:thread.price,product_data:{name:'One public comment on Aempy',description:'Post: '+id}}}],
   payment_intent_data:{transfer_data:{destination:account.id,amount:Math.round(thread.price*config.share/100)}},
   metadata:{product:'aempy-comment',thread:key,id,name:name.trim(),message:message.trim(),media,price:String(thread.price)}
  }).catch(async error=>{
   if(upload)await del('comment-media/'+media)
   throw error
  })
  return reply({url:session.url})
 }catch{return fail('Comments are temporarily unavailable. Please try again.',503)}
}
