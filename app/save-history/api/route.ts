import {apiRateGuard} from '../../../lib/security-rate-limit'
import {memberContext} from '../../../lib/member'
import {audienceFromBirthdate} from '../../../lib/age'
import {readPublicCatalog} from '../../../lib/gallery-posts'
import {readPrivateSaves} from '../../../lib/saved-collections'
export const dynamic='force-dynamic'
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization','X-Robots-Tag':'noindex, nofollow'}})
export async function GET(req:Request){
 const rate=await apiRateGuard(req,'library-api');if(rate)return rate
 try{
  const member=await memberContext(req)
  if(!member)return reply({error:'Sign in to see your save history.'},401)
  const [age,catalog]=await Promise.all([member.client.from('aempy_birthdays').select('birth_date').eq('user_id',member.user.id).maybeSingle(),readPublicCatalog()])
  if(age.error||!catalog.available)return reply({error:'Save history temporarily unavailable. Try again.'},503)
  const audience=audienceFromBirthdate(age.data?.birth_date)
  if(audience==='guest')return reply({error:'Confirm your age to view saved content.'},403)
  const posts=await readPrivateSaves(member.user.id,catalog.posts,audience)
  return reply({posts})
 }catch{return reply({error:'Save history temporarily unavailable. Try again.'},503)}
}
