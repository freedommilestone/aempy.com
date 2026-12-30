import {memberContext} from '../../../lib/member'
import {audienceFromBirthdate} from '../../../lib/age'
import {creatorEarnings} from '../../../lib/creator-earnings'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization','X-Robots-Tag':'noindex, nofollow'}})
export async function GET(req:Request){
 try{
  const m=await memberContext(req);if(!m)return reply({error:'Sign in first.'},401)
  const {data,error}=await m.client.from('aempy_birthdays').select('birth_date').eq('user_id',m.user.id).maybeSingle()
  if(error)throw error
  if(audienceFromBirthdate(data?.birth_date)!=='adult')return reply({error:'Earnings are available to eligible adult accounts.'},403)
  return reply(await creatorEarnings(m.user.id))
 }catch{return reply({error:'Earnings temporarily unavailable.'},503)}
}
