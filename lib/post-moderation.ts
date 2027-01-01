import {get,put} from '@/lib/private-storage'
import {createHash,createHmac,randomUUID} from 'node:crypto'
import curated from './curated-posts.json'

export const editorialId='ai-tools-for-indie-game-developers'
export const validPostId=(id:string)=>id===editorialId||/^[\w-]{11}$/.test(id)
export const reportReasons={
 copyright:'Copyright infringement / intellectual property',
 harassment:'Harassment, bullying or hate',
 threats:'Threats, violence or immediate safety',
 child:'Child safety or exploitation',
 sexual:'Sexual content or nonconsensual intimate material',
 privacy:'Private information or impersonation',
 scam:'Scam, fraud or misleading promotion',
 spam:'Spam or repetitive content',
 harmful:'Dangerous content or self-harm concern',
 age:'Wrong age rating or content inappropriate for younger viewers',
 other:'Other community guideline violation'
} as const
export type Reason=keyof typeof reportReasons
type ReportStatus='new'|'reviewing'|'resolved'|'dismissed'
type Visibility='hidden'|'visible'
type ReviewAction='reviewing'|'hide'|'restore'|'dismiss'|'age-teen'|'age-adult'
export type Report={id:string;postId:string;reason:Reason;details:string;created:number;updated:number;status:ReportStatus;reporter:string;rateKey?:string;postTitle?:string;postChannel?:string;postPath?:string}
type Decision={visibility?:Visibility;ageReview?:{audience:'teen'|'adult';version:string};history:{action:ReviewAction;at:number;note:string}[]}
type State={reports:Report[];decisions:Record<string,Decision>}
type StoredPost={externalUrl?:string;relatedUrl?:string;id:string;title:string;channel:string;article?:boolean;created:number;description?:string;summary?:string;sourceTitle?:string;reports?:string[];game?:string;category?:string;tags?:string[];ai?:unknown;short?:boolean}
export type ModerationPost={externalUrl?:string;relatedUrl?:string;id:string;title:string;channel:string;article?:boolean;description?:string;legacyReports:number;path:string;curated?:boolean;editorial?:boolean;ageVersion?:string;ageSuitable?:boolean}
const store='moderation/post-reports.json'
const empty=():State=>({reports:[],decisions:{}})
const uuid=/^[a-f0-9-]{36}$/
const urgent=new Set<Reason>(['child','threats','sexual','harmful'])
export const urgentReport=(reason:Reason)=>urgent.has(reason)
export async function readModeration(){
 const blob=await get(store,{access:'private',useCache:false})
 const state:State=blob?.stream?await new Response(blob.stream).json():empty()
 if(!Array.isArray(state.reports)||!state.decisions||Array.isArray(state.decisions)||typeof state.decisions!=='object')throw Error('Invalid moderation store')
 return {state,etag:blob?.blob.etag}
}
// On a production storage outage fail closed: do not accidentally publish a hidden post.
// A local development server has no production storage credentials.
export async function readVisibility(){
 try{return (await readModeration()).state.decisions}
 catch(e){if(process.env.VERCEL_ENV==='production')throw e;return {} as State['decisions']}
}
export function hiddenPost(id:string,legacyCount:number,decisions:State['decisions']){
 const visibility=Object.hasOwn(decisions,id)?decisions[id].visibility:undefined
 return visibility==='hidden'||(visibility!=='visible'&&legacyCount>=3)
}
// An approval is tied to the exact stored version, so edits and reuploads
// must be reviewed again. Restriction always overrides the starter allowlist.
export function ageVersion(p:{id:string;created?:number;title?:string;description?:string;summary?:string;sourceTitle?:string;game?:string;category?:string;tags?:string[];ai?:unknown;article?:boolean;short?:boolean;externalUrl?:string;relatedUrl?:string}){
 return createHash('sha256').update(JSON.stringify([p.id,p.created,p.title,p.description||'',p.game||'',p.category||'',p.tags||[],p.ai||null,!!p.article,!!p.short,...(p.summary||p.sourceTitle?[p.summary||'',p.sourceTitle||'']:[]),...(p.externalUrl||p.relatedUrl?['links-v1',p.externalUrl||'',p.relatedUrl||'']:[])])).digest('hex')
}
export function ageSuitable(p:Parameters<typeof ageVersion>[0],decisions:State['decisions']):boolean|undefined{
 const review=decisions[p.id]?.ageReview
 if(!review)return undefined
 return review.audience==='teen'&&review.version===ageVersion(p)
}
export async function readModerationPosts(){
 let rows:StoredPost[]=[]
 try{const blob=await get('community/videos.json',{access:'private',useCache:false});rows=blob?.stream?await new Response(blob.stream).json():[]}catch(e){if(process.env.VERCEL_ENV==='production')throw e}
 if(!Array.isArray(rows))throw Error('Invalid post store')
 const community:ModerationPost[]=rows.filter(p=>validPostId(p.id)).map(p=>({id:p.id,title:p.title,channel:p.channel,article:p.article===true,description:p.description,externalUrl:p.externalUrl,relatedUrl:p.relatedUrl,legacyReports:Array.isArray(p.reports)?p.reports.length:0,ageVersion:ageVersion(p),path:(p.article?'/articles/':'/watch/')+p.id}))
 const picks:ModerationPost[]=curated.filter(p=>!community.some(x=>x.id===p.id)).map(p=>({id:p.id,title:p.title,channel:p.channel,legacyReports:0,ageVersion:ageVersion(p),path:'/watch/'+p.id,curated:true}))
 return [...community,...picks,{id:editorialId,title:'5 AI tools every indie game developer should know',channel:'Aempy',article:true,editorial:true,path:'/articles/'+editorialId,legacyReports:0}]
}
export function parseReport(reason:unknown,details:unknown,honey:unknown){
 if(typeof reason!=='string'||!Object.hasOwn(reportReasons,reason)||typeof details!=='string'||details.trim().length>2000||honey)return null
 const text=details.trim()
 if(reason==='other'&&text.length<10)return null
 return {reason:reason as Reason,details:text}
}
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
const ipDigest=(s:string)=>process.env.STUDIO_SESSION_SECRET&&s?createHmac('sha256',process.env.STUDIO_SESSION_SECRET).update('aempy-report-ip:'+s).digest('hex'):undefined
const save=(state:State,etag?:string)=>put(store,JSON.stringify(state),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag})
export async function submitPostReport(postId:string,input:NonNullable<ReturnType<typeof parseReport>>,browserKey:string,ip:string){
 if(!validPostId(postId)||!uuid.test(browserKey))return {status:404 as const}
 const post=(await readModerationPosts()).find(p=>p.id===postId)
 if(!post)return {status:404 as const}
 const reporter=digest('aempy-post-report:'+browserKey),rateKey=ipDigest(ip),now=Date.now()
 const report:Report={...input,id:randomUUID(),postId,created:now,updated:now,status:'new',reporter,rateKey,postTitle:post.title,postChannel:post.channel,postPath:post.path}
 for(let i=0;i<4;i++){
  const {state,etag}=await readModeration()
  const duplicate=state.reports.find(r=>r.postId===postId&&r.reporter===reporter&&r.reason===input.reason&&r.created>=now-86400000)
  if(duplicate)return {status:200 as const,id:duplicate.id,duplicate:true}
  const recent=state.reports.filter(r=>r.created>=now-86400000)
  const safety=urgentReport(input.reason)
  const matches=recent.filter(r=>urgentReport(r.reason)===safety)
  if(matches.filter(r=>r.reporter===reporter).length>=(safety?10:5)||rateKey&&matches.filter(r=>r.rateKey===rateKey).length>=(safety?40:20))return {status:429 as const}
  // Never silently discard an open report. Admin can use Help & Safety as a fallback.
  if(state.reports.length>=5000)return {status:503 as const}
  try{state.reports.unshift(report);await save(state,etag);return {status:201 as const,id:report.id,duplicate:false}}
  catch(e){if(i===3)throw e}
 }
 throw Error('Unable to save report')
}
export async function reviewReportedPost(postId:string,action:string,note:string,expectedAgeVersion?:string){
 if(!validPostId(postId)||!['reviewing','hide','restore','dismiss','age-teen','age-adult'].includes(action)||note.trim().length>1000)return false
 const post=(await readModerationPosts()).find(p=>p.id===postId),known=!!post
 const ageAction=action==='age-teen'||action==='age-adult'
 if(ageAction&&(!post?.ageVersion||!note.trim()||(expectedAgeVersion!==undefined&&post.ageVersion!==expectedAgeVersion)))return false
 for(let i=0;i<4;i++){
  const {state,etag}=await readModeration()
  if(!known&&!state.reports.some(r=>r.postId===postId))return false
  if(action==='restore'&&!known)return false
  const record=Object.hasOwn(state.decisions,postId)?state.decisions[postId]:{history:[]}
  if(action==='hide')record.visibility='hidden'
  if(action==='restore')record.visibility='visible'
  if(ageAction)record.ageReview={audience:action==='age-teen'?'teen':'adult',version:post!.ageVersion!}
  const at=Date.now()
  record.history=[{action:action as ReviewAction,at,note:note.trim()},...record.history].slice(0,100)
  // Report review and visibility are recorded atomically. No report count can hide a post.
  const status:ReportStatus=action==='reviewing'?'reviewing':action==='dismiss'?'dismissed':'resolved'
  for(const r of state.reports)if(!ageAction&&r.postId===postId&&(r.status==='new'||r.status==='reviewing')){r.status=status;r.updated=at}
  state.decisions[postId]=record
  try{await save(state,etag);return true}catch(e){if(i===3)throw e}
 }
 return false
}
