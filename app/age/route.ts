import {apiRateGuard,readBoundedJson} from '../../lib/security-rate-limit'
import {memberContext} from '../../lib/member'
import {ageCookie,ageCookieName} from '../../lib/age-session'
import {ageAt,audienceFromBirthdate} from '../../lib/age'
export const dynamic='force-dynamic'
const attrs='; Path=/; HttpOnly; Secure; SameSite=Lax'
const reply=(body:unknown,status=200,value='')=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Set-Cookie':ageCookieName+'='+value+attrs+'; Max-Age='+(value?1800:0)}})
async function handle(req:Request,claim=false){
 try{
  const rate=await apiRateGuard(req,'age-api');if(rate)return rate
  const member=await memberContext(req)
  if(!member)return reply({error:'Sign in first.'},401)
  let row=await member.client.from('aempy_birthdays').select('birth_date').eq('user_id',member.user.id).maybeSingle()
  if(row.error)throw row.error
  if(!row.data&&claim){
   const data=await readBoundedJson(req,1024);if(data instanceof Response)return data
   const age=ageAt(data?.birthDate)
   if(age===null)return reply({error:'Enter a valid date of birth.'},400)
   if(age<13)return reply({error:'An Aempy account cannot be created for this date of birth. Contact Help & Safety if you need assistance.',ineligible:true},403)
   const inserted=await member.client.from('aempy_birthdays').insert({user_id:member.user.id,birth_date:data.birthDate}).select('birth_date').single()
   if(inserted.error?.code==='23505')row=await member.client.from('aempy_birthdays').select('birth_date').eq('user_id',member.user.id).maybeSingle()
   else if(inserted.error)throw inserted.error
   else row=inserted
  }
  if(row.error)throw row.error
  if(!row.data)return reply({status:'required'})
  const audience=audienceFromBirthdate(row.data.birth_date)
  if(audience==='guest')return reply({status:'ineligible'},403)
  const token=req.headers.get('authorization')!.slice(7)
  const signed=ageCookie(audience,token)
  if(!signed)return reply({error:'Please refresh your sign-in.'},503)
  return reply({status:audience},200,signed)
 }catch{return reply({error:'Age check is temporarily unavailable. Please try again.'},503)}
}
export const GET=(req:Request)=>handle(req)
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply({error:'Invalid request.'},403)
 return handle(req,true)
}
export async function DELETE(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin)return reply({error:'Invalid request.'},403)
 return reply({status:'guest'})
}
