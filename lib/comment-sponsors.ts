import {get,put} from '@/lib/private-storage'
import {createHmac} from 'node:crypto'
import {validSponsorId} from './sponsor-url'

type Clicks={count:number;day:string;seen:string[]}
const dailyLimit=500
const date=()=>new Date().toISOString().slice(0,10)
const file=(id:string)=>'comment-sponsor-clicks/'+id+'.json'
export async function readSponsorClicks(id:string){
 if(!validSponsorId(id))throw Error('Invalid sponsored comment')
 const blob=await get(file(id),{access:'private',useCache:false})
 const row:Clicks=blob?.stream?await new Response(blob.stream).json():{count:0,day:date(),seen:[]}
 if(!Number.isSafeInteger(row.count)||row.count<0||!/^\d{4}-\d{2}-\d{2}$/.test(row.day)||!Array.isArray(row.seen)||row.seen.length>dailyLimit||row.seen.some(t=>typeof t!=='string'||!(/^[0-9a-f]{64}$/).test(t)))throw Error('Invalid click state')
 return {row,etag:blob?.blob.etag}
}
// Count at most one outbound event per network per UTC day and approved link.
// Key rotates per day and per sponsor; no raw IP, user ID or cross-link
// identifier is retained. These are approximate click events, not conversions.
export async function recordSponsorClick(id:string,ip:string,now=new Date()){
 const secret=process.env.STUDIO_SESSION_SECRET
 if(!secret||!validSponsorId(id)||!ip||ip.length>80)return false
 const day=now.toISOString().slice(0,10),tag=createHmac('sha256',secret).update('aempy-sponsor-click-v1:'+id+':'+day+':'+ip).digest('hex')
 for(let n=0;n<4;n++){
  const {row,etag}=await readSponsorClicks(id)
  if(row.day!==day){row.day=day;row.seen=[]}
  if(row.seen.includes(tag)||row.seen.length>=dailyLimit||row.count>=Number.MAX_SAFE_INTEGER)return false
  row.seen.push(tag);row.count++
  try{await put(file(id),JSON.stringify(row),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return true}catch(e){if(n===3)throw e}
 }
 return false
}
