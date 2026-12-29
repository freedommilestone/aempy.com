import {createHmac,createHash,timingSafeEqual} from 'node:crypto'
import {audienceFromBirthdate,type Audience} from './age'
import {memberContext} from './member'
const cookie='aempy_age_session'
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
const secret=()=>process.env.STUDIO_SESSION_SECRET
function mac(s:string){return createHmac('sha256',secret()!).update('aempy-age-v1:'+s).digest('base64url')}
export function ageCookie(audience:Audience,token:string,now=Date.now()){
 if(audience==='guest'||!secret())return ''
 // Bound access to the authenticated token lifetime and max 30 minutes.
 let exp=0
 try{exp=Number(JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).exp)*1000}catch{}
 if(!Number.isFinite(exp)||exp<=now)return ''
 const till=Math.min(exp,now+1800000),payload=Buffer.from(JSON.stringify([audience,till,digest(token)])).toString('base64url')
 return payload+'.'+mac(payload)
}
export const ageCookieName=cookie
export function readAudience(req:Request,now=Date.now()):Audience{
 try{
  if(!secret())return 'guest'
  const raw=req.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)||''
  const [payload,signature,extra]=raw.split('.');if(!payload||!signature||extra)return 'guest'
  const expected=mac(payload)
  if(signature.length!==expected.length||!timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))return 'guest'
  const [audience,until,tokenHash]=JSON.parse(Buffer.from(payload,'base64url').toString())
  if(!['teen','adult'].includes(audience)||!Number.isFinite(until)||until<=now||until>now+1800000)return 'guest'
  const bearer=req.headers.get('authorization')
  if(bearer&&(!bearer.startsWith('Bearer ')||digest(bearer.slice(7))!==tokenHash))return 'guest'
  return audience
 }catch{return 'guest'}
}
export async function memberAudience(req:Request):Promise<Audience>{
 const member=await memberContext(req)
 if(!member)return 'guest'
 const {data,error}=await member.client.from('aempy_birthdays').select('birth_date').eq('user_id',member.user.id).maybeSingle()
 if(error)return 'guest'
 return audienceFromBirthdate(data?.birth_date)
}
// Verify the authenticated member for sensitive mutations; signed cookie alone
// never grants publishing, purchases, or payout access.
export async function adultMember(req:Request){try{return await memberAudience(req)==='adult'}catch{return false}}
