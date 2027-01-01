import {get,put} from '@/lib/private-storage'
import {createHash,randomUUID} from 'node:crypto'
import {discoverGames,normalizeGame,type DiscoverGame,isGameBoyGame,isTCG,isBoardGame,isTabletopGame} from './discover-catalog'

export const genres=['Action','Adventure','RPG','MMORPG','Strategy','Simulation','Indie','Shooter','Survival','Sports','Racing','Puzzle','Platformer','Horror','Fighting','Sandbox','Trading Card Game','Board Game','Other']
export const platforms=['Windows','macOS','Linux','PlayStation','Xbox','Nintendo Switch','Nintendo Switch 2','Game Boy','Game Boy Color','Game Boy Advance','Tabletop','Mobile','iOS','Android','Web browser','Other']
export const releaseStatuses=['Released','Early access','Upcoming','Unknown']
const path='community/game-submissions.json'
const reference=/^[a-f0-9-]{36}$/
type SubmissionInput={name:string;developer:string;description:string;official:string;genre:string;platforms:string[];price:'free'|'paid'|'unknown';releaseStatus:string;blockchain?:boolean}
type Submission=SubmissionInput&{id:string;owner:string;created:number;updated:number;status:'pending'|'approved'|'rejected'}
const clean=(v:unknown,min:number,max:number)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max&&!/[\x00-\x1f<>]/.test(v.trim())?v.trim():null
export function validateGameSubmission(v:unknown):SubmissionInput|null{
 if(!v||typeof v!=='object')return null
 const x=v as Record<string,unknown>
 const name=clean(x.name,2,65),developer=clean(x.developer,1,100),description=clean(typeof x.description==='string'?x.description.replace(/\s+/g,' '):x.description,80,600),genre=clean(x.genre,1,40),releaseStatus=clean(x.releaseStatus,1,30),official=clean(x.official,8,400)
 if(!name||!normalizeGame(name)||!developer||!description||!genre||!genres.includes(genre)||!releaseStatus||!releaseStatuses.includes(releaseStatus)||!official||x.website||(x.blockchain!==undefined&&typeof x.blockchain!=='boolean')||!Array.isArray(x.platforms)||!x.platforms.length||x.platforms.length>platforms.length||!x.platforms.every(p=>typeof p==='string'&&platforms.includes(p))||typeof x.price!=='string'||!['free','paid','unknown'].includes(x.price))return null
 try{
  const url=new URL(official)
  // Store a public HTTPS source link, never fetch arbitrary user-supplied URLs server-side.
  if(url.protocol!=='https:'||url.username||url.password||url.port||!url.hostname.includes('.')||!/[a-z]/i.test(url.hostname)||url.hostname.endsWith('.local')||url.hostname.endsWith('.internal')||url.hostname.endsWith('.localhost')||/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname))return null
  url.hash='';url.search=''
  return {name,developer,description,genre,platforms:[...new Set(x.platforms as string[])],official:url.href,releaseStatus,price:x.price as SubmissionInput['price'],...(x.blockchain===true?{blockchain:true}:{})}
 }catch{return null}
}
export async function readGameSubmissions(){
 const blob=await get(path,{access:'private',useCache:false})
 const rows:Submission[]=blob?.stream?await new Response(blob.stream).json():[]
 if(!Array.isArray(rows))throw Error('Invalid directory store')
 return {rows,etag:blob?.blob.etag}
}
const ownerKey=(id:string)=>createHash('sha256').update('aempy-game-submission:'+id).digest('hex')
function duplicateName(name:string,rows:Submission[]){
 const key=normalizeGame(name)
 return discoverGames.some(g=>g.aliases.includes(key))||rows.some(r=>r.status!=='rejected'&&normalizeGame(r.name)===key)
}
function save(rows:Submission[],etag?:string){
 return put(path,JSON.stringify(rows),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag})
}
export async function submitGame(input:SubmissionInput,userId:string){
 const owner=ownerKey(userId),now=Date.now()
 const row:Submission={...input,id:randomUUID(),owner,created:now,updated:now,status:'pending'}
 for(let i=0;i<4;i++){
  const {rows,etag}=await readGameSubmissions()
  if(duplicateName(input.name,rows))return {error:'This game is already listed or awaiting review.',status:409 as const}
  if(rows.filter(x=>x.owner===owner&&x.created>=now-86400000).length>=3)return {error:'You can submit three games per day.',status:429 as const}
  if(rows.filter(x=>x.status==='pending').length>=300||rows.length>=3000)return {error:'Game submissions are temporarily full. Please try again later.',status:503 as const}
  try{await save([row,...rows],etag);return {id:row.id,status:201 as const}}catch(e){if(i===3)throw e}
 }
 throw Error('Could not save')
}
export async function reviewGame(id:string,next:string){
 if(!reference.test(id)||!['approved','rejected','pending'].includes(next))return false
 for(let i=0;i<4;i++){
  const {rows,etag}=await readGameSubmissions()
  const row=rows.find(x=>x.id===id)
  if(!row||!validateGameSubmission(row))return false
  if(next==='approved'&&duplicateName(row.name,rows.filter(x=>x.id!==id)))return false
  row.status=next as Submission['status'];row.updated=Date.now()
  try{await save(rows,etag);return true}catch(e){if(i===3)throw e}
 }
 return false
}
export function mergeDirectory(rows:Submission[]){
 const games=[...discoverGames],redirects:Record<string,string>={}
 for(const row of rows){
  if(row.status!=='approved'||!reference.test(row.id))continue
  const input=validateGameSubmission(row)
  if(!input)continue
  const id='community-'+row.id
  const existing=games.find(g=>g.aliases.includes(normalizeGame(input.name)))
  if(existing){redirects[id]=String(existing.id);continue}
  const g:DiscoverGame={id,name:input.name,genre:input.genre,genres:[input.genre],aliases:[normalizeGame(input.name)],art:null,portrait:false,official:input.official,twitch:null,steam:new URL(input.official).hostname==='store.steampowered.com',tracked:false,free:input.price==='unknown'?null:input.price==='free',top:false,dev:input.developer,description:input.description,platforms:input.platforms,community:true,sourceDate:new Date(row.updated).toISOString(),releaseStatus:input.releaseStatus,blockchain:input.blockchain===true}
  games.push(g)
 }
 return {games,redirects}
}
export async function readDirectory(){
 try{const {rows}=await readGameSubmissions();return {...mergeDirectory(rows),available:true}}
 catch{return {...mergeDirectory([]),available:false}}
}
// Only factual, useful profiles earn standalone indexing; sparse directory stubs
// remain browsable until they have useful details or related public content.
export function detailedGame(g:DiscoverGame){return !!(g.community&&g.description&&g.dev&&g.platforms?.length||g.verifiedFacts&&g.description&&g.sourceUrls?.length||g.tracked&&g.dev&&g.platforms?.length&&g.genres.length)}
export function gameSummary(g:DiscoverGame){
 if((g.community||g.verifiedFacts)&&g.description)return g.description
 const details=[g.dev?'developed by '+g.dev:'',g.platforms?.length?'listed for '+g.platforms.join(', '):''].filter(Boolean).join(' and ')
 return g.name+' is listed in Aempy’s game directory as '+g.genres.join(' / ')+(details?', '+details: '')+'. Explore available game links and related community content.'
}
export function publicGame(g:DiscoverGame){
 const official=g.official===g.twitch?null:g.official
 return {id:String(g.id),name:g.name,genre:g.genre,genres:g.genres,developer:g.dev||null,platforms:g.platforms||[],officialUrl:official,description:gameSummary(g),freeToPlay:g.free,priceNote:g.priceNote||null,mobileStores:g.mobileStores||null,mobilePublisher:g.mobilePublisher||null,mobileSourceDate:g.mobileSourceDate||null,mobilePriceNote:g.mobilePriceNote||null,blockchain:g.blockchain===true,gameBoy:isGameBoyGame(g),tradingCardGame:isTCG(g),boardGame:isBoardGame(g),tabletop:isTabletopGame(g),platformSources:g.platformSources||[],platformSourceDate:g.platformSourceDate||null,sources:g.sourceUrls||(official?[official]:[]),releaseStatus:g.releaseStatus||null,releaseDate:g.releaseDate||null,source:g.community?'Reviewed community submission':g.mobileListing?'Verified US mobile storefronts':g.tracked&&g.mobileStores?'Steam snapshot and verified mobile storefronts':g.verifiedFacts?'Official game sources':g.tracked?'Steam catalog snapshot':'Curated listing',sourceDate:g.sourceDate||null}
}

export async function myGameSubmissions(userId:string){
 const {rows}=await readGameSubmissions()
 return rows.filter(row=>row.owner===ownerKey(userId)).map(row=>({id:row.id,name:row.name,status:row.status,url:row.status==='approved'?'/game/community-'+row.id:null,updated:row.updated}))
}
