import {verifiedProfile} from '../../../lib/member'
import {memberAudience} from '../../../lib/age-session'
import {profileIdFromUser} from '../../../lib/public-profile'
import {communityAction,updateCommunities} from '../../../lib/communities'
export const dynamic='force-dynamic'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}})
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'Unauthorized request.'},403)
 if(Number(req.headers.get('content-length'))>18000)return reply({error:'Request too large.'},413)
 try{
  const raw=await req.text()
  if(raw.length>18000)return reply({error:'Request too large.'},413)
  const x=JSON.parse(raw)
  if(!x||typeof x!=='object'||Array.isArray(x))return reply({error:'Invalid request.'},400)
  const [member,audience]=await Promise.all([verifiedProfile(req),memberAudience(req)])
  if(!member)return reply({error:'Sign in to join or create communities.'},401)
  if(audience!=='adult')return reply({error:'Communities are currently available to signed-in adult accounts.'},403)
  if(!member.profile)return reply({error:'Complete your public username and display name first.'},403)
  if(x.action==='invite'&&!await (await import('../../../lib/interest-library')).canInvite(x.target))return reply({error:'This member does not accept invitations.'},403)
  const result=await updateCommunities(s=>communityAction(s,{id:profileIdFromUser(member.user.id),name:member.profile!.displayName,username:member.profile!.username},x))
  return reply(result.data,result.status)
 }catch{return reply({error:'Community service temporarily unavailable. Try again.'},503)}
}
