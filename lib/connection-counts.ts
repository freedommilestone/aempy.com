import 'server-only'
import {createHash} from 'node:crypto'
import {get} from '@/lib/private-storage'
import {getPublicProfile,getProfilesByChannelKeys,profileIdFromUser} from './public-profile'
import {memberLegacyKey,readLegacyChannels} from './legacy-follows'
import {readProfileFollows,countProfileFollowers} from './profile-social'
import type {Audience} from './age'

// Counts only: do not load the feed, decorate every following profile, check
// discoverability, or serialize the full private following lists just for a badge.
export async function connectionCounts(uid:string,audience:Audience){
 const id=profileIdFromUser(uid),me=createHash('sha256').update('aempy-player:user:'+uid).digest('hex').slice(0,20)
 const [{rows:legacy},timeline,graph,profile]=await Promise.all([
  readLegacyChannels(),get('community/reposts.json',{access:'private',useCache:false}),
  audience==='adult'?readProfileFollows():Promise.resolve(null),
  audience==='adult'?getPublicProfile(id):Promise.resolve(null)
 ])
 const state=timeline?.stream?await new Response(timeline.stream).json():{following:{}}
 if(!state||typeof state.following!=='object'||state.following===null||Array.isArray(state.following))throw Error('Following unavailable')
 const privateFollowing=state.following[me]??[]
 if(!Array.isArray(privateFollowing)||privateFollowing.some(k=>typeof k!=='string'))throw Error('Following unavailable')
 const legacyFollowing=legacy.filter(([channel,row])=>row.members.includes(memberLegacyKey(uid,channel)))
 if(audience!=='adult')return {following:new Set(legacyFollowing.map(([key])=>key)).size+new Set(privateFollowing).size,followers:null,followersLowerBound:false}
 if(!profile||!graph)throw Error('Profile unavailable')
 const ownLegacy=legacy.find(([channel])=>channel===profile.channelKey)
 const profiles=await getProfilesByChannelKeys([...legacyFollowing.map(([channel])=>channel),...(ownLegacy?[ownLegacy[0]]:[])])
 const followed=new Set(graph.rows.filter(row=>row.from===id&&row.to!==id).map(row=>row.to))
 const sources=new Set<string>()
 for(const [channel,row] of legacyFollowing){
  const match=profiles.get(channel)
  if(match?.publicId&&(!row.manager||profileIdFromUser(row.manager)===match.publicId)){
   if(match.publicId!==id)followed.add(match.publicId)
  }else sources.add(channel)
 }
 const ownChannel=ownLegacy&&profiles.get(ownLegacy[0])?.publicId===id&&(!ownLegacy[1].manager||profileIdFromUser(ownLegacy[1].manager)===id)?ownLegacy[1]:undefined
 const followerCounts=countProfileFollowers(graph.rows.filter(row=>row.to===id),new Set(ownChannel?.members||[]))
 return {following:followed.size+sources.size+new Set(privateFollowing).size,...followerCounts}
}
