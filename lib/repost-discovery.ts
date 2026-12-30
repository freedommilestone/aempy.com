import {get} from '@/lib/private-storage'
import {type Audience,contentAllowed} from './age'
import {type PublicPost} from './gallery-posts'
import {discoverGames,normalizeGame,type DiscoverGame} from './discover-catalog'
import {mediaById} from './media-directory'
import {aiKinds,type AIKind} from './entertainment'

export type RepostReference={player:string;id:string;key:string;time:number;profileId?:string}
export type RepostPost={post:PublicPost;shares:RepostReference[]}
export type Topic={kind:'game'|'title'|'ai';id:string;name:string;href:string;sourceHref:string}
export type RepostCollection={topic:Topic;items:RepostPost[]}
export const validPlayer=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{20}$/.test(v)
export const validRepostProfile=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
export const repostKey=(p:PublicPost)=>p.art?p.id:p.id+'-'+p.created
export async function readPublicReposts(){
 try{
  const blob=await get('community/reposts.json',{access:'private',useCache:false})
  const state=blob?.stream?await new Response(blob.stream).json():{shares:[]}
  if(!Array.isArray(state.shares))throw Error('Invalid repost store')
  const shares:RepostReference[]=state.shares.flatMap((r:unknown)=>{
   if(!r||typeof r!=='object')return []
   const x=r as Record<string,unknown>
   if(!validPlayer(x.player)||typeof x.id!=='string'||!/^[-\w]{11}$/.test(x.id)||typeof x.key!=='string'||!Number.isFinite(x.time)||Number(x.time)<=0)return []
   return [{player:x.player,id:x.id,key:x.key,time:Number(x.time),...(validRepostProfile(x.profileId)?{profileId:x.profileId}:{})}]
  })
  return {shares,available:true}
 }catch{return {shares:[] as RepostReference[],available:false}}
}
export function repostedPosts(posts:PublicPost[],shares:RepostReference[],audience:Audience='guest'){
 const eligible=new Map(posts.filter(p=>contentAllowed(p,audience)).map(p=>[repostKey(p),p]))
 const groups=new Map<string,RepostPost>(),seen=new Set<string>()
 for(const s of [...shares].sort((a,b)=>b.time-a.time)){
  const post=eligible.get(s.key)
  if(!post||post.id!==s.id||!validPlayer(s.player)||seen.has(s.player+':'+s.key))continue
  seen.add(s.player+':'+s.key)
  const item=groups.get(s.key)||{post,shares:[]};item.shares.push(s);groups.set(s.key,item)
 }
 return [...groups.values()].sort((a,b)=>b.shares.length-a.shares.length||b.shares[0].time-a.shares[0].time||a.post.id.localeCompare(b.post.id))
}
export function topicById(kind:string,id:string,games:DiscoverGame[]=discoverGames):Topic|undefined{
 if(kind==='game'){const game=games.find(g=>String(g.id)===id);if(game)return {kind,id,name:game.name,href:'/collections/game/'+id,sourceHref:'/game/'+id}}
 if(kind==='title'){const t=mediaById(id);if(t)return {kind,id,name:t.name,href:'/collections/title/'+id,sourceHref:'/entertainment/title/'+id}}
 if(kind==='ai'&&Object.hasOwn(aiKinds,id)){return {kind,id,name:'AI '+aiKinds[id as AIKind],href:'/collections/ai/'+id,sourceHref:'/entertainment/ai?kind='+id}}
}
export function topicForPost(p:PublicPost,games:DiscoverGame[]=discoverGames):Topic|undefined{
 if(p.ai)return topicById('ai',p.ai.type,games)
 if(p.mediaTitleId)return topicById('title',p.mediaTitleId,games)
 const g=games.find(g=>g.aliases.includes(normalizeGame(p.game)))
 return g?topicById('game',String(g.id),games):undefined
}
export function topicCollections(items:RepostPost[],games:DiscoverGame[]=discoverGames){
 const result=new Map<string,RepostCollection>()
 for(const item of items){
  const topic=topicForPost(item.post,games);if(!topic)continue
  const c=result.get(topic.href)||{topic,items:[]};c.items.push(item);result.set(topic.href,c)
 }
 return [...result.values()].sort((a,b)=>b.items.length-a.items.length||a.topic.name.localeCompare(b.topic.name))
}
export function meaningfulCollection(items:RepostPost[],topic=false){
 // Avoid mass-produced thin pages. These are discovery shelves, not SEO votes.
 return items.length>=3&&new Set(items.map(x=>x.post.channel)).size>=2&&(!topic||new Set(items.flatMap(x=>x.shares.map(s=>s.player))).size>=2)
}
export function playerCollection(items:RepostPost[],id:string){
 return items.filter(x=>x.shares.some(s=>s.player===id)).map(x=>({...x,shares:x.shares.filter(s=>s.player===id)})).sort((a,b)=>b.shares[0].time-a.shares[0].time)
}
export function profileCollection(items:RepostPost[],id:string){
 return items.filter(x=>x.shares.some(s=>s.profileId===id)).map(x=>({...x,shares:x.shares.filter(s=>s.profileId===id)})).sort((a,b)=>b.shares[0].time-a.shares[0].time)
}
export const playerCollectionPath=(id:string)=>'/collections/player/'+id
export const profileCollectionPath=(id:string)=>'/collections/profile/'+id

export function personalCollections(items:RepostPost[],by:'player'|'profile'){
 const result=new Map<string,RepostPost[]>()
 for(const item of items){
  const groups=new Map<string,RepostReference[]>()
  for(const s of item.shares){
   const id=by==='player'?s.player:s.profileId
   if(!id)continue
   const rows=groups.get(id)||[];rows.push(s);groups.set(id,rows)
  }
  for(const [id,shares] of groups){const rows=result.get(id)||[];rows.push({...item,shares});result.set(id,rows)}
 }
 return result
}
