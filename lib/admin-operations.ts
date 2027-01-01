import 'server-only'
import {readModeration,readModerationPosts,urgentReport,reportReasons,hiddenPost} from './post-moderation'
import {readTickets,supportTopics} from './support'
import {readCommunities} from './communities'
import {readGameSubmissions} from './game-directory'
import {readSavedCollections} from './saved-collections'
import {list,storageMode} from './private-storage'
import {read as readComments,commentReference} from './paid-comments'
import {readPublicCatalog} from './gallery-posts'
import {searchThreadKey} from './public-comments'
import {searchableCommentStatus} from './comment-search-policy'
import {storageClient,documentTables} from './supabase-private-storage'
import {gameEnabled,enabled,adminDelivery} from './boosts'
import {readAdReviews} from './advertiser-campaigns'
export const queues = {
 posts:{label:'Post reports',description:'Copyright, safety, spam and other reported content',href:'/studio/post-reports'},
 support:{label:'Support inbox',description:'Account, payment, privacy and removal requests',href:'/studio/support'},
 communities:{label:'Communities & parties',description:'Public listing reviews and reported discussions',href:'/studio/communities'},
 games:{label:'Game submissions',description:'Verify new directory listings',href:'/studio/game-submissions'},
 collections:{label:'Public collections',description:'Review explicitly shared collections',href:'/studio/saved-collections'},
 adReviews:{label:'Advertiser reviews',description:'Review submitted campaign drafts',href:'/admin/ads'},
 auctions:{label:'Placement auctions',description:'Review sealed offers and finalize closed auction previews',href:'/admin/auctions'},
 ageReview:{label:'Audience review',description:'Review content eligibility for younger viewers',href:'/studio/post-reports?view=age'},
 comments:{label:'Searchable comments',description:'Review opted-in paid comments',href:'/studio/comment-search'}
} as const
export type Queue=keyof typeof queues
type Case={id:string;label:string;priority:boolean;timestamp:number;href:string}
type QueueResult={count:number|null;priority:number|null;partial:boolean;cases:Case[];total:number|null}
const pending=(status:string)=>status==='new'||status==='reviewing'
const item=(id:string,label:string,href:string,timestamp=0,priority=false):Case=>({id,label,href,timestamp,priority})
export async function queueData(key:Queue,offset=0):Promise<QueueResult>{
 try{
  let rows:Case[]=[],partial=false
  const href=queues[key].href
  if(key==='posts'||key==='ageReview'){
   const [{state},posts]=await Promise.all([readModeration(),readModerationPosts()])
   if(key==='posts'){
    rows=state.reports.filter(r=>pending(r.status)).map(r=>item(r.id,reportReasons[r.reason]||'Post report',href+'#case-'+encodeURIComponent(r.postId),r.created,urgentReport(r.reason)))
    for(const p of posts)if(p.legacyReports&&!state.decisions[p.id]?.history.length&&!rows.some(r=>r.href.endsWith('#case-'+encodeURIComponent(p.id))))rows.push(item(p.id,'Legacy post report',href+'#case-'+encodeURIComponent(p.id)))
   }else rows=posts.filter(p=>p.ageVersion&&state.decisions[p.id]?.ageReview?.version!==p.ageVersion&&!hiddenPost(p.id,p.legacyReports,state.decisions)).map(p=>item(p.id,'Unreviewed content',href+'#case-'+encodeURIComponent(p.id)))
  }else if(key==='support'){
   rows=(await readTickets()).tickets.filter(t=>pending(t.status)).map(t=>item(t.id,supportTopics[t.topic]||'Support request',href+'#case-'+encodeURIComponent(t.id),t.created,t.topic==='intimate'||t.topic==='copyright'||t.topic==='privacy'))
  }else if(key==='communities'){
   for(const c of (await readCommunities()).state.communities){
    if(c.visibility!=='invite'&&!c.archived&&c.review==='pending')rows.push(item(c.slug,'Public listing review',href+'#case-'+encodeURIComponent(c.slug),c.created))
    for(const r of c.reports)if(!r.resolved)rows.push(item(r.id,r.playDateId?'Play date report':'Community report',href+'#case-'+encodeURIComponent(c.slug),r.created,/threat|sexual|unsafe|violence/i.test(r.reason)))
   }
  }else if(key==='games')rows=(await readGameSubmissions()).rows.filter(r=>r.status==='pending').map(r=>item(r.id,'New game listing',href+'#case-'+encodeURIComponent(r.id),r.created))
  else if(key==='collections')rows=(await readSavedCollections()).state.collections.filter(c=>c.status==='pending').map(c=>item(c.id,'Public collection review',href+'#case-'+encodeURIComponent(c.id),c.updated))
  else if(key==='auctions')rows=(await (await import('./placement-auctions')).auctionWork()).map(r=>({...r,priority:false}))
  else if(key==='adReviews')rows=(await readAdReviews()).rows.filter(r=>r.status==='pending').map(r=>item(r.id,'Campaign review',href+'?request='+encodeURIComponent(r.id),r.created))
  else if(key==='comments'){
   const [page,catalog]=await Promise.all([list({prefix:'comments/',limit:40}),readPublicCatalog()]);partial=page.hasMore
   if(!catalog.available||!catalog.moderationAvailable)throw Error('Catalog unavailable')
   const keys=new Map(catalog.posts.map(p=>[searchThreadKey(p),p.id]))
   for(let i=0;i<page.blobs.length;i+=5){
    const group=await Promise.all(page.blobs.slice(i,i+5).map(async b=>{
     const threadKey=b.pathname.match(/^comments\/(.+)\.json$/)?.[1]
     if(!threadKey||!keys.has(threadKey))return []
     const {thread}=await readComments(threadKey)
     return thread.entries.filter(e=>e.live===true&&e.searchConsent===true&&searchableCommentStatus(e)==='pending').map(entry=>item(commentReference(entry.receipt),'Comment search review',href+'?id='+encodeURIComponent(keys.get(threadKey)!),entry.created))
    }));rows.push(...group.flat())
   }
  }
  rows.sort((a,b)=>Number(b.priority)-Number(a.priority)||b.timestamp-a.timestamp||a.id.localeCompare(b.id))
  return {count:rows.length,priority:rows.filter(r=>r.priority).length,partial,cases:rows.slice(offset,offset+30),total:partial?null:rows.length}
 }catch{return {count:null,priority:null,partial:false,cases:[],total:null}}
}
async function profiles(){
 try{const c=storageClient(),[all,newer]=await Promise.all([c.from('aempy_profiles').select('user_id',{head:true,count:'exact'}),c.from('aempy_profiles').select('user_id',{head:true,count:'exact'}).gte('created_at',new Date(Date.now()-7*86400000).toISOString())]);return {profiles:all.error?null:all.count,newProfiles7d:newer.error?null:newer.count}}
 catch{return {profiles:null,newProfiles7d:null}}
}
async function storage(){
 try{const c=storageClient(),r=await Promise.all(documentTables.map(t=>c.from(t).select('path',{head:true}).limit(1)));return {backend:storageMode(),reachable:r.every(x=>!x.error)}}catch{return {backend:'unavailable',reachable:false}}
}
export async function adminOverview(){
 const keys=Object.keys(queues) as Queue[]
 const [results,users,delivery,health]=await Promise.all([Promise.all(keys.map(k=>queueData(k))),profiles(),adminDelivery().catch(()=>null),storage()])
 const work=keys.map((key,i)=>({key,...queues[key],count:results[i].count,priority:results[i].priority,partial:results[i].partial}))
 return {version:1,generatedAt:new Date().toISOString(),work,priorityCases:results.flatMap(r=>r.cases.filter(c=>c.priority)).sort((a,b)=>a.timestamp-b.timestamp).slice(0,20),platform:{...users,storage:health,advertising:delivery,paymentHistoryReconciled:process.env.AEMPY_STORAGE_BACKEND!=='supabase-fresh'||process.env.AEMPY_PAYMENT_HISTORY_RECONCILED==='yes',gameCheckoutConfigured:gameEnabled()&&process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')===true,boostCheckoutConfigured:enabled()&&process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')===true}}
}
