import {subject,read,update,payment,destination} from '../../lib/paid-comments'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error:string,status=400)=>reply({error},status)
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return fail('Invalid request.',403)
 try{
  const {id,action,price,name,message,receipt}=await req.json()
  const item=typeof id==='string'&&await subject(id)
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
   await update(key,t=>{const entry=t.entries.find(e=>e.receipt===receipt);if(entry){entry.name='';entry.message=''}})
  }else if(action!=='read'&&action!=='checkout')return fail('Invalid action.')
  const {thread}=await read(key)
  const account=config?await destination(config.stripe,payee):null
  const enabled=!!config&&account?.capabilities?.transfers==='active'&&account.payouts_enabled
  const share=config?.share
  if(action!=='checkout')return reply({owner,studio,share,enabled,price:thread.price,entries:thread.entries.filter(e=>e.message)})
  if(!config||!account||!enabled||!thread.price)return fail('Paid comments are not open yet.',409)
  if(price!==thread.price)return fail('The price changed. Reopen comments to review it.',409)
  if(typeof name!=='string'||!name.trim()||name.length>32||typeof message!=='string'||!message.trim()||message.length>400)return fail('Enter a display name and a comment.')
  const session=await config.stripe.checkout.sessions.create({
   mode:'payment',payment_method_types:['card'],success_url:base+'&paid={CHECKOUT_SESSION_ID}',cancel_url:base,
   line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:thread.price,product_data:{name:'One public comment on Aempy',description:'Post: '+id}}}],
   payment_intent_data:{transfer_data:{destination:account.id,amount:Math.round(thread.price*config.share/100)}},
   metadata:{product:'aempy-comment',thread:key,id,name:name.trim(),message:message.trim(),price:String(thread.price)}
  })
  return reply({url:session.url})
 }catch{return fail('Comments are temporarily unavailable. Please try again.',503)}
}
