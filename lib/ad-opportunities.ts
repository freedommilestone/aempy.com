import 'server-only'
import {get,list} from '@/lib/private-storage'
import {readPublicCatalog,type PublicPost,postPath} from './gallery-posts'
import {contentAllowed} from './age'
import {repostKey} from './repost-discovery'
import {searchThreadKey} from './public-comments'
import {plans,enabled,gameEnabled} from './boosts'
import {read as readThread} from './paid-comments'
import {completeWindows,observedViewWindows,type ViewerStore,dayMs} from './viewer-growth'

type Reaction={liked?:unknown;noticeLikes?:Record<string,number>}
type Timeline={reactions?:Record<string,Reaction>}
type Windows={recent:number;prior:number}
type Kind='video'|'comment'
type PostInfo={title:string;creator:string;topic:string;href:string}
export type Opportunity=PostInfo&{kind:Kind;signal:string;recent:number;prior?:number;growthPercent?:number;priceCents?:number;peerMedianCents?:number;peerCount?:number;recentPaidComments?:number}
const integer=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0
const count=(v:unknown)=>Array.isArray(v)?new Set(v.filter(x=>typeof x==='string')).size:0
const info=(p:PublicPost):PostInfo=>({title:p.title.slice(0,150),creator:(p.channelLabel||p.channel).slice(0,90),topic:p.game.slice(0,90),href:postPath(p)})
// Current verified-member likes, intersected with the bounded first-like map.
// A full map can have truncated the earlier window: do not compare it.
export function likeWindows(reaction:Reaction|undefined,created:number,now:number):Windows|null{
 const w=completeWindows(now),entries=Object.entries(reaction?.noticeLikes||{})
 if(created>w.priorStart||!Array.isArray(reaction?.liked)||entries.length>=200)return null
 const current=new Set(reaction.liked);let recent=0,prior=0
 for(const [actor,at] of entries){
  if(!current.has(actor)||!Number.isFinite(at))continue
  if(at>=w.recentStart&&at<w.end)recent++
  else if(at>=w.priorStart&&at<w.recentStart)prior++
 }
 return {recent,prior}
}
export function strongGrowth(w:Windows|null,minimumPrior:number,minimumRecent:number){
 return !!w&&w.prior>=minimumPrior&&w.recent>=minimumRecent&&w.recent>=w.prior*1.5
}
const pct=(w:Windows)=>Math.round((w.recent/w.prior-1)*100)
export function videoSignals(posts:PublicPost[],timeline:Timeline|undefined,views:ViewerStore|undefined,now:number):Opportunity[]{
 return posts.filter(p=>!p.article).flatMap((p):Opportunity[]=>{
  const key=repostKey(p),r=timeline?.reactions?.[key],likes=likeWindows(r,p.created,now),v=views?observedViewWindows(views,key,p.created,now):null
  let w:Windows|null=null,signal=''
  if(strongGrowth(likes,5,10)){w=likes;signal='Verified like growth'}
  // Browser records are not people, and can be manipulated. Require independent
  // current verified-member likes before promoting browser-only momentum.
  else if(strongGrowth(v,10,25)&&count(r?.liked)>=5){w=v;signal='New-browser view growth'}
  if(!w)return []
  return [{...info(p),kind:'video',signal,recent:w.recent,prior:w.prior,growthPercent:pct(w)}]
 }).sort((a,b)=>(b.growthPercent??0)-(a.growthPercent??0)||b.recent-a.recent||a.href.localeCompare(b.href)).slice(0,6)
}
type CommentCandidate={post:PublicPost;price:number;recentPaid:number;demand:number}
const median=(values:number[])=>{const sorted=[...values].sort((a,b)=>a-b),i=Math.floor(sorted.length/2);return sorted.length%2?sorted[i]:Math.round((sorted[i-1]+sorted[i])/2)}
export function commentSignals(rows:CommentCandidate[]):Opportunity[]{
 return rows.flatMap((r):Opportunity[]=>{
  // Compare equivalent formats within the bounded, currently reviewed sample.
  // Never call a creator's fixed asking price a bid.
  const peers=rows.filter(x=>x.post.id!==r.post.id&&!!x.post.article===!!r.post.article&&!!x.post.short===!!r.post.short)
  if(peers.length<5||r.recentPaid<3&&r.demand<10)return []
  const peerMedian=median(peers.map(p=>p.price))
  if(r.price>peerMedian*.8)return []
  return [{...info(r.post),kind:'comment',signal:'Below peer asking prices',recent:r.recentPaid,priceCents:r.price,peerMedianCents:peerMedian,peerCount:peers.length,recentPaidComments:r.recentPaid}]
 }).sort((a,b)=>(a.priceCents!/a.peerMedianCents!)-(b.priceCents!/b.peerMedianCents!)||b.recent-a.recent||a.href.localeCompare(b.href)).slice(0,6)
}
async function readJson<T>(path:string,fallback:T):Promise<T>{
 const blob=await get(path,{access:'private',useCache:false})
 return blob?.stream?await new Response(blob.stream).json():fallback
}
async function inventory(){
 const records=await readJson<unknown[]>('community/boosts-live.json',[])
 if(!Array.isArray(records))throw Error('Ad records unavailable')
 let activeGame=0,activeBoost=0
 for(const c of records){
  if(!c||typeof c!=='object'||!integer((c as {remaining?:unknown}).remaining))throw Error('Ad records unavailable')
  const row=c as {ad?:unknown;remaining:number;paymentHeld?:true}
  if(!row.paymentHeld&&row.remaining>0)row.ad?activeGame++:activeBoost++
 }
 return {activeGame,activeBoost}
}
async function comments(posts:PublicPost[],timeline:Timeline|undefined,now:number){
 const keys=new Map(posts.map(p=>[searchThreadKey(p),p]))
 const page=await list({prefix:'comments/',limit:40})
 const matched=page.blobs.flatMap(b=>{const key=b.pathname.match(/^comments\/(.+)\.json$/)?.[1],post=key&&keys.get(key);return key&&post?[{key,post}]:[]})
 const rows:CommentCandidate[]=[]
 for(let i=0;i<matched.length;i+=5){
  const chunk=await Promise.all(matched.slice(i,i+5).map(async({key,post})=>{
   const {thread}=await readThread(key)
   if(!integer(thread.price)||thread.price<100||thread.price>50000||!Array.isArray(thread.entries))return null
   const recentPaid=thread.entries.filter(e=>e.live===true&&!!e.name&&!!(e.message||e.media)&&integer(e.amount)&&e.amount>=100&&Number.isFinite(e.confirmedAt||e.created)&&(e.confirmedAt||e.created)>=now-14*dayMs&&(e.confirmedAt||e.created)<=now).length
   const demand=count(timeline?.reactions?.[repostKey(post)]?.liked)
   return {post,price:thread.price,recentPaid,demand}
  }))
  rows.push(...chunk.filter((r):r is CommentCandidate=>r!==null))
 }
 return {rows:commentSignals(rows),sample:rows.length,partial:page.hasMore}
}
let cache:{expires:number;value:Promise<Awaited<ReturnType<typeof calculate>>>}|null=null
async function calculate(now=Date.now()){
 const historyComplete=process.env.AEMPY_STORAGE_BACKEND!=='supabase-fresh'||process.env.AEMPY_PAYMENT_HISTORY_RECONCILED==='yes'
 const live=process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')===true
 const options=Object.entries(plans).map(([quantity,priceCents])=>({quantity:Number(quantity),priceCents,cpmCents:Math.round(priceCents*1000/Number(quantity))})).sort((a,b)=>a.cpmCents-b.cpmCents||a.quantity-b.quantity)
 const placement=inventory().catch(()=>null)
 const auctions=(await import('./placement-auctions').then(m=>m.auctionMarket(now)).catch(()=>null))
 const [catalog,timeline,views,active]=await Promise.all([readPublicCatalog().catch(()=>null),readJson<Timeline>('community/reposts.json',{}).catch(()=>undefined),readJson<ViewerStore>('community/viewers.json',{}).catch(()=>undefined),placement])
 // Paid placement discovery is deliberately conservative: actual member posts
 // eligible for guest viewing after audience review, excluding curated samples,
 // hidden posts, private badge threads and any unknown audience classification.
 const eligible=catalog?.available&&catalog.moderationAvailable?catalog.community.filter(p=>!!p.profileId&&contentAllowed(p,'guest')&&/^[-\w]{11}$/.test(p.id)):null
 const comment=eligible?await comments(eligible,timeline,now).catch(()=>null):null
 const videos=eligible&&(timeline||views)?videoSignals(eligible,timeline,views,now):null
 return {asOf:new Date(now).toISOString(),windows:completeWindows(now),historyComplete,auction:false,
  auctions,placements:[{kind:'game',label:'Discover game sponsorship',checkoutAvailable:live&&gameEnabled(),activeCampaigns:historyComplete?active?.activeGame??null:null},{kind:'boost',label:'Home feed post boost',checkoutAvailable:live&&enabled(),activeCampaigns:historyComplete?active?.activeBoost??null:null}],
  packages:options,commentCheckoutConfigured:historyComplete&&process.env.AEMPY_STORAGE_BACKEND!=='vercel-readonly'&&live&&!!process.env.STRIPE_COMMENT_WEBHOOK_SECRET,
  videos,comments:comment?.rows??null,commentSample:comment?.sample??null,commentPartial:comment?.partial??false,eligiblePosts:eligible?.length??null}
}
export function advertiserOpportunities(){
 const now=Date.now()
 // Shared, aggregate-only, short-lived cache; private ad drafts and identity
 // data are never read or returned. No writes or payment-provider calls.
 if(!cache||cache.expires<=now){const value=calculate(now);cache={value,expires:now+120000};value.catch(()=>{if(cache?.value===value)cache=null})}
 return cache.value
}
