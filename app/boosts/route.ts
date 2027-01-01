import {apiRateGuard,readBoundedJson} from '../../lib/security-rate-limit'
import {readAudience,adultMember} from '../../lib/age-session'
import {cookies} from 'next/headers'
import {randomUUID,createHmac,timingSafeEqual} from 'node:crypto'
import Stripe from 'stripe'
import {subject} from '../../lib/paid-comments'
import {verifiedMember} from '../../lib/member'
import {active,enabled,plans,impression,progress,recordAdClick} from '../../lib/boosts'

export const dynamic='force-dynamic'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
function sign(visitor:string,campaign:string,key:string,issued:number){
 return createHmac('sha256',process.env.STUDIO_SESSION_SECRET!).update(JSON.stringify(['placement',visitor,campaign,key,issued])).digest('hex')
}
export async function GET(req:Request){
 if(readAudience(req)!=='adult')return reply({active:[],plans:{},enabled:false})
 const rate=await apiRateGuard(req,'ad-delivery-api');if(rate)return rate
 const games=new URL(req.url).searchParams.get("placement")==="games"
 const jar=await cookies()
 const visitor=jar.get('aempy_ad')?.value||randomUUID()
 jar.set('aempy_ad',visitor,{path:'/boosts',httpOnly:true,secure:true,sameSite:'lax',maxAge:172800})
 const issued=Date.now()
 const offers=process.env.STUDIO_SESSION_SECRET?(await active(visitor,games)).map(c=>({...c,issued,proof:sign(visitor,c.campaign,c.key,issued)})):[]
 if(games){
  const ads:typeof offers=[]
  while(offers.length&&ads.length<3){
   const [offer]=offers.splice(Math.floor(Math.random()*offers.length),1)
   if(!ads.some(x=>x.ad?.url===offer.ad?.url))ads.push(offer)
  }
  return reply({active:ads})
 }
 return reply({plans,enabled:enabled(),active:offers})
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply(null,403)
 const rate=await apiRateGuard(req,'ad-delivery-api');if(rate)return rate
 const input=await readBoundedJson(req,12000);if(input instanceof Response)return input
 if(['progress','impression','click'].includes(input?.action)){if(readAudience(req)!=='adult')return reply(null,403)}else if(!await adultMember(req))return reply({error:'Boosts require an eligible adult account.'},403)
 if(input?.action==='progress'&&typeof input.session==='string')return reply(await progress(input.session))
 if(input?.action==='impression'||input?.action==='click'){
  const visitor=(await cookies()).get('aempy_ad')?.value
  if(!visitor||typeof input.campaign!=='string'||typeof input.key!=='string')return reply(null,400)
  const age=Date.now()-input.issued
  if(!Number.isSafeInteger(input.issued)||age<(input.action==='click'?0:2000)||age>3600000||typeof input.proof!=='string'||!/^[a-f0-9]{64}$/.test(input.proof))return reply(null,403)
  const expected=sign(visitor,input.campaign,input.key,input.issued)
  if(!timingSafeEqual(Buffer.from(expected),Buffer.from(input.proof)))return reply(null,403)
  return reply({counted:await (input.action==='click'?recordAdClick(visitor,input.campaign,input.key):impression(visitor,input.campaign,input.key))})
 }
 if(input?.action!==undefined&&input.action!=='checkout')return reply({error:'Invalid boost action.'},400)
 const purchaser=await verifiedMember(req)
 if(!purchaser)return reply({error:'Sign in first.'},401)
 if(!enabled())return reply({error:'Boost checkout is not available yet.'},503)
 if(typeof input?.id!=='string'||!/^[-\w]{11}$/.test(input.id)||typeof input.quantity!=='string'||!Object.hasOwn(plans,input.quantity))return reply({error:'Invalid boost.'},400)
 const {id,quantity}=input
 const post=await subject(id)
 if(!post||input.key!==post.key)return reply({error:'This post is no longer available.'},404)
 if(input.amount!==plans[quantity])return reply({error:'Pricing changed. Reload to see current prices.'},409)
 const link='https://www.aempy.com/watch/'+id
 const stripe=new Stripe(process.env.STRIPE_SECRET_KEY!)
 const session=await stripe.checkout.sessions.create({
  mode:'payment',payment_method_types:['card'],success_url:link+'?boost=return#session={CHECKOUT_SESSION_ID}',cancel_url:link,
  line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:plans[quantity],product_data:{name:'Aempy post boost · '+quantity+' impressions',description:link}}}],
  metadata:{product:'aempy-boost',key:post.key,quantity,owner:purchaser.id}
 })
 return reply({url:session.url})
}
