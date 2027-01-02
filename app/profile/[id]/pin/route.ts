import {memberContext} from '../../../../lib/member'
import {profileIdFromUser,getPublicProfile} from '../../../../lib/public-profile'
import {validPublicId} from '../../../../lib/profile'
import {audienceFromBirthdate,contentAllowed} from '../../../../lib/age'
import {apiRateGuard,readBoundedJson} from '../../../../lib/security-rate-limit'
import {readPublicCatalog} from '../../../../lib/gallery-posts'
import {changeProfilePin,validPin,matchesPin} from '../../../../lib/profile-pins'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}})
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params
 if(!validPublicId(id)||req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return reply({error:'Invalid request.'},403)
 const rate=await apiRateGuard(req,'profile-api');if(rate)return rate
 try{
  const member=await memberContext(req)
  if(!member)return reply({error:'Sign in first.'},401)
  if(profileIdFromUser(member.user.id)!==id)return reply({error:'You can only pin posts on your own profile.'},403)
  const memberRate=await apiRateGuard(req,'social-member',member.user.id);if(memberRate)return memberRate
  if(!await getPublicProfile(id))return reply({error:'Profile unavailable.'},404)
  const body=await readBoundedJson(req,1024);if(body instanceof Response)return body
  const action=body?.action
  if((action!=='pin'&&action!=='unpin')||!validPin(body))return reply({error:'Invalid post.'},400)
  const target={postId:body.postId,created:body.created}
  if(action==='pin'){
   const [{data,error},catalog]=await Promise.all([member.client.from('aempy_birthdays').select('birth_date').eq('user_id',member.user.id).maybeSingle(),readPublicCatalog()])
   if(error||!catalog.available)return reply({error:'Posts temporarily unavailable.'},503)
   const audience=audienceFromBirthdate(data?.birth_date)
   if(audience==='guest')return reply({error:'Confirm your age first.'},403)
   const p=catalog.posts.find(x=>x.profileId===id&&matchesPin(x,target))
   if(!p||!contentAllowed(p,audience))return reply({error:'Only your own available posts can be pinned.'},404)
  }
  const result=await changeProfilePin(id,action,target)
  if(result.conflict)return reply({error:'Your pinned post changed. Refresh the profile first.'},409)
  return reply({ok:true})
 }catch{return reply({error:'Could not update your pinned post. Try again.'},503)}
}
