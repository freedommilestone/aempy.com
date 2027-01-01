import {apiRateGuard} from '../../../lib/security-rate-limit'
import {verifiedMember} from '../../../lib/member'
import {readDirectory} from '../../../lib/game-directory'
import {ratingInput,readRatings,setRating} from '../../../lib/game-ratings'
export const dynamic='force-dynamic'
const json=(body:unknown,status=200,publicRead=false)=>Response.json(body,{status,headers:{'Cache-Control':publicRead?'public, max-age=0, s-maxage=30':'private, no-store','Vary':'Authorization'}})
export async function GET(req:Request){
 try{
  const personalized=new URL(req.url).searchParams.get('mine')==='1'||req.headers.has('authorization')
  const member=personalized?await verifiedMember(req):null
  if(personalized&&!member)return json({error:'Sign in to view your ratings.'},401)
  const directory=await readDirectory()
  if(!directory.available)return json({error:'Game directory temporarily unavailable.'},503)
  const result=await readRatings(new Set(directory.games.map(g=>String(g.id))),member?.id)
  return json(personalized?result:{ratings:result.ratings},200,!personalized)
 }catch{return json({error:'Game ratings temporarily unavailable.'},503)}
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return json({error:'Invalid request.'},403)
 if(Number(req.headers.get('content-length'))>1024)return json({error:'Request too large.'},413)
 const rate=await apiRateGuard(req,'rating-api');if(rate)return rate
 try{
  const raw=await req.text()
  if(raw.length>1024)return json({error:'Request too large.'},413)
  let input;try{input=ratingInput(JSON.parse(raw))}catch{}
  if(!input)return json({error:'Choose a valid game and rating.'},400)
  const member=await verifiedMember(req)
  if(!member)return json({error:'Sign in to vote.'},401)
  const memberRate=await apiRateGuard(req,'rating-member',member.id);if(memberRate)return memberRate
  const directory=await readDirectory()
  if(!directory.games.some(g=>String(g.id)===input.id))return json({error:directory.available?'Game not found.':'Game directory temporarily unavailable.'},directory.available?404:503)
  return json(await setRating(input.id,member.id,input.vote))
 }catch{return json({error:'Your rating could not be saved. Try again.'},503)}
}
