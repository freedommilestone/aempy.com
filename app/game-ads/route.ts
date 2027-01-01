import {apiRateGuard,readBoundedJson} from '../../lib/security-rate-limit'
import {adultMember} from '../../lib/age-session'
import {get,put} from '@/lib/private-storage'
import {createClient} from '@supabase/supabase-js'
import {randomUUID} from 'node:crypto'
import Stripe from 'stripe'
import {approvedGameDraft} from '../../lib/advertiser-campaigns'
import {creative,gameEnabled,plans,sponsorStats} from '../../lib/boosts'

const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply(null,403)
 const rate=await apiRateGuard(req,'ad-dashboard-api');if(rate)return rate
 const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
 if(!token)return reply(null,401)
 const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
 const user=(await client.auth.getUser(token)).data.user
 if(!user||user.is_anonymous)return reply(null,401)
 if(!await adultMember(req))return reply({error:'Advertising requires an eligible adult account.'},403)
 const input=await readBoundedJson(req,12000);if(input instanceof Response)return input
 const path='game-ad-drafts/'+user.id+'.json'
 if(input?.action==='read'){
  const draft=await get(path,{access:'private',useCache:false})
  return reply({draft:draft?.stream?await new Response(draft.stream).json():null,plans,enabled:gameEnabled(),campaigns:await sponsorStats(user.id)})
 }
 if(!['save','checkout'].includes(input?.action))return reply(null,400)
 const ad=creative(input.ad||{})
 const quantity=input.quantity
 if(!ad||typeof quantity!=='string'||!Object.hasOwn(plans,quantity))return reply({error:'Check your ad fields and use a direct Steam or itch.io game URL.'},400)
 if(input.action==='checkout'&&(!gameEnabled()||input.amount!==plans[quantity]))return reply({error:'Checkout unavailable or price changed. Reload to check pricing.'},409)
 if(input.action==='checkout'&&!await approvedGameDraft(user.id,ad,quantity).catch(()=>false))return reply({error:'Submit this exact campaign and package from your Ads dashboard for approval before checkout.'},409)
 await put(path,JSON.stringify({ad,quantity}),{access:'private',allowOverwrite:true,addRandomSuffix:false,contentType:'application/json'})
 if(input.action==='save')return reply({saved:true})
 const page='https://www.aempy.com/games/sponsor'
 const session=await new Stripe(process.env.STRIPE_SECRET_KEY!).checkout.sessions.create({
  mode:'payment',payment_method_types:['card'],success_url:page+'?return=1',cancel_url:page,
  line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:plans[quantity],product_data:{name:'Discover Games · '+quantity+' impressions',description:ad.title}}}],
  metadata:{...ad,product:'aempy-game-ad',owner:user.id,key:'game-'+randomUUID(),quantity}
 })
 return reply({url:session.url})
}
