import {del} from '@/lib/private-storage'
import Stripe from 'stripe'
import {publish,validUpload} from '../../../lib/paid-comments'
export async function POST(req:Request){
 const secret=process.env.STRIPE_SECRET_KEY
 const hook=process.env.STRIPE_COMMENT_WEBHOOK_SECRET
 if(!secret||!hook)return new Response(null,{status:503})
 let event:Stripe.Event
 try{
  event=new Stripe(secret).webhooks.constructEvent(await req.text(),req.headers.get('stripe-signature')||'',hook)
 }catch{return new Response(null,{status:400})}
 if(!event.account&&event.type==='checkout.session.expired'&&event.livemode===secret.startsWith('sk_live_')){
  const m=event.data.object.metadata
  if(m?.product==='aempy-comment'&&validUpload(m.media))await del('comment-media/'+m.media)
 }
 if(!event.account&&event.type==='checkout.session.completed'&&event.livemode===secret.startsWith('sk_live_')){
  const session=event.data.object
  if(session.metadata?.product==='aempy-boost'||session.metadata?.product==='aempy-game-ad'){
   const {activate}=await import('../../../lib/boosts')
   await activate(await new Stripe(secret).checkout.sessions.retrieve(session.id))
  }else if(session.metadata?.product==='aempy-comment'){
   const verified=await new Stripe(secret).checkout.sessions.retrieve(session.id)
   await publish(verified,event.created*1000)
  }
 }
 return new Response(null,{status:200})
}
