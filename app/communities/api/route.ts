import {apiRateGuard} from '../../../lib/security-rate-limit'
import {verifiedProfile} from '../../../lib/member'
import {memberAudience} from '../../../lib/age-session'
import {profileIdFromUser} from '../../../lib/public-profile'
import {communityAction,updateCommunities,readCommunities} from '../../../lib/communities'
export const dynamic='force-dynamic'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}})
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'Unauthorized request.'},403)
 if(Number(req.headers.get('content-length'))>18000)return reply({error:'Request too large.'},413)
 const rate=await apiRateGuard(req,'community-api');if(rate)return rate
 try{
  const raw=await req.text()
  if(raw.length>18000)return reply({error:'Request too large.'},413)
  const x=JSON.parse(raw)
  if(!x||typeof x!=='object'||Array.isArray(x))return reply({error:'Invalid request.'},400)
  const [member,audience]=await Promise.all([verifiedProfile(req),memberAudience(req)])
  if(!member)return reply({error:'Sign in to join or create communities.'},401)
  if(!['mine','read','title','titleParties'].includes(x.action)){const memberRate=await apiRateGuard(req,'community-member',member.user.id);if(memberRate)return memberRate}
  if(audience!=='adult')return reply({error:'Communities are currently available to signed-in adult accounts.'},403)
  if(!member.profile)return reply({error:'Complete your public username and display name first.'},403)
  const person={id:profileIdFromUser(member.user.id),name:member.profile!.displayName,username:member.profile!.username}
  const library=await import('../../../lib/interest-library')
  if(x.action==='title'||x.action==='joinTitle'||x.action==='leaveTitle'){
   if(!library.keyValid(x.titleKey))return reply({error:'Title unavailable.'},404)
   const key=x.titleKey as string
   if(x.action!=='title'){
    if(x.confirm!==true)return reply({error:'Confirm the badge visibility change.'},400)
    const own=await library.ownLibrary(person.id,'adult'),entry=own.entries.find(row=>row.key===key)
    if(x.action==='joinTitle'&&!entry?.visible){
     const changed=await library.editLibrary(person.id,'adult',entry?{action:'visibility',key,visible:true}:{action:'add',key,visible:true})
     if(changed.status!==200)return reply({error:changed.error||'Could not join.'},changed.status)
    }else if(x.action==='leaveTitle'&&entry?.visible){
     const changed=await library.editLibrary(person.id,'adult',{action:'visibility',key,visible:false})
     if(changed.status!==200)return reply({error:changed.error||'Could not leave.'},changed.status)
    }
   }
   const data=await library.titleCommunityPeople(key,person.id)
   if(!data)return reply({error:'Title unavailable.'},404)
   const {state}=await readCommunities()
   const parties=communityAction(state,person,{action:'titleParties',titleKey:key})
   return reply({...data,...parties.data as object})
  }
  if(x.action==='mine'){
   const {state}=await readCommunities(),result=communityAction(state,person,x)
   const titleCommunities=await library.titleCommunities(person.id)
   return reply({...result.data as object,titleCommunities},result.status)
  }
  let keys=new Set<string>(),targetKeys=new Set<string>()
  if(x.action==='createParty'||x.action==='join'){
   // Only modern title parties require a currently shared badge. Read the
   // trusted catalog and private shelf server-side, never client claims.
   const {state}=await readCommunities(),party=state.communities.find(c=>c.slug===x.slug)
   if(x.action==='createParty'||party?.titleKey){
    const titles=await library.titleCommunities(person.id);keys=new Set(titles.map(t=>t.key))
    if(x.action==='createParty'){
     const title=titles.find(t=>t.key===x.titleKey)
     if(!title||!library.keyValid(x.titleKey))return reply({error:'Join the title community with a public badge before creating a party.'},403)
     x.category=title.kind==='game'?'Gaming':/anime/i.test(title.label)?'Anime':/movie/i.test(title.label)?'Movies':'Other'
    }
   }
  }
  if(x.action==='invite'){
   if(typeof x.target!=='string'||!await library.canInvite(x.target))return reply({error:'This member does not accept invitations.'},403)
   const {state}=await readCommunities(),party=state.communities.find(c=>c.slug===x.slug)
   if(party?.titleKey)targetKeys=await library.sharedTitleKeys(x.target)
  }
  const result=await updateCommunities(s=>communityAction(s,person,x,Date.now(),keys,targetKeys))
  return reply(result.data,result.status)
 }catch{return reply({error:'Community service temporarily unavailable. Try again.'},503)}
}
