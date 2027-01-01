import {apiRateGuard} from '../../../lib/security-rate-limit'
import {memberContext} from '../../../lib/member'
import {audienceFromBirthdate} from '../../../lib/age'
import {profileIdFromUser, getPublicProfile} from '../../../lib/public-profile'
import {ownLibrary,publicLibrary,peopleForTitle,gamePlayerCards,showViewerCards,editLibrary,profileKey,keyValid,sharedBadge} from '../../../lib/interest-library'
export const dynamic='force-dynamic'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization','X-Robots-Tag':'noindex, nofollow'}})
async function context(req:Request){
 const member=await memberContext(req)
 if(!member)return null
 const {data,error}=await member.client.from('aempy_birthdays').select('birth_date').eq('user_id',member.user.id).maybeSingle()
 if(error)throw error
 return {id:profileIdFromUser(member.user.id),audience:audienceFromBirthdate(data?.birth_date)}
}
export async function GET(req:Request){
 const rate=await apiRateGuard(req,'activity-api');if(rate)return rate
 try{
  const person=await context(req)
  if(!person)return reply({error:'Sign in to see your library.'},401)
  if(person.audience==='guest')return reply({error:'Confirm your age first.'},403)
  const url=new URL(req.url),target=url.searchParams.get('profile'),people=url.searchParams.get('people'),badge=url.searchParams.get('badge'),players=url.searchParams.get('players'),viewers=url.searchParams.get('viewers')
  if(players!==null||viewers!==null){
   if(person.audience!=='adult')return reply({error:'Social discovery is available to adults.'},403)
   const query=players??viewers!,kind=players!==null?'game':'show'
   if(target!==null||people!==null||badge!==null||players!==null&&viewers!==null||query.length>2500)return reply({error:'Invalid game selection.'},400)
   const keys=[...new Set(query.split(','))]
   if(keys.length<1||keys.length>24||keys.some(key=>!keyValid(key)||!key.startsWith(kind+':')))return reply({error:'Invalid game selection.'},400)
   return reply(players!==null?{players:await gamePlayerCards(keys,person.id)}:{viewers:await showViewerCards(keys,person.id)})
  }
  if(target!==null||people!==null||badge!==null){
   // Private badges are returned only to the verified account that owns
   // this exact profile, on the already private/no-store authenticated API.
   if(target===person.id&&people===null&&badge===null){
    const own=await ownLibrary(person.id,person.audience)
    const entries=own.canShare?own.entries.filter(e=>e.visible).map(({visible,...row})=>row):[]
    const privateEntries=own.entries.filter(e=>!own.canShare||!e.visible).map(({badgeHref, ...row})=>({...row,visible:false}))
    return reply({entries,privateEntries,self:true,canShare:own.canShare,invites:own.invites})
   }
   if(person.audience!=='adult')return reply({error:'Social discovery is available to adults.'},403)
   if(badge!==null){const data=await sharedBadge(badge);return data?reply({...data,self:data.id===person.id}):reply({error:'Badge is private or unavailable.'},404)}
   if(target!==null){if(!profileKey(target)||!await getPublicProfile(target))return reply({error:'Profile unavailable.'},404);return reply({...await publicLibrary(target),self:target===person.id})}
   const data=await peopleForTitle(people!,person.id)
   return data?reply(data):reply({error:'Title unavailable.'},404)
  }
  const own=await ownLibrary(person.id,person.audience)
  return reply(url.searchParams.get('summary')==='1'?{entries:own.entries,canShare:own.canShare,profile:own.profile}:own)
 }catch{return reply({error:'Library temporarily unavailable. Try again.'},503)}
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'Invalid request.'},403)
 const rate=await apiRateGuard(req,'activity-api');if(rate)return rate
 try{
  const person=await context(req)
  if(!person)return reply({error:'Sign in first.'},401)
  const memberRate=await apiRateGuard(req,'interaction-member',person.id);if(memberRate)return memberRate
  if(Number(req.headers.get('content-length'))>2000)return reply({error:'Request too large.'},413)
  const raw=await req.text();if(raw.length>2000)return reply({error:'Request too large.'},413)
  const x=JSON.parse(raw);if(!x||typeof x!=='object'||Array.isArray(x))return reply({error:'Invalid request.'},400)
  if(x.visible===true||x.action==='invites'&&x.value===true){if(!await getPublicProfile(person.id))return reply({error:'Complete your public profile first.'},403)}
  const result=await editLibrary(person.id,person.audience,x)
  return reply(result,result.status)
 }catch{return reply({error:'Library temporarily unavailable. Try again.'},503)}
}
