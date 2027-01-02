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
  if(audience==='guest')return reply({error:'Confirm your date of birth to use communities.'},403)
  if(!member.profile)return reply({error:'Complete your public username and display name first.'},403)
  const person={id:profileIdFromUser(member.user.id),name:member.profile!.displayName,username:member.profile!.username}
  const library=await import('../../../lib/interest-library')
  if(x.action==='title'||x.action==='joinTitle'||x.action==='leaveTitle'){
   if(!library.keyValid(x.titleKey))return reply({error:'Title unavailable.'},404)
   const key=x.titleKey as string
   if(x.action!=='title'){
    if(x.confirm!==true)return reply({error:'Confirm your community membership change.'},400)
    const changed=await library.setTitleMembership(person.id,key,x.action==='joinTitle',audience)
    if(changed.status!==200)return reply({error:changed.error||'Could not update membership.'},changed.status)
   }
   if(x.summary===true){
    const membership=await library.titleMembership(key,person.id,audience)
    return membership?reply(membership):reply({error:'Title unavailable.'},404)
   }
   const data=await library.titleCommunityPeople(key,person.id,audience)
   if(!data)return reply({error:'Title unavailable.'},404)
   const {state}=await readCommunities()
   const parties=communityAction(state,person,{action:'titleParties',titleKey:key},Date.now(),new Set(),new Set(),audience)
   return reply({...data,...parties.data as object})
  }
  if(x.action==='roster'){
   if(audience==='teen')return reply({error:'Member rosters are private.'},403)
   if(!library.keyValid(x.titleKey)||x.after!=null&&!library.profileKey(x.after))return reply({error:'Invalid member list request.'},400)
   const roster=await library.joinedCommunityRoster(x.titleKey,person.id,x.after||undefined)
   if(roster.status!==200)return reply({error:roster.error},roster.status)
   return reply({title:roster.title,memberCount:roster.memberCount,people:roster.people,nextCursor:roster.nextCursor})
  }
  if(x.action==='mine'){
   const [{state},directory]=await Promise.all([readCommunities(),library.joinedCommunityDirectory(person.id,x.withMemberPreviews===true,audience)])
   const result=communityAction(state,person,x,Date.now(),new Set(),new Set(),audience)
   return reply({...result.data as object,...directory,partyAccess:audience},result.status)
  }
  let keys=new Set<string>(),targetKeys=new Set<string>()
  if(x.action==='createParty'||x.action==='join'){
   // Only modern title parties require current title membership. Read the
   // trusted catalog and private shelf server-side, never client claims.
   const {state}=await readCommunities(),party=state.communities.find(c=>c.slug===x.slug)
   if(x.action==='createParty'||party?.titleKey){
    const titles=await library.titleCommunities(person.id,audience);keys=new Set(titles.map(t=>t.key))
    if(x.action==='createParty'){
     const title=titles.find(t=>t.key===x.titleKey)
     if(!title||!library.keyValid(x.titleKey))return reply({error:'Join the title community before creating a party.'},403)
     x.category=title.kind==='game'?'Gaming':/anime/i.test(title.label)?'Anime':/movie/i.test(title.label)?'Movies':'Other'
    }
   }
  }
  if(x.action==='invite'){
   if(audience==='teen')return reply({error:'Teen parties use reviewed peer listings.'},403)
   if(typeof x.target!=='string'||!await library.canInvite(x.target))return reply({error:'This member does not accept invitations.'},403)
   const {state}=await readCommunities(),party=state.communities.find(c=>c.slug===x.slug)
   if(party?.titleKey)targetKeys=await library.sharedTitleKeys(x.target)
  }
  const result=await updateCommunities(s=>communityAction(s,person,x,Date.now(),keys,targetKeys,audience))
  return reply(result.data,result.status)
 }catch{return reply({error:'Community service temporarily unavailable. Try again.'},503)}
}
