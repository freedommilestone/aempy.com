import 'server-only'
import {createHash,randomBytes} from 'node:crypto'
import {storageClient} from './supabase-private-storage'
import {memberContext} from './member'
import {audienceFromBirthdate} from './age'

const table='aempy_agent_post_keys'
export const agentKeyPattern=/^aempy_post_[A-Za-z0-9_-]{43}$/
export const digest=(key:string)=>createHash('sha256').update(key).digest('hex')
export const memberAuthor=(id:string)=>{const hash=createHash('sha256').update('aempy-player:user:'+id).digest('hex');return {owner:'member:'+hash,channel:'Player '+hash.slice(0,7)}}
export const agentReply=(body:unknown,status=200,extra:Record<string,string>={})=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow',...extra}})
export type AgentGrant={author:ReturnType<typeof memberAuthor>;keyHash:string}
export async function authorizeAgent(req:Request):Promise<AgentGrant|Response>{
 const key=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1]||''
 if(!agentKeyPattern.test(key))return agentReply({error:'invalid_key',message:'Use an active Aempy posting key from Account settings → Agent access.'},401)
 try{
  const db=storageClient(),keyHash=digest(key)
  const {data:grant,error}=await db.from(table).select('user_id,expires_at').eq('key_hash',keyHash).maybeSingle()
  if(error)throw error
  if(!grant||Date.parse(grant.expires_at)<=Date.now())return agentReply({error:'invalid_key',message:'This posting key expired, was revoked or is invalid.'},401)
  const [user,age,profile]=await Promise.all([db.auth.admin.getUserById(grant.user_id),db.from('aempy_birthdays').select('birth_date').eq('user_id',grant.user_id).maybeSingle(),db.from('aempy_profiles').select('username').eq('user_id',grant.user_id).maybeSingle()])
  if(user.error||age.error||profile.error)throw Error('Account verification unavailable')
  const account=user.data.user
  if(!account||account.is_anonymous||!account.email_confirmed_at||Date.parse(account.banned_until||'')>Date.now()||audienceFromBirthdate(age.data?.birth_date)!=='adult'||!profile.data?.username)return agentReply({error:'ineligible',message:'Publishing requires an eligible verified adult profile.'},403)
  const rate=await db.rpc('aempy_reserve_agent_request',{p_key_hash:keyHash})
  if(rate.error)throw rate.error
  if(rate.data!==true)return agentReply({error:'rate_limit_or_revoked',message:'Posting key limit reached or access was revoked. Check Agent access before retrying.'},429,{'Retry-After':'3600'})
  return {author:memberAuthor(grant.user_id),keyHash}
 }catch{return agentReply({error:'temporarily_unavailable',message:'Agent authorization is temporarily unavailable.'},503)}
}
// Recheck the grant immediately before a new post is written. A revoked key
// cannot authorize a queued operation; a request already saving may finish.
export async function agentStillAuthorized(keyHash:string){
 const {data,error}=await storageClient().from(table).select('expires_at').eq('key_hash',keyHash).maybeSingle()
 if(error)throw error
 return !!data&&Date.parse(data.expires_at)>Date.now()
}
export async function manageAgentKey(req:Request){
 if(req.method!=='GET'&&req.headers.get('origin')!==new URL(req.url).origin)return agentReply({error:'Invalid request.'},403)
 try{
  const member=await memberContext(req)
  if(!member)return agentReply({error:'Sign in first.'},401)
  const user=member.user,db=storageClient()
  if(req.method==='DELETE'){
   const {error}=await db.from(table).delete().eq('user_id',user.id);if(error)throw error
   return agentReply({active:false})
  }
  if(req.method==='POST'){
   if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return agentReply({error:'Expected JSON.'},415)
   const raw=await req.text();if(raw.length>512)return agentReply({error:'Request too large.'},413)
   let input;try{input=JSON.parse(raw)}catch{return agentReply({error:'Invalid JSON.'},400)}
   if(input?.confirm!==true)return agentReply({error:'Confirm that the agent may publish public posts on your behalf.'},400)
   const [age,profile]=await Promise.all([member.client.from('aempy_birthdays').select('birth_date').eq('user_id',user.id).maybeSingle(),member.client.from('aempy_profiles').select('username').eq('user_id',user.id).maybeSingle()])
   if(age.error||profile.error)throw Error('Verification unavailable')
   if(!user.email_confirmed_at||Date.parse(user.banned_until||'')>Date.now()||audienceFromBirthdate(age.data?.birth_date)!=='adult'||!profile.data?.username)return agentReply({error:'Complete your adult account profile before connecting an agent.'},403)
   const key='aempy_post_'+randomBytes(32).toString('base64url'),now=new Date(),expiresAt=new Date(now.getTime()+30*86400000).toISOString()
   const {error}=await db.from(table).upsert({user_id:user.id,key_hash:digest(key),created_at:now.toISOString(),expires_at:expiresAt},{onConflict:'user_id'})
   if(error)throw error
   return agentReply({active:true,key,expiresAt,scope:'posts:create',endpoint:'https://www.aempy.com/api/v1/posts'},201)
  }
  const {data,error}=await db.from(table).select('created_at,expires_at').eq('user_id',user.id).maybeSingle()
  if(error)throw error
  return agentReply({active:!!data&&Date.parse(data.expires_at)>Date.now(),createdAt:data?.created_at??null,expiresAt:data?.expires_at??null,scope:'posts:create'})
 }catch{return agentReply({error:'Agent access is temporarily unavailable.'},503)}
}
