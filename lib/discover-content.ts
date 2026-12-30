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
export function rankGamePosts(posts:PublicPost[],activity:Activity={},views:Viewers={}){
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
 return posts.map(p=>({p,score:score(p)})).sort((a,b)=>Number(!b.p.art)-Number(!a.p.art)||b.score-a.score||Number(!!a.p.article)-Number(!!b.p.article)||b.p.created-a.p.created||a.p.id.localeCompare(b.p.id)).map(({p})=>p)
}
export function discoverContent(games:DiscoverGame[],posts:PublicPost[],audience:Audience,activity:Activity={},views:Viewers={}){
 const eligible=posts.filter(p=>!p.ai&&!p.mediaTitleId&&contentAllowed(p,audience))
 const ranked=rankGamePosts(eligible,activity,views),order=new Map(ranked.map((p,i)=>[p.id,i]))
 const byAlias=new Map<string,PublicPost[]>()
 for(const p of ranked){const alias=normalizeGame(p.game),list=byAlias.get(alias)||[];list.push(p);byAlias.set(alias,list)}
 return games.map(g=>{
  const matches=[...new Map([...new Set(g.aliases)].flatMap(a=>byAlias.get(a)||[]).map(p=>[p.id,p])).values()]
  const previews:DiscoverPreview[]=matches.sort((a,b)=>(order.get(a.id)||0)-(order.get(b.id)||0)).slice(0,3).map(p=>({
   id:p.id,title:p.title,creator:p.channelLabel||p.channel,href:postPath(p),...(p.article?{}:{image:thumb(p)}),kind:p.article?'article':p.short?'short':'video',community:!p.art
  }))
  return {id:String(g.id),userPostCount:matches.filter(p=>!p.art).length,previews}
 })
}
