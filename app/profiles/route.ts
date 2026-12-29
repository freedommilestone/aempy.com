import {memberContext} from '../../lib/member'
import {parseIdentity,validDisplayName} from '../../lib/profile'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error:string,status=400)=>reply({error},status)
const columns='username,display_name'
const profile=(data:{username:string;display_name:string}|null)=>data?parseIdentity({username:data.username,displayName:data.display_name}):null

export async function GET(req:Request){
 try{
  const member=await memberContext(req)
  if(!member)return fail('Sign in first.',401)
  const {data,error}=await member.client.from('aempy_profiles').select(columns).eq('user_id',member.user.id).maybeSingle()
  if(error)throw error
  return reply({profile:profile(data)})
 }catch{return fail('Profile service is temporarily unavailable.',503)}
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return fail('Invalid request.',403)
 try{
  const member=await memberContext(req)
  if(!member)return fail('Sign in first.',401)
  const body=await req.json().catch(()=>null)
  if(body?.action==='claim'){
   const value=parseIdentity(body)
   if(!value)return fail('Use a valid 3–20 character username and 1–40 character display name.')
   const old=await member.client.from('aempy_profiles').select(columns).eq('user_id',member.user.id).maybeSingle()
   if(old.error)throw old.error
   if(old.data)return reply({profile:profile(old.data)})
   const {data,error}=await member.client.from('aempy_profiles').insert({user_id:member.user.id,username:value.username,display_name:value.displayName}).select(columns).single()
   if(error?.code==='23505'){
    const existing=await member.client.from('aempy_profiles').select(columns).eq('user_id',member.user.id).maybeSingle()
    if(existing.data)return reply({profile:profile(existing.data)})
    return fail('That username is already taken. Choose another.',409)
   }
   if(error)throw error
   return reply({profile:profile(data)})
  }
  if(body?.action==='display'){
   const displayName=validDisplayName(body.displayName)
   if(!displayName)return fail('Enter a display name of 1–40 characters.')
   const {data,error}=await member.client.from('aempy_profiles').update({display_name:displayName}).eq('user_id',member.user.id).select(columns).maybeSingle()
   if(error)throw error
   if(!data)return fail('Choose a username first.',409)
   return reply({profile:profile(data)})
  }
  return fail('Invalid profile action.')
 }catch{return fail('Profile service is temporarily unavailable.',503)}
}
