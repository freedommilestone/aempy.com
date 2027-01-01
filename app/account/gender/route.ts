import {memberContext} from '../../../lib/member'
import {validGender} from '../../../lib/gender'
export const dynamic='force-dynamic'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization','X-Robots-Tag':'noindex,nofollow'}})
export async function GET(req:Request){
 try{
  const member=await memberContext(req)
  if(!member)return reply({error:'Sign in first.'},401)
  const {data,error}=await member.client.from('aempy_account_gender').select('gender').eq('user_id',member.user.id).maybeSingle()
  if(error)throw error
  return reply({gender:validGender(data?.gender)?data.gender:null})
 }catch{return reply({error:'Private details unavailable. Try again.'},503)}
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'Invalid request.'},403)
 try{
  const member=await memberContext(req)
  if(!member)return reply({error:'Sign in first.'},401)
  if(Number(req.headers.get('content-length'))>512)return reply({error:'Request too large.'},413)
  const raw=await req.text();if(raw.length>512)return reply({error:'Request too large.'},413)
  let input:Record<string,unknown>
  try{input=JSON.parse(raw)}catch{return reply({error:'Invalid request.'},400)}
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['accountId','gender'].includes(k))||(input.gender!==null&&!validGender(input.gender)))return reply({error:'Choose a valid gender or Prefer not to say.'},400)
  // Reject a stale settings form after an account switch. The submitted ID
  // is never used as a permission grant or database row selector.
  if(input.accountId!==member.user.id)return reply({error:'Account changed. Reopen your settings.'},409)
  const db=member.client.from('aempy_account_gender')
  const result=input.gender===null?await db.delete().eq('user_id',member.user.id):await db.upsert({user_id:member.user.id,gender:input.gender},{onConflict:'user_id'})
  if(result.error)throw result.error
  return reply({gender:input.gender})
 }catch{return reply({error:'Could not save private details. Try again.'},503)}
}
