import 'server-only'
import {get} from '@/lib/private-storage'
import {createHash} from 'node:crypto'
import {profileIdFromUser} from './public-profile'
import {postMemberOwner} from './post-identity'
import {readCommentNotices} from './comment-notices'
import {read} from './paid-comments'
import {estimatedShare,readRecentCreatorEarnings,validEarningThread,type CreatorEarning} from './earnings-ledger'
import {hiddenPost,readVisibility} from './post-moderation'

const DAY=86400000
type Stored={id:string;owner:string;accountOwner?:string;channel:string;created:number;title:string;article?:boolean;reports?:string[]}
type Title={title:string;href?:string;kind:'post'|'badge'}
const day=(at:number)=>new Date(at).toISOString().slice(0,10)
async function ownPosts(uid:string){
 const owner='member:'+createHash('sha256').update('aempy-player:user:'+uid).digest('hex')
 const b=await get('community/videos.json',{access:'private',useCache:false})
 const rows:Stored[]=b?.stream?await new Response(b.stream).json():[]
 if(!Array.isArray(rows))throw Error('Post records unavailable.')
 const decisions=await readVisibility()
 return new Map<string,Title>(rows.filter(p=>postMemberOwner(p)===owner&&/^[\w-]{11}$/.test(p.id)&&Number.isSafeInteger(p.created)).map(p=>[
  p.id+'-'+p.created,hiddenPost(p.id,p.reports?.length||0,decisions)?{title:'Restricted post',kind:'post'}:{title:String(p.title||'Post').slice(0,150),href:(p.article?'/articles/':'/watch/')+p.id,kind:'post'}
 ]))
}
export async function creatorEarnings(uid:string,now=Date.now()){
 const profile=profileIdFromUser(uid),from=Date.parse(day(now-29*DAY)+'T00:00:00.000Z')
 const [ledger,posts,notice]=await Promise.all([readRecentCreatorEarnings(profile,from,now),ownPosts(uid).catch(()=>null),readCommentNotices().catch(()=>null)])
 let partial=process.env.AEMPY_STORAGE_BACKEND==='supabase-fresh'&&process.env.AEMPY_PAYMENT_HISTORY_RECONCILED!=='yes'||!posts||!notice||notice.entries.length>=5000
 const own=posts||new Map<string,Title>()
 const badge=(key:string)=>validEarningThread(key)&&key.startsWith('badge:'+profile+':')
 const eligible=(key:string)=>own.has(key)||badge(key)
 const seen=new Map(ledger.map(e=>[e.receipt,e]))
 // Backfill the existing bounded notification index; confirm each receipt against
 // its actual live thread. Never count likes, demo credits, prices, or test data.
 const candidates=(notice?.entries||[]).filter(n=>n.at>=from&&n.at<=now&&eligible(n.key)&&n.actor!==profile&&!seen.has(n.id))
 const byKey=new Map<string,typeof candidates>()
 for(const c of candidates){const rows=byKey.get(c.key)||[];rows.push(c);byKey.set(c.key,rows)}
 const keys=[...byKey.keys()]
 // Keep request latency/cost bounded. A partial result is explicitly labelled.
 if(keys.length>120)partial=true
 for(let i=0;i<Math.min(keys.length,120);i+=8)await Promise.all(keys.slice(i,Math.min(i+8,120)).map(async key=>{
  try{
   const {thread}=await read(key),receipts=new Map(thread.entries.map(e=>[e.receipt,e]))
   for(const n of byKey.get(key)||[]){
    const entry=receipts.get(n.id)
    if(!entry){partial=true;continue}
    if(entry.live!==true||entry.ownerReply||!Number.isSafeInteger(entry.amount)||entry.amount!<100||entry.amount!>50000)continue
    seen.set(n.id,{receipt:n.id,thread:key,at:n.at,gross:entry.amount!,share:estimatedShare(entry.amount!)})
   }
  }catch{partial=true}
 }))
 const rows=[...seen.values()].filter(r=>r.at>=from&&r.at<=now)
 const daily=new Map<string,{day:string;gross:number;estimated:number;comments:number}>()
 for(let i=29;i>=0;i--){const d=day(now-i*DAY);daily.set(d,{day:d,gross:0,estimated:0,comments:0})}
 const content=new Map<string,{title:string;href?:string;kind:'post'|'badge';gross:number;estimated:number;comments:number}>()
 for(const row of rows){
  const d=daily.get(day(row.at));if(d){d.gross+=row.gross;d.estimated+=row.share;d.comments++}
  let title=own.get(row.thread)
  if(!title&&badge(row.thread)){const [, ,type,key,version]=row.thread.split(':');title={title:key.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase())+' badge',kind:'badge',href:'/profile/'+profile+'/badge/'+encodeURIComponent(type+':'+key)+'/'+version}}
  const c=content.get(row.thread)||{...(title||{title:'Unavailable post',kind:'post' as const}),gross:0,estimated:0,comments:0}
  c.gross+=row.gross;c.estimated+=row.share;c.comments++;content.set(row.thread,c)
 }
 const gross=rows.reduce((n,r)=>n+r.gross,0),estimated=rows.reduce((n,r)=>n+r.share,0)
 return {currency:'usd',periodDays:30,from,to:now,gross,estimated,comments:rows.length,earningItems:content.size,daily:[...daily.values()],top:[...content.values()].sort((a,b)=>b.estimated-a.estimated||b.comments-a.comments).slice(0,5),partial}
}
