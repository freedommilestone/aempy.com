import {apiRateGuard} from '../../lib/security-rate-limit'
import {adultMember} from '../../lib/age-session'
import {verifiedMember} from '../../lib/member'
import {loginConfigured} from '../../lib/studio-auth'
import {submitGame,validateGameSubmission,myGameSubmissions} from '../../lib/game-directory'
export const dynamic='force-dynamic'
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'}})
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return json({error:'Invalid request.'},403)
 if(Number(req.headers.get('content-length'))>6000)return json({error:'Request too large.'},413)
 const rate=await apiRateGuard(req,'game-submission-api');if(rate)return rate
 if(!loginConfigured())return json({error:'Game submissions are temporarily unavailable.'},503)
 try{
  if(!await adultMember(req))return Response.json({error:'Game submissions require an eligible adult account.'},{status:403})
  const user=await verifiedMember(req)
  if(!user)return json({error:'Sign in to submit a game.'},401)
  const memberRate=await apiRateGuard(req,'game-submission-member',user.id);if(memberRate)return memberRate
  const text=await req.text()
  if(text.length>6000)return json({error:'Request too large.'},413)
  const input=validateGameSubmission(JSON.parse(text))
  if(!input)return json({error:'Enter a game name, studio, 80–600 character original description, official HTTPS link, genre and platforms.'},400)
  const result=await submitGame(input,user.id)
  return 'error' in result?json({error:result.error},result.status):json({id:result.id,status:'pending'},201)
 }catch{return json({error:'Could not submit the game. Please try again.'},503)}
}

export async function GET(req:Request){
 const rate=await apiRateGuard(req,'game-submission-api');if(rate)return rate
 try{
  const user=await verifiedMember(req)
  if(!user)return json({error:'Sign in to see your submissions.'},401)
  return json({submissions:await myGameSubmissions(user.id)})
 }catch{return json({error:'Could not load submissions.'},503)}
}
