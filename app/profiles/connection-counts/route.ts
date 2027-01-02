import {apiRateGuard} from '../../../lib/security-rate-limit'
import {memberContext} from '../../../lib/member'
import {audienceFromBirthdate} from '../../../lib/age'
import {connectionCounts} from '../../../lib/connection-counts'
export const dynamic='force-dynamic'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization','X-Robots-Tag':'noindex, nofollow'}})
export async function GET(req:Request){
 const rate=await apiRateGuard(req,'social-api');if(rate)return rate
 try{
  const member=await memberContext(req)
  if(!member)return reply({error:'Sign in first.'},401)
  const {data,error}=await member.client.from('aempy_birthdays').select('birth_date').eq('user_id',member.user.id).maybeSingle()
  if(error)throw error
  return reply(await connectionCounts(member.user.id,audienceFromBirthdate(data?.birth_date)))
 }catch{return reply({error:'Connection counts temporarily unavailable.'},503)}
}
