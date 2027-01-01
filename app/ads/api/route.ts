import {apiRateGuard} from '../../../lib/security-rate-limit'
import {memberContext} from '../../../lib/member'
import {audienceFromBirthdate} from '../../../lib/age'
import {advertiserSnapshot,modifyDraft,requestAdReview} from '../../../lib/advertiser-campaigns'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization','X-Robots-Tag':'noindex, nofollow'}})
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply({error:'Invalid request.'},403)
 const rate=await apiRateGuard(req,'ad-dashboard-api');if(rate)return rate
 try{
  const member=await memberContext(req)
  if(!member)return reply({error:'Sign in first.'},401)
  const {data,error}=await member.client.from('aempy_birthdays').select('birth_date').eq('user_id',member.user.id).maybeSingle()
  if(error)throw error
  const audience=audienceFromBirthdate(data?.birth_date)
  if(audience!=='adult')return reply({error:'Advertising is available to adult accounts with a confirmed birthday.'},403)
  const raw=await req.text()
  if(raw.length>6000)return reply({error:'Campaign request too large.'},413)
  let input;try{input=JSON.parse(raw)}catch{return reply({error:'Invalid request.'},400)}
  if(!input||typeof input!=='object'||Array.isArray(input))return reply({error:'Invalid request.'},400)
  if(input.action==='read')return reply(await advertiserSnapshot(member.user.id))
  if(input.action==='auction-read')return reply(await (await import('../../../lib/placement-auctions')).auctionSnapshot(member.user.id))
  if(['auction-submit','auction-withdraw'].includes(input.action)){
   const result=await (await import('../../../lib/placement-auctions')).submitAuctionBid(member.user.id,input)
   return reply(result.error?{error:result.error}:{success:true},result.status)
  }
  if(input.action==='opportunities')return reply(await (await import('../../../lib/ad-opportunities')).advertiserOpportunities())
  if(['request-review','withdraw-review'].includes(input.action)){const r=await requestAdReview(member.user.id,input);return reply(r.error?{error:r.error}:{success:true},r.status)}
  const result=await modifyDraft(member.user.id,input)
  return reply(result.error?{error:result.error}:{draft:result.draft},result.status)
 }catch{return reply({error:'Advertising dashboard temporarily unavailable. Please retry.'},503)}
}
