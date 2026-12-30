import 'server-only'
import {get,put} from '@/lib/private-storage'
import {profileIdFromUser} from './public-profile'
import {createHash} from 'node:crypto'
import {type ChannelProfile,publicProfile} from './channel-profile'
import type {ActorNotices} from './notification-events'
export type LegacyChannel={members:string[];visible:boolean;manager?:string;profile?:ChannelProfile;noticeFollows?:ActorNotices}
const path='community/subscriptions.json'
export const memberLegacyKey=(uid:string,channel:string)=>createHash('sha256').update('member:'+uid+':'+channel).digest('hex')
export async function readLegacyChannels(){
 try{
  const b=await get(path,{access:'private',useCache:false}),rows:[string,LegacyChannel][]=b?.stream?await new Response(b.stream).json():[]
  if(!Array.isArray(rows))throw Error('Invalid legacy follows')
  return {rows,etag:b?.blob.etag}
 }catch(e){if(process.env.VERCEL_ENV==='production')throw e;return {rows:[] as [string,LegacyChannel][],etag:undefined}}
}
export async function legacyBio(channel:string,profileId:string){
 const {rows}=await readLegacyChannels(),row=rows.find(([key])=>key===channel)?.[1]
 if(row?.manager&&profileIdFromUser(row.manager)!==profileId)return
 return publicProfile(row?.profile)
}
export async function removeLegacyFollow(uid:string,channel:string){
 const key=memberLegacyKey(uid,channel)
 for(let i=0;i<5;i++){
  const {rows,etag}=await readLegacyChannels(),row=rows.find(([name])=>name===channel)?.[1]
  if(!row?.members.includes(key))return
  row.members=row.members.filter(v=>v!==key)
  try{await put(path,JSON.stringify(rows),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return}catch(e){if(i===4)throw e}
 }
}
