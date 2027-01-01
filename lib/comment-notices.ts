import {get,put} from '@/lib/private-storage'
import {validPublicId} from './profile'
import {noticeWindow} from './notification-events'
type Notice={key:string;id:string;at:number;actor?:string;held?:true}
const path='community/confirmed-comment-notices-v1.json'
async function readRawNotices(){
 const blob=await get(path,{access:'private',useCache:false})
 const entries:Notice[]=blob?.stream?await new Response(blob.stream).json():[]
 if(!Array.isArray(entries))throw Error('Invalid comment notification store')
 return {entries,etag:blob?.blob.etag}
}
export async function readCommentNotices(){
 const {entries,etag}=await readRawNotices()
 return {entries:entries.filter(e=>!e.held),etag}
}
// Only called by verified, paid comment publication after the thread is saved.
// A webhook retry is safe: both the thread and this index deduplicate receipt.
export async function recordCommentNotice(key:string,id:string,at:number,actor:unknown,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(id)||!Number.isFinite(at)||at<now-noticeWindow||at>now+60000)return
 for(let i=0;i<5;i++){
  const {entries,etag}=await readRawNotices()
  if(entries.some(e=>e.id===id))return
  const next=[...entries.filter(e=>e.at>=now-noticeWindow),{key,id,at,...(validPublicId(actor)?{actor}:{})}].sort((a,b)=>b.at-a.at).slice(0,5000)
  try{await put(path,JSON.stringify(next),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return}
  catch(e){if(i===4)throw e;await new Promise(r=>setTimeout(r,70*(i+1)))}
 }
}

// A financial hold can precede publication. Keep a bounded tombstone in the
// existing notice window so retries cannot recreate a paid-comment notice.
export async function holdCommentNotice(key:string,id:string,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(id))return
 for(let i=0;i<5;i++){
  const {entries,etag}=await readRawNotices()
  const old=entries.find(e=>e.id===id)
  if(old?.held)return
  if(old)old.held=true
  const next=[...entries.filter(e=>e.at>=now-noticeWindow),...(old?[]:[{key,id,at:now,held:true as const}])].sort((a,b)=>b.at-a.at).slice(0,5000)
  try{await put(path,JSON.stringify(next),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return}
  catch(e){if(i===4)throw e;await new Promise(r=>setTimeout(r,70*(i+1)))}
 }
}
