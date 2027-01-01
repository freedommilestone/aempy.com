import {apiRateGuard} from '../../../lib/security-rate-limit'
import {verifiedMember} from '../../../lib/member'
import {memberAudience} from '../../../lib/age-session'
import {notifications} from '../../../lib/notifications'
export const dynamic='force-dynamic'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}})
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'Unauthorized request.'},403)
 if(Number(req.headers.get('content-length'))>5000)return reply({error:'Request too large.'},413)
 const rate=await apiRateGuard(req,'notification-api');if(rate)return rate
 let action:Record<string,unknown>
 try{const text=await req.text();if(text.length>5000)return reply({error:'Request too large.'},413);action=JSON.parse(text);if(!action||!['read','mark','markAll','preferences'].includes(String(action.action)))return reply({error:'Invalid action.'},400)}catch{return reply({error:'Invalid request.'},400)}
 try{
  const [user,audience]=await Promise.all([verifiedMember(req),memberAudience(req)])
  if(!user)return reply({error:'Sign in to see your notifications.'},401)
  if(action.action!=='read'){const memberRate=await apiRateGuard(req,'interaction-member',user.id);if(memberRate)return memberRate}
  if(audience==='guest')return reply({error:'Complete your account age settings.'},403)
  const result=await notifications(user.id,audience,action)
  return reply(result.data,result.status)
 }catch{return reply({error:'Notifications temporarily unavailable. Please try again.'},503)}
}
