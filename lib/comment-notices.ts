import {get,put} from '@/lib/private-storage'
import {validPublicId} from './profile'
import {noticeWindow} from './notification-events'
type Notice={key:string;id:string;at:number;actor?:string}
const path='community/confirmed-comment-notices-v1.json'
export async function readCommentNotices(){
 const blob=await get(path,{access:'private',useCache:false})
 const entries:Notice[]=blob?.stream?await new Response(blob.stream).json():[]
 if(!Array.isArray(entries))throw Error('Invalid comment notification store')
 return {entries,etag:blob?.blob.etag}
}
// Only called by verified, paid comment publication after the thread is saved.
// A webhook retry is safe: both the thread and this index deduplicate receipt.
export async function recordCommentNotice(key:string,id:string,at:number,actor:unknown,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(id)||!Number.isFinite(at)||at<now-noticeWindow||at>now+60000)return
 for(let i=0;i<5;i++){
  const {entries,etag}=await readCommentNotices()
  if(entries.some(e=>e.id===id))return
  const next=[...entries.filter(e=>e.at>=now-noticeWindow),{key,id,at,...(validPublicId(actor)?{actor}:{})}].sort((a,b)=>b.at-a.at).slice(0,5000)
  try{await put(path,JSON.stringify(next),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return}
  catch(e){if(i===4)throw e;await new Promise(r=>setTimeout(r,70*(i+1)))}
 }
}
