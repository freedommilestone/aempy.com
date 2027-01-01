import 'server-only'
import {createHmac} from 'node:crypto'
import {isIP} from 'node:net'

// Durable quotas are mandatory on a deployed Aempy or when a Supabase backend
// is selected. Standalone fixture tests (no deployment or Supabase backend)
// do not connect to a live database. No request can disable quotas.
const enabled=()=>process.env.VERCEL==='1'||!!process.env.VERCEL_ENV||
 process.env.AEMPY_STORAGE_BACKEND==='supabase'||process.env.AEMPY_STORAGE_BACKEND==='supabase-fresh'||
 process.env.AEMPY_SECURITY_LIMIT_TEST==='1'
const scopePattern=/^[a-z][a-z0-9-]{1,49}$/
function hashedSubject(scope:string,subject:string){
 const key=process.env.STUDIO_SESSION_SECRET
 if(!key)throw Error('Security rate limit is unavailable.')
 return createHmac('sha256',key).update('aempy-security-quota-v1\0'+scope+'\0'+subject).digest('hex')
}
// Only Vercel's overwritten proxy IP header is trusted, never the caller's
// arbitrary forwarding chain, cookie, user agent, or submitted user ID.
// Collapse IPv6 to /64 to limit address rotation; equivalent compressed and
// uncompressed representations map to the same bucket.
export function trustedRequestNetwork(headers:Pick<Headers,'get'>){
 const ip=headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()||''
 if(isIP(ip)===4)return 'ipv4:'+ip
 if(isIP(ip)===6&&!ip.includes('%')){
  try{
   const canonical=new URL('https://['+ip+']/').hostname.slice(1,-1)
   const [left,right]=canonical.split('::'),a=left?left.split(':'):[],b=right?right.split(':'):[]
   const groups=right===undefined?a:[...a,...new Array(8-a.length-b.length).fill('0'),...b]
   if(groups.length!==8)return 'unknown-network'
   const values=groups.map(part=>parseInt(part,16))
   if(values.slice(0,5).every(v=>v===0)&&values[5]===65535){
    return 'ipv4:'+[(values[6]>>8)&255,values[6]&255,(values[7]>>8)&255,values[7]&255].join('.')
   }
   return 'ipv6:'+values.slice(0,4).map(v=>v.toString(16)).join(':')+'::/64'
  }catch{}
 }
 // A missing trusted address earns a shared limited bucket, not free access.
 return 'unknown-network'
}
export async function reserveSecurityRateLimit(scope:string,subject:string,max:number,windowSeconds:number,globalMax=Math.min(10000,max*100),force=false):Promise<boolean>{
 if(!scopePattern.test(scope)||typeof subject!=='string'||!subject||subject.length>512||
  !Number.isSafeInteger(max)||max<1||max>10000||!Number.isSafeInteger(globalMax)||globalMax<max||globalMax>10000||
  !Number.isSafeInteger(windowSeconds)||windowSeconds<10||windowSeconds>86400)throw Error('Invalid security rate policy.')
 if(!force&&!enabled())return true
 const {storageClient}=await import('./supabase-private-storage')
 const result=await storageClient().rpc('aempy_reserve_security_quota',{
  p_scope:scope,p_subject:hashedSubject(scope,subject),p_limit:max,p_window_seconds:windowSeconds,p_global_limit:globalMax
 })
 if(result.error||typeof result.data!=='boolean')throw Error('Security rate limit is unavailable.')
 return result.data
}
const policies={
 'feed-api':[120,60,5000],
 'viewers-read':[180,60,5000],
 'viewers-write':[90,60,3000],
 'timeline-api':[150,60,5000],
 'subscription-api':[120,60,4000],
 'post-api':[60,60,1200],
 'agent-api':[120,60,2400],
 'comment-api':[180,60,4000],
 'comment-click':[60,60,1200],
 'community-api':[120,60,2400],
 'notification-api':[90,60,2400],
 'activity-api':[120,60,3000],
 'library-api':[120,60,3000],
 'social-api':[120,60,3000],
 'rating-api':[120,60,3000],
 'preference-api':[90,60,2400],
 'game-submission-api':[45,60,600],
 'support-api':[30,60,600],
 'report-api':[45,60,600],
 'suggestion-api':[60,60,1200],
 'ad-dashboard-api':[90,60,1800],
 'ad-delivery-api':[120,60,3000],
 'age-api':[90,60,2400],
 'agent-key-api':[45,60,600],
 'profile-api':[90,60,2400],
 'post-member':[40,3600,4000],
 'interaction-member':[90,60,4000],
 'social-member':[45,60,1800],
 'community-member':[45,60,1800],
 'rating-member':[60,60,1800],
 'suggestion-member':[30,60,1200],
 'game-submission-member':[20,3600,500],
} as const
type Policy=keyof typeof policies
function limited(status:429|503,seconds:number){
 return Response.json({error:status===429?'Too many requests. Please try again shortly.':'Security checks temporarily unavailable. Please try again shortly.'},
  {status,headers:{'Retry-After':String(status===429?seconds:30),'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'}})
}
export async function apiRateGuard(req:Request,policy:Policy,verifiedIdentity?:string):Promise<Response|null>{
 const [max,window,global]=policies[policy]
 if(!enabled())return null
 try{
  const subject=verifiedIdentity?'member:'+verifiedIdentity:trustedRequestNetwork(req.headers)
  return await reserveSecurityRateLimit(policy,subject,max,window,global)?null:limited(429,window)
 }catch{return limited(503,window)}
}

// Reject oversized JSON even if no Content-Length is provided. Read bounded
// bytes from the stream, not an unbounded req.json()/req.text() allocation.
// Malformed JSON is returned as null for the route's own validation.
export async function readBoundedJson(req:Request,maxBytes:number){
 const tooLarge=()=>Response.json({error:'Request too large.'},{status:413,headers:{'Cache-Control':'private, no-store'}})
 if(Number(req.headers.get('content-length'))>maxBytes)return tooLarge()
 if(!req.body)return null
 const reader=req.body.getReader(),chunks:Uint8Array[]=[]
 let size=0
 try{
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   size+=value.byteLength
   if(size>maxBytes){await reader.cancel().catch(()=>{});return tooLarge()}
   chunks.push(value)
  }
  return JSON.parse(Buffer.concat(chunks,size).toString('utf8'))
 }catch{return null}
 finally{reader.releaseLock()}
}
