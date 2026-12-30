import {verifiedMember} from '../../../lib/member'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization','X-Robots-Tag':'noindex, nofollow'}})
export async function GET(req:Request){
 try{
  if(!await verifiedMember(req))return reply({error:'Sign in to see your balance.'},401)
  // No real prepaid credits have been issued: checkout and the production
  // ledger are not enabled. Never count simulated or direct-comment payments.
  // Replace this response with the verified server ledger when it launches.
  return reply({availableCredits:0,mode:'demo_only',checkoutAvailable:false})
 }catch{return reply({error:'Credit balance unavailable.'},503)}
}
