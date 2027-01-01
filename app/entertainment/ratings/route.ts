import {apiRateGuard} from '../../../lib/security-rate-limit'
import {memberContext} from '../../../lib/member'
import {mediaTitles} from '../../../lib/media-directory'
import {readPublicCatalog} from '../../../lib/gallery-posts'
import {seriesGroups} from '../../../lib/entertainment'
import {contentAllowed,audienceFromBirthdate,type Audience} from '../../../lib/age'
import {ratingInput,readRatings,setRating} from '../../../lib/game-ratings'
import {originalRatingId,seriesRatingId,titleRatingId} from '../../../lib/rating-markup'
export const dynamic='force-dynamic'
const json=(body:unknown,status=200,publicRead=false)=>Response.json(body,{status,headers:{'Cache-Control':publicRead?'public, max-age=0, s-maxage=30':'private, no-store','Vary':'Authorization, Cookie'}})
const scopeOf=(req:Request)=>new URL(req.url).searchParams.get('scope')==='ai'?'ai':'titles'
async function viewerAudience(member:NonNullable<Awaited<ReturnType<typeof memberContext>>>|null):Promise<Audience>{
 if(!member)return 'guest'
 const {data,error}=await member.client.from('aempy_birthdays').select('birth_date').eq('user_id',member.user.id).maybeSingle()
 if(error)throw error
 return audienceFromBirthdate(data?.birth_date)
}
async function eligible(scope:'ai'|'titles',audience:Audience){
 if(scope==='titles')return new Set(mediaTitles.map(t=>titleRatingId(t.id)))
 const catalog=await readPublicCatalog()
 if(!catalog.available)throw Error('Originals unavailable')
 const posts=catalog.posts.filter(p=>p.ai&&contentAllowed(p,audience))
 return new Set([...posts.flatMap(p=>{const id=originalRatingId(p);return id?[id]:[]}),...seriesGroups(posts).map(s=>seriesRatingId(s.id))])
}
export async function GET(req:Request){
 try{
  const scope=scopeOf(req),personalized=new URL(req.url).searchParams.get('mine')==='1'||req.headers.has('authorization')
  const member=personalized?await memberContext(req):null
  if(personalized&&!member)return json({error:'Sign in to view your ratings.'},401)
  // Catalog titles are informational. AI originals and series use the same
  // verified age/content policy as their pages. Never expose hidden IDs.
  const audience=scope==='ai'?await viewerAudience(member):'guest'
  const allowed=await eligible(scope,audience)
  const result=await readRatings(allowed,member?.user.id,'entertainment')
  return json({...(!personalized?{ratings:result.ratings}:result),eligible:[...allowed],canVote:!!member&&(scope!=='ai'||audience!=='guest')},200,!personalized&&scope==='titles')
 }catch{return json({error:'Entertainment ratings temporarily unavailable.'},503)}
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return json({error:'Invalid request.'},403)
 if(Number(req.headers.get('content-length'))>1024)return json({error:'Request too large.'},413)
 const rate=await apiRateGuard(req,'rating-api');if(rate)return rate
 try{
  const raw=await req.text()
  if(raw.length>1024)return json({error:'Request too large.'},413)
  let input;try{input=ratingInput(JSON.parse(raw),'entertainment')}catch{}
  if(!input)return json({error:'Choose a valid title and rating.'},400)
  const member=await memberContext(req)
  if(!member)return json({error:'Sign in to vote.'},401)
  const memberRate=await apiRateGuard(req,'rating-member',member.user.id);if(memberRate)return memberRate
  const scope=scopeOf(req),audience=scope==='ai'?await viewerAudience(member):'guest'
  if(scope==='ai'&&audience==='guest')return json({error:'Confirm your age to vote on originals.'},403)
  const allowed=await eligible(scope,audience)
  if(!allowed.has(input.id))return json({error:'Title unavailable.'},404)
  return json(await setRating(input.id,member.user.id,input.vote,'entertainment'))
 }catch{return json({error:'Your rating could not be saved. Try again.'},503)}
}
