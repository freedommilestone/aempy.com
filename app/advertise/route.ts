import {galleryInfo} from '../../lib/gallery-info'
import {plans,enabled,gameEnabled} from '../../lib/boosts'

// Pricing stays in sync with the real self-serve checkout.
export const dynamic='force-dynamic'
export async function GET(){
 const live=process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')===true
 const prices=Object.entries(plans).map(([quantity,cents])=>`<div class="pricePlan"><span>${Number(quantity).toLocaleString('en-US')} impressions</span><strong>$${(cents/100).toLocaleString('en-US',{minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2})}</strong></div>`).join('')
 return galleryInfo('advertise.html',{
  '<!--plans-->':prices,
  '<!--boost-status-->':enabled()&&live?'Review checkout in the post menu.':'Boost checkout is not open yet.',
  '<!--game-status-->':gameEnabled()&&live?'Review checkout in the ad builder.':'You can save a private draft. Checkout is not open yet.'
 })
}
