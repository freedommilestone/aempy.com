import catalog from '../app/games/catalog.json'
import original from '../app/games/data.json'
import {type DiscoverGame,consoleFamily,isMobileGame,isGameBoyGame,isTCG,isBoardGame,isTabletopGame,normalizeGame} from './discover-catalog'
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
type SteamRow=typeof steamSnapshot.games[number]
type DecisionFact={kind:string;value:string;label:string;title?:string;tone?:'positive'|'neutral'}
const compact=(n:number)=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(n)
const shortDate=(v:string|number)=>{const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):''}
const clean=(value:unknown,max:number)=>{if(typeof value!=='string')return '';const v=value.replace(/\s+/g,' ').trim();if(!v||/^(unknown|n\/a|not recorded|none)$/i.test(v))return '';return v.length<=max?v:v.slice(0,max-1).replace(/\s+\S*$/,'')+'…'}
const releaseLabel=(v:unknown)=>{if(typeof v!=='string')return '';const x=v.trim();if(/^(?:Q[1-4] )?\d{4}$/.test(x))return x;if(/^\d{4}-\d{2}-\d{2}$/.test(x)||/^[A-Za-z]{3} \d{1,2}, \d{4}$/.test(x))return shortDate(x);return ''}
const usd=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
function decisionInfo(g:DiscoverGame,s:SteamRow|undefined,sample:SteamSample|null,rating:number|null,reviews:number,postCount:number|null,partialPosts:boolean){
 const facts:DecisionFact[]=[]
 const summary=clean(g.description,230)
 const developer=clean(g.dev,80)
 const modes=new Set<string>()
 for(const mode of g.modes||[]){
  if(/single-player/i.test(mode))modes.add('Single-player')
  if(/co-op/i.test(mode))modes.add('Co-op')
  if(/pvp/i.test(mode))modes.add('PvP')
  if(/multi-player|multiplayer/i.test(mode))modes.add('Multiplayer')
 }
 if(modes.has('Co-op')||modes.has('PvP'))modes.delete('Multiplayer')
 const date=shortDate(steamSnapshot.asOf),sourceDate=(g.mobileListing?g.mobileSourceDate:g.sourceDate)?shortDate((g.mobileListing?g.mobileSourceDate:g.sourceDate)!):''
 const note=clean(g.priceNote||(g.mobileListing?g.mobilePriceNote:''),125)
 // A zero price is a known free-to-play listing only when the source says so.
 let price:DecisionFact|null=null
 if(note)price={kind:'price',value:note,label:g.mobileListing?'US mobile listing':'Access & price',title:sourceDate?'Source checked '+sourceDate:undefined}
 else if(s&&!s.upcoming&&s.free===true)price={kind:'price',value:'Free to play',label:'Steam · '+date}
 else if(s&&!s.upcoming&&typeof s.price==='number'&&Number.isFinite(s.price)&&s.price>0)price={kind:'price',value:usd(s.price)+(typeof s.discount==='number'&&s.discount>0&&s.discount<=100?' · −'+s.discount+'%':''),label:'US Steam · '+date,title:'Dated Steam store price; confirm on the official store.'}
 else if(g.free===true)price={kind:'price',value:g.mobileListing?'Free download':'Free to start',label:'Access',title:sourceDate?'Source checked '+sourceDate:undefined}
 else if(g.free===false)price={kind:'price',value:'Paid game',label:'Access',title:sourceDate?'Source checked '+sourceDate:undefined}
 if(price)facts.push(price)
 // Only show a status when the listing actually records it. No inference
 // from a popularity snapshot; forthcoming titles retain their source date.
 const releaseStatus=clean(g.releaseStatus,40)|| (s?.upcoming?'Upcoming':'')
 const releaseDate=releaseLabel(g.releaseDate||s?.release)
 if(releaseStatus&&releaseStatus!=='Released')facts.push({kind:'release',value:releaseStatus,label:releaseDate?'Listed release · '+releaseDate:'Release status'})
 else if(releaseDate)facts.push({kind:'release',value:releaseDate,label:'Release date'})
 else if(releaseStatus)facts.push({kind:'release',value:releaseStatus,label:'Release status'})
 if(reviews>0&&rating!==null)facts.push({kind:'review',value:rating+'% positive',label:compact(reviews)+' Steam reviews',title:reviews.toLocaleString('en-US')+' reviews · snapshot '+date,tone:rating>=80?'positive':'neutral'})
 else if(reviews>0)facts.push({kind:'review',value:compact(reviews),label:'Steam reviews',title:reviews.toLocaleString('en-US')+' reviews · snapshot '+date})
 if(s&&typeof s.recent==='number'&&Number.isSafeInteger(s.recent)&&s.recent>0&&typeof s.recentRating==='number'&&Number.isFinite(s.recentRating)&&s.recentRating>=0&&s.recentRating<=100)facts.push({kind:'recent',value:s.recentRating+'% positive',label:'30-day Steam · '+compact(s.recent)+' reviews',title:'Snapshot '+date,tone:s.recentRating>=80?'positive':'neutral'})
 if(sample&&sample.players>0)facts.push({kind:'steam',value:compact(sample.players),label:'Steam players · '+shortDate(sample.at),title:sample.players.toLocaleString('en-US')+' Steam players, sampled '+new Date(sample.at).toISOString()})
 if(sample&&sample.players>0&&sample.dayChange!==null&&sample.dayChange!==0)facts.push({kind:'change',value:(sample.dayChange>0?'+':'')+sample.dayChange.toFixed(1)+'%',label:'Sampled 24h change',title:'Steam sample · '+shortDate(sample.at),tone:sample.dayChange>0?'positive':'neutral'})
 if(postCount!==null&&postCount>0)facts.push({kind:'posts',value:(partialPosts?'≥':'')+postCount.toLocaleString('en-US'),label:postCount===1?'Aempy post':'Aempy posts'})
 return {summary,developer,modes:[...modes],facts}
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
  const postCount=available?count:count||null
  return {id:g.id,name:g.name,genre:g.genre,genres:g.genres,aliases:g.aliases,art:g.art,portrait:g.portrait,dev:g.dev||null,decision:decisionInfo(g,s,sample,rating,reviews,postCount,!available),platforms:g.platforms||[],devices:deviceLabels(g),steam:g.steam,pc:g.steam||!!g.platforms?.some(p=>/^(?:Windows|macOS|Linux|PC)/i.test(p)),mobile:isMobileGame(g),gameBoy:isGameBoyGame(g),tcg:isTCG(g),boardGame:isBoardGame(g),tabletop:isTabletopGame(g),blockchain:g.blockchain===true,top:g.top,community:!!g.community,free:g.free,postCount,partialPosts:!available,steamSample:sample,steamRating:rating,steamReviewCount:reviews||null,tags:s?.tags||[]}
 })
}
export type DirectoryEntry=ReturnType<typeof discoverMetrics>[number]
