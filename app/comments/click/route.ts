import {apiRateGuard} from '../../../lib/security-rate-limit'
import {isIP} from 'node:net'
import {readAudience} from '../../../lib/age-session'
import {contentAllowed} from '../../../lib/age'
import {readPublicCatalog} from '../../../lib/gallery-posts'
import {editorialId,validPostId} from '../../../lib/post-moderation'
import {subject,read} from '../../../lib/paid-comments'
import {safeSponsorUrl,validSponsorId} from '../../../lib/sponsor-url'
import {isApprovedSearchComment} from '../../../lib/comment-search-policy'
import {recordSponsorClick} from '../../../lib/comment-sponsors'
export const dynamic='force-dynamic'
const empty=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'}})
export async function POST(req:Request){
 // No redirect, destination URL parameter, or account token. The browser
 // navigates the reviewed link directly. Counting is best-effort only.
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')!=='same-origin'||req.headers.get('content-type')!=='application/json')return empty(403)
 if(Number(req.headers.get('content-length'))>512)return empty(413)
 const rate=await apiRateGuard(req,'comment-click');if(rate)return rate
 try{
  const raw=await req.text()
  if(raw.length>512)return empty(413)
  const {post,id}=JSON.parse(raw)
  if(typeof post!=='string'||!validPostId(post)||!validSponsorId(id))return empty(400)
  const item=await subject(post)
  if(!item)return empty(404)
  if(post!==editorialId){
   const catalog=await readPublicCatalog()
   if(!catalog.moderationAvailable||!catalog.posts.some(p=>p.id===post&&contentAllowed(p,readAudience(req))))return empty(404)
  }
  const {thread}=await read(item.key)
  const entry=thread.entries.find(e=>e.sponsorId===id)
  if(!entry||!isApprovedSearchComment(entry)||!safeSponsorUrl(entry.sponsorUrl))return empty(404)
  // Vercel's edge supplies this address; no client-provided tracking ID or
  // arbitrary user agent can inflate counts for the same network/day.
  const ip=req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()||''
  if(isIP(ip))await recordSponsorClick(id,ip)
  return empty(204)
 }catch{return empty(503)}
}
