import {get} from '@/lib/private-storage'
import {contentAllowed,type Audience} from './age'
import {normalizeGame,type DiscoverGame} from './discover-catalog'
import {type PublicPost,postPath,thumb} from './gallery-posts'
import {repostKey} from './repost-discovery'

type Activity={reactions?:Record<string,{liked?:unknown;videos?:unknown}>;shares?:unknown}
type Viewers=Record<string,unknown>
const read=async<T>(path:string,fallback:T):Promise<T>=>{
 try{const blob=await get(path,{access:'private',useCache:false});return blob?.stream?await new Response(blob.stream).json():fallback}catch{return fallback}
}
const count=(value:unknown)=>Array.isArray(value)?new Set(value.filter(v=>typeof v==='string')).size:0
export async function readDiscoverEngagement(){
 // Only compute aggregate ranks. No account, browser, reaction or private
 // save identifiers are ever returned to the client or rendered in markup.
 const [activity,views]=await Promise.all([
  read<Activity>('community/reposts.json',{}),
  read<Viewers>('community/viewers.json',{})
 ])
 return {activity,views}
}
export type DiscoverPreview={id:string;title:string;creator:string;href:string;image?:string;kind:'video'|'short'|'article';community:boolean}
export function rankedGamePosts(posts:PublicPost[],activity:Activity={},views:Viewers={}){
 const postByKey=new Map(posts.map(p=>[repostKey(p),p]))
 const shares=new Map<string,Set<string>>()
 if(Array.isArray(activity?.shares))for(const row of activity.shares){
  if(!row||typeof row!=='object'||typeof row.key!=='string'||typeof row.player!=='string'||postByKey.get(row.key)?.id!==row.id)continue
  const set=shares.get(row.key)||new Set<string>();set.add(row.player);shares.set(row.key,set)
 }
 const score=(p:PublicPost)=>{
  const key=repostKey(p),r=activity?.reactions?.[key]
  // Meaningful actions outweigh passive browser views. This is a relevance
  // ranking, not an editorial endorsement or a paid placement.
  return 3*count(r?.liked)+4*count(r?.videos)+5*(shares.get(key)?.size||0)+2*Math.log1p(count(views?.[p.id]))
 }
 return posts.map(p=>({p,score:score(p)})).sort((a,b)=>Number(!b.p.art)-Number(!a.p.art)||b.score-a.score||Number(!!a.p.article)-Number(!!b.p.article)||b.p.created-a.p.created||a.p.id.localeCompare(b.p.id))
}
export function rankGamePosts(posts:PublicPost[],activity:Activity={},views:Viewers={}){return rankedGamePosts(posts,activity,views).map(({p})=>p)}
// Game feeds prioritize actual creator content; within each group genuine
// engagement ranks posts, with recency as the deterministic tie-breaker.
export function rankGameHubPosts(posts:PublicPost[],activity:Activity={},views:Viewers={}){
 return rankedGamePosts(posts,activity,views).sort((a,b)=>Number(!b.p.art)-Number(!a.p.art)||b.score-a.score||b.p.created-a.p.created||a.p.id.localeCompare(b.p.id)).map(r=>r.p)
}
export const recentGamePosts=(posts:PublicPost[])=>[...posts].sort((a,b)=>b.created-a.created||a.id.localeCompare(b.id))
export function discoverContent(games:DiscoverGame[],posts:PublicPost[],audience:Audience,activity:Activity={},views:Viewers={}){
 const eligible=posts.filter(p=>!p.ai&&!p.mediaTitleId&&contentAllowed(p,audience))
 const scored=rankedGamePosts(eligible,activity,views),ranked=scored.map(r=>r.p),scores=new Map(scored.map(r=>[r.p.id,r.score])),order=new Map(ranked.map((p,i)=>[p.id,i]))
 const byAlias=new Map<string,PublicPost[]>()
 for(const p of ranked){const alias=normalizeGame(p.game),list=byAlias.get(alias)||[];list.push(p);byAlias.set(alias,list)}
 return games.map(g=>{
  const matches=[...new Map([...new Set(g.aliases)].flatMap(a=>byAlias.get(a)||[]).map(p=>[p.id,p])).values()]
  const sorted=matches.sort((a,b)=>(order.get(a.id)||0)-(order.get(b.id)||0))
  const preview=(p:PublicPost):DiscoverPreview=>({
   id:p.id,title:p.title,creator:p.channelLabel||p.channel,href:postPath(p),...(p.article?{}:{image:thumb(p)}),kind:p.article?'article':p.short?'short':'video',community:!p.art
  })
  const previews=sorted.slice(0,3).map(preview)
  // Select across *all* actual community video posts, not the first three
  // mixed posts; articles and editorial trailers cannot displace a creator video.
  const video=sorted.find(p=>!p.art&&!p.article)
  const topVideo=video?{...preview(video),popular:(scores.get(video.id)||0)>0}:null
  return {id:String(g.id),userPostCount:matches.filter(p=>!p.art).length,previews,topVideo}
 })
}
