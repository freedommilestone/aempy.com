import catalog from '../app/games/catalog.json'
import original from '../app/games/data.json'
import {type DiscoverGame,consoleFamily,isMobileGame,isGameBoyGame,isTCG,isTabletopGame,normalizeGame} from './discover-catalog'
import type {PublicPost} from './gallery-posts'

export const steamSnapshot={asOf:catalog.asOf,games:catalog.games.map(g=>({...g,history:original.find(x=>x.id===g.id)?.history??g.history}))}
const hour=3600000
export type SteamSample={players:number;at:number;dayChange:number|null}
export function measureSteam(history:number[][]):SteamSample|null{
 const valid=history.filter(x=>Array.isArray(x)&&Number.isFinite(x[0])&&Number.isFinite(x[1])&&x[0]>0&&x[1]>=0).sort((a,b)=>a[0]-b[0])
 const last=valid.at(-1)
 if(!last)return null
 const [at,players]=last,target=at-24*hour
 const previous=valid.reduce((a,b)=>Math.abs(a[0]-target)<=Math.abs(b[0]-target)?a:b)
 const dayChange=previous[1]>0&&Math.abs(previous[0]-target)<=.75*hour?Math.round((players/previous[1]-1)*1000)/10:null
 return {players,at,dayChange}
}
const steamRows=new Map(steamSnapshot.games.map(g=>[String(g.id),g]))
export function deviceLabels(g:DiscoverGame){
 const labels:string[]=[]
 const add=(v:string)=>{if(!labels.includes(v))labels.push(v)}
 for(const p of g.platforms||[]){
  const family=consoleFamily(p)
  if(family)add({playstation:'PlayStation',xbox:'Xbox',switch:'Switch',switch2:'Switch 2'}[family])
  else if(/^(?:Windows|macOS|Linux|PC)/i.test(p))add('PC')
  else if(p==='iOS'||p==='Android'||p==='Mobile')add(p)
  else if(p==='Web browser')add('Browser')
  else if(p!=='Other')add(p)
 }
 if(g.steam&&!labels.includes('PC'))add('PC')
 if(isMobileGame(g)&&!labels.some(x=>['Mobile','iOS','Android'].includes(x)))add('Mobile')
 return labels
}
export function discoverMetrics(games:DiscoverGame[],posts:PublicPost[],available:boolean){
 // Public and moderated catalog only. Do not expose report details, creators' account IDs or revenue.
 const byAlias=new Map<string,number>()
 for(const p of posts){if(p.ai||p.mediaTitleId)continue;const key=normalizeGame(p.game);byAlias.set(key,(byAlias.get(key)||0)+1)}
 return games.map(g=>{
  const s=steamRows.get(String(g.id)),count=[...new Set(g.aliases)].reduce((n,a)=>n+(byAlias.get(a)||0),0)
  const sample=s?measureSteam(s.history):null
  const positive=s?.positive,negative=s?.negative
  const reviews=typeof positive==='number'&&typeof negative==='number'&&Number.isFinite(positive)&&Number.isFinite(negative)&&positive>=0&&negative>=0?positive+negative:0
  const rating=typeof positive==='number'&&reviews>=100?Math.round(positive/reviews*1000)/10:null
  return {id:g.id,name:g.name,genre:g.genre,genres:g.genres,aliases:g.aliases,art:g.art,portrait:g.portrait,dev:g.dev||null,platforms:g.platforms||[],devices:deviceLabels(g),steam:g.steam,pc:g.steam||!!g.platforms?.some(p=>/^(?:Windows|macOS|Linux|PC)/i.test(p)),mobile:isMobileGame(g),gameBoy:isGameBoyGame(g),tcg:isTCG(g),tabletop:isTabletopGame(g),blockchain:g.blockchain===true,top:g.top,community:!!g.community,free:g.free,postCount:available?count:count||null,partialPosts:!available,steamSample:sample,steamRating:rating,steamReviewCount:reviews||null,tags:s?.tags||[]}
 })
}
export type DirectoryEntry=ReturnType<typeof discoverMetrics>[number]
