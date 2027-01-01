import {apiRateGuard} from '../../../lib/security-rate-limit'
import {getPublicProfile,profileIdFromUser} from '../../../lib/public-profile'
import {verifiedMember} from '../../../lib/member'
import {contentAllowed} from '../../../lib/age'
import {repostKey} from '../../../lib/repost-discovery'
import {memberAudience} from '../../../lib/age-session'
import {readPublicCatalog,type PublicPost} from '../../../lib/gallery-posts'
import {collectionOwner,readPrivateLibrary,savedCollectionAction,updateSavedCollections} from '../../../lib/saved-collections'
export const dynamic='force-dynamic'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}})
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'Unauthorized request.'},403)
 if(Number(req.headers.get('content-length'))>12000)return reply({error:'Request too large.'},413)
 const rate=await apiRateGuard(req,'library-api');if(rate)return rate
 try{
  const raw=await req.text();if(raw.length>12000)return reply({error:'Request too large.'},413)
  const x=JSON.parse(raw);if(!x||typeof x!=='object'||Array.isArray(x))return reply({error:'Invalid request.'},400)
  const user=await verifiedMember(req)
  if(!user)return reply({error:'Sign in to manage your collections.'},401)
  if(!['mine','private','delete','remove'].includes(x.action)){const memberRate=await apiRateGuard(req,'interaction-member',user.id);if(memberRate)return memberRate}
  const [audience,catalog]=await Promise.all([memberAudience(req),readPublicCatalog()])
  if(audience==='guest'&&!['mine','private','delete','remove'].includes(x.action))return reply({error:'Complete age confirmation first.'},403)
  // Privacy actions must work even if the content catalog is unavailable.
  if(!catalog.available&&!['mine','private','delete','remove'].includes(x.action))return reply({error:'Post catalog unavailable. Try again.'},503)
  const posts:PublicPost[]=catalog.available&&audience!=='guest'?catalog.posts:[]
  let profileId:string|undefined
  if(audience==='adult'&&(x.action==='profileLink'&&x.value===true||x.action==='publish'&&x.showOnProfile===true)){const id=profileIdFromUser(user.id);if(await getPublicProfile(id))profileId=id}
  const r=await updateSavedCollections(s=>savedCollectionAction(s,collectionOwner(user.id),audience,x,posts,Date.now(),profileId),{userId:user.id,skipSync:['private','delete','remove'].includes(x.action)})
  if(x.action==='mine'&&r.status===200){
   const library=catalog.available&&audience!=='guest'?await readPrivateLibrary(user.id,posts,audience).catch(()=>null):null
   const candidate=posts.find(p=>x.postId===p.id&&x.key===repostKey(p))
   const safeCandidate=candidate?contentAllowed(candidate,audience):false
   return reply({...r.data as object,saves:library?.saves??null,reposts:library?.reposts??null,candidate:safeCandidate&&candidate?{id:candidate.id,key:x.key,title:candidate.title,channel:candidate.channelLabel||candidate.channel}:null})
  }
  return reply(r.data,r.status)
 }catch{return reply({error:'Collections temporarily unavailable. Try again.'},503)}
}
