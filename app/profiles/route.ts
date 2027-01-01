import {apiRateGuard,readBoundedJson} from '../../lib/security-rate-limit'
import {memberContext} from '../../lib/member'
import {parseIdentity,validDisplayName,validAvatar} from '../../lib/profile'
import {avatarBytes} from '../../lib/avatar'
import {getPublicProfile,profileIdFromUser} from '../../lib/public-profile'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error:string,status=400)=>reply({error},status)
const columns='username,display_name'
const profile=async(data:{username:string;display_name:string}|null,userId:string)=>data?(await getPublicProfile(profileIdFromUser(userId)))??parseIdentity({username:data.username,displayName:data.display_name}):null

export async function GET(req:Request){
 const rate=await apiRateGuard(req,'profile-api');if(rate)return rate
 try{
  const member=await memberContext(req)
  if(!member)return fail('Sign in first.',401)
  const {data,error}=await member.client.from('aempy_profiles').select(columns).eq('user_id',member.user.id).maybeSingle()
  if(error)throw error
  return reply({profile:await profile(data,member.user.id)})
 }catch{return fail('Profile service is temporarily unavailable.',503)}
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return fail('Invalid request.',403)
 const rate=await apiRateGuard(req,'profile-api');if(rate)return rate
 try{
  const member=await memberContext(req)
  if(!member)return fail('Sign in first.',401)
  if(Number(req.headers.get('content-length'))>90000)return fail('Image is too large.',413)
  const body=await readBoundedJson(req,90000);if(body instanceof Response)return body
  if(body?.action==='claim'){
   const value=parseIdentity(body)
   if(!value)return fail('Use a valid 3–20 character username and 1–40 character display name.')
   const old=await member.client.from('aempy_profiles').select(columns).eq('user_id',member.user.id).maybeSingle()
   if(old.error)throw old.error
   if(old.data)return reply({profile:await profile(old.data,member.user.id)})
   const {data,error}=await member.client.from('aempy_profiles').insert({user_id:member.user.id,username:value.username,display_name:value.displayName}).select(columns).single()
   if(error?.code==='23505'){
    const existing=await member.client.from('aempy_profiles').select(columns).eq('user_id',member.user.id).maybeSingle()
    if(existing.data)return reply({profile:await profile(existing.data,member.user.id)})
    return fail('That username is already taken. Choose another.',409)
   }
   if(error)throw error
   return reply({profile:await profile(data,member.user.id)})
  }
  if(body?.action==='edit'){
   const value=parseIdentity(body)
   if(!value)return fail('Enter a valid username and display name.')
   const avatar=body.avatar===null?null:validAvatar(body.avatar)
   if(body.avatar!==undefined&&body.avatar!==null&&(!avatar||!avatarBytes(avatar)))return fail('Choose a valid small JPEG profile picture.')
   const {data,error}=await member.client.from('aempy_profiles').update({username:value.username,display_name:value.displayName,...(body.avatar!==undefined?{avatar_jpeg:avatar}:{})}).eq('user_id',member.user.id).select(columns).maybeSingle()
   if(error?.code==='23505')return fail('That username is taken or reserved by another account.',409)
   if(error?.code==='54000')return fail('Too many profile changes. Try again later.',429)
   if(error)throw error
   if(!data)return fail('Choose a username first.',409)
   return reply({profile:await profile(data,member.user.id)})
  }
  if(body?.action==='display'){
   const displayName=validDisplayName(body.displayName)
   if(!displayName)return fail('Enter a display name of 1–40 characters.')
   const {data,error}=await member.client.from('aempy_profiles').update({display_name:displayName}).eq('user_id',member.user.id).select(columns).maybeSingle()
   if(error)throw error
   if(!data)return fail('Choose a username first.',409)
   return reply({profile:await profile(data,member.user.id)})
  }
  return fail('Invalid profile action.')
 }catch{return fail('Profile service is temporarily unavailable.',503)}
}
