import {apiRateGuard} from '../../../lib/security-rate-limit'
import {loginConfigured} from '../../../lib/studio-auth'
import {createTicket,getTicketStatus,validateRequest} from '../../../lib/support'

export const dynamic='force-dynamic'
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'}})
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return json({error:'Invalid request.'},403)
 if(Number(req.headers.get('content-length'))>14000)return json({error:'Request too large.'},413)
 const rate=await apiRateGuard(req,'support-api');if(rate)return rate
 if(!loginConfigured())return json({error:'Support intake is temporarily unavailable.'},503)
 try{
  const text=await req.text()
  if(text.length>14000)return json({error:'Request too large.'},413)
  const input=validateRequest(JSON.parse(text))
  if(!input)return json({error:'Check the required fields, remove any credentials, and use an Aempy content link when reporting content.'},400)
  const result=await createTicket(input,(req.headers.get('x-vercel-forwarded-for')||'').split(',')[0].slice(0,100))
  if('limited' in result)return json({error:'Too many requests. Please use your existing reference or try again later.'},429)
  return json({id:result.id,status:'new'},201)
 }catch{return json({error:'Could not save request. Try again shortly.'},503)}
}
export async function GET(req:Request){
 const rate=await apiRateGuard(req,'support-api');if(rate)return rate
 try{
  const status=await getTicketStatus(new URL(req.url).searchParams.get('id')||'')
  return status?json(status):json({error:'Request not found.'},404)
 }catch{return json({error:'Could not retrieve status.'},503)}
}
