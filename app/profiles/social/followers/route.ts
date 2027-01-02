import {apiRateGuard} from '../../../../lib/security-rate-limit'
import {memberContext} from '../../../../lib/member'
import {audienceFromBirthdate} from '../../../../lib/age'
import {profileIdFromUser,getPublicProfileCards} from '../../../../lib/public-profile'
import {validPublicId} from '../../../../lib/profile'
import {readProfileFollows,effectiveProfileFollowing} from '../../../../lib/profile-social'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization','X-Robots-Tag':'noindex, nofollow'}})
export async function GET(req:Request){
 const rate=await apiRateGuard(req,'social-api');if(rate)return rate
 try{
  const m=await memberContext(req);if(!m)return reply({error:'Sign in first.'},401)
  const {data,error}=await m.client.from('aempy_birthdays').select('birth_date').eq('user_id',m.user.id).maybeSingle()
  if(error)throw error
  if(audienceFromBirthdate(data?.birth_date)!=='adult')return reply({error:'Member followers are available to adult accounts.'},403)
  const query=new URL(req.url).searchParams,raw=query.get('offset')||'0',offset=Number(raw)
  // The target is always the authenticated member. Caller-supplied profile
  // IDs cannot reveal another account's private graph.
  if(query.has('profile')||!/^\d{1,5}$/.test(raw)||offset>30000)return reply({error:'Invalid request.'},400)
  const id=profileIdFromUser(m.user.id),{rows}=await readProfileFollows()
  const ids=[...new Set(rows.filter(r=>r.to===id&&r.from!==id&&validPublicId(r.from)).sort((a,b)=>b.at-a.at).map(r=>r.from))]
  const [cards,following]=await Promise.all([getPublicProfileCards(ids.slice(offset,offset+30)),effectiveProfileFollowing(m.user.id,id)])
  const followed=new Set(following),people=cards.map(p=>({...p,followed:followed.has(p.id)}))
  return reply({people,linkedCount:ids.length,nextOffset:offset+30<ids.length?offset+30:null})
 }catch{return reply({error:'Followers temporarily unavailable.'},503)}
}
