import {postMemberOwner,type PostIdentity} from './post-identity'
import {createHash} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {parseIdentity,validChannelName,validPublicId,type ProfileDetails} from './profile'
export const profileIdFromHash=(hash:string)=>createHash('sha256').update('aempy-public-profile:'+hash).digest('hex')
export const profileIdFromUser=(uid:string)=>profileIdFromHash(createHash('sha256').update('aempy-player:user:'+uid).digest('hex'))
export const profileIdFromPost=(p:PostIdentity & {article?:boolean;ai?:unknown})=>{const owner=postMemberOwner(p);return owner&&p.channel==='Player '+owner.slice(7,14)?profileIdFromHash(owner.slice(7)):undefined}
export function publicProfileClient(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 return url&&key?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(3000),cache:'no-store'})}}):null
}
export const profileColumns='public_id,channel_key,username,display_name,channel_name,created_at,tracking_since,username_changes,display_name_changes,channel_name_changes,avatar_changes,has_avatar' as const
const dates=(v:unknown)=>Array.isArray(v)?v.filter((d):d is string=>typeof d==='string'&&Number.isFinite(Date.parse(d))):[]
export function profileDetails(row:Record<string,unknown>,hasAvatar:boolean):ProfileDetails|null{
 const identity=parseIdentity({username:row.username,displayName:row.display_name})
 if(!identity||!validPublicId(row.public_id)||typeof row.channel_key!=='string'||!/^Player [a-f0-9]{7}$/.test(row.channel_key))return null
 const channelName=validChannelName(row.channel_name)
 if(!channelName)return null
 const history={username:dates(row.username_changes),displayName:dates(row.display_name_changes),channelName:dates(row.channel_name_changes),avatar:dates(row.avatar_changes)}
 return {...identity,publicId:row.public_id as string,channelKey:row.channel_key,channelName,avatarUrl:hasAvatar?'/profile-avatar/'+row.public_id+'?v='+history.avatar.length:undefined,createdAt:String(row.created_at),trackingSince:String(row.tracking_since),history}
}
export async function getPublicProfile(id:string){
 if(!validPublicId(id))return null
 const client=publicProfileClient();if(!client)return null
 // The avatar field is a bounded JPEG; do not return it in JSON or HTML.
 const {data,error}=await client.from('aempy_public_profiles').select(profileColumns).eq('public_id',id).maybeSingle()
 if(error)throw error
 return data?profileDetails(data,!!data.has_avatar):null
}
export async function decorateProfiles<T extends {channel:string;profileId?:string}>(posts:T[]){
 const ids=[...new Set(posts.flatMap(p=>p.profileId?[p.profileId]:[]))]
 if(!ids.length)return posts
 try{
  const client=publicProfileClient();if(!client)return posts
  const profiles=new Map<string,ProfileDetails>()
  for(let i=0;i<ids.length;i+=50){
   const {data,error}=await client.from('aempy_public_profiles').select(profileColumns).in('public_id',ids.slice(i,i+50))
   if(error)throw error
   for(const row of data||[]){const p=profileDetails(row,!!row.has_avatar);if(p)profiles.set(p.publicId!,p)}
  }
  return posts.map(p=>{const profile=p.profileId?profiles.get(p.profileId):null;return profile&&profile.channelKey===p.channel?{...p,channelLabel:profile.displayName,username:profile.username,channelAvatar:profile.avatarUrl}:p})
 }catch{return posts}
}

export async function existingPublicProfileIds(ids:string[]){
 const client=publicProfileClient()
 if(!client||!ids.length)return new Set<string>()
 const found=new Set<string>(),unique=[...new Set(ids.filter(validPublicId))]
 for(let i=0;i<unique.length;i+=50){
  const {data,error}=await client.from('aempy_public_profiles').select('public_id').in('public_id',unique.slice(i,i+50))
  if(error)throw error
  for(const row of data||[])if(validPublicId(row.public_id))found.add(row.public_id)
 }
 return found
}

export async function getProfilesByChannelKeys(keys:string[]){
 const client=publicProfileClient(),unique=[...new Set(keys.filter(k=>/^Player [a-f0-9]{7}$/.test(k)))]
 if(!client||!unique.length)return new Map<string,ProfileDetails>()
 const found=new Map<string,ProfileDetails>(),ambiguous=new Set<string>()
 for(let i=0;i<unique.length;i+=50){
  const {data,error}=await client.from('aempy_public_profiles').select(profileColumns).in('channel_key',unique.slice(i,i+50))
  if(error)throw error
  for(const row of data||[]){
   const p=profileDetails(row,!!row.has_avatar)
   if(!p?.channelKey)continue
   if(found.has(p.channelKey)){ambiguous.add(p.channelKey);continue}
   found.set(p.channelKey,p)
  }
 }
 for(const key of ambiguous)found.delete(key)
 return found
}
export async function profileNames(ids:string[]){
 const client=publicProfileClient(),unique=[...new Set(ids.filter(validPublicId))].slice(0,100)
 const found=new Map<string,string>()
 if(!client||!unique.length)return found
 for(let i=0;i<unique.length;i+=50){
  const {data,error}=await client.from('aempy_public_profiles').select('public_id,username').in('public_id',unique.slice(i,i+50))
  if(error)throw error
  for(const row of data||[])if(validPublicId(row.public_id)&&typeof row.username==='string'&&/^[a-z0-9_]{3,20}$/.test(row.username))found.set(row.public_id,row.username)
 }
 return found
}

// A bounded lookup for private connections lists; return public presentation
// fields only, never emails, account identifiers or profile change history.
export async function getPublicProfileCards(ids:string[]){
 const client=publicProfileClient(),unique=[...new Set(ids.filter(validPublicId))].slice(0,30)
 if(!unique.length)return []
 if(!client)throw Error('Profiles unavailable.')
 const {data,error}=await client.from('aempy_public_profiles').select('public_id,username,display_name,has_avatar,avatar_changes').in('public_id',unique)
 if(error)throw error
 const found=new Map<string,{id:string;name:string;username:string;avatar?:string}>()
 for(const row of data||[]){const p=parseIdentity({username:row.username,displayName:row.display_name});if(p&&validPublicId(row.public_id))found.set(row.public_id,{id:row.public_id,name:p.displayName,username:p.username,avatar:row.has_avatar?'/profile-avatar/'+row.public_id+'?v='+dates(row.avatar_changes).length:undefined})}
 return unique.flatMap(id=>{const p=found.get(id);return p?[p]:[]})
}
