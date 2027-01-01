import {apiRateGuard} from '../../../lib/security-rate-limit'
import {memberContext} from '../../../lib/member'
import {audienceFromBirthdate} from '../../../lib/age'
import {getPublicProfile,profileIdFromUser} from '../../../lib/public-profile'
import {validPublicId} from '../../../lib/profile'
import {socialProfile,changeProfileFollow,enableProfileFollowing} from '../../../lib/profile-social'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization','X-Robots-Tag':'noindex, nofollow'}})
async function context(req:Request){
 const m=await memberContext(req);if(!m)return null
 const {data,error}=await m.client.from('aempy_birthdays').select('birth_date').eq('user_id',m.user.id).maybeSingle()
 if(error)throw error
 return {uid:m.user.id,id:profileIdFromUser(m.user.id),audience:audienceFromBirthdate(data?.birth_date)}
}
export async function GET(req:Request){
 const rate=await apiRateGuard(req,'social-api');if(rate)return rate
 try{
  const m=await context(req);if(!m)return reply({error:'Sign in first.'},401)
  if(m.audience!=='adult')return reply({error:'Social profiles are available to adult accounts.'},403)
  const id=new URL(req.url).searchParams.get('profile')||m.id
  if(!validPublicId(id)||!await getPublicProfile(id))return reply({error:'Profile unavailable.'},404)
  return reply(await socialProfile(id,m.id,m.uid))
 }catch{return reply({error:'Social profile temporarily unavailable.'},503)}
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply({error:'Invalid request.'},403)
 const rate=await apiRateGuard(req,'social-api');if(rate)return rate
 try{
  const m=await context(req);if(!m)return reply({error:'Sign in first.'},401)
  if(m.audience!=='adult')return reply({error:'Social profiles are available to adult accounts.'},403)
  const memberRate=await apiRateGuard(req,'social-member',m.uid);if(memberRate)return memberRate
  const raw=await req.text();if(raw.length>1000)return reply({error:'Invalid request.'},400)
  const x=JSON.parse(raw);if(x?.action==='enable'&&typeof x.value==='boolean'){const r=await enableProfileFollowing(m.id,x.value);return r.status===200?reply(await socialProfile(m.id,m.id,m.uid)):reply(r,r.status)}
  if(!validPublicId(x?.profile)||typeof x.value!=='boolean')return reply({error:'Invalid follow.'},400)
  const result=await changeProfileFollow(m.id,x.profile,x.value,m.uid)
  return result.status===200?reply(await socialProfile(x.profile,m.id,m.uid)):reply(result,result.status)
 }catch{return reply({error:'Social profile temporarily unavailable.'},503)}
}
