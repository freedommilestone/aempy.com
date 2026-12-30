import {list} from '@/lib/private-storage'
import {hasStudioSession} from '../../../lib/studio-auth'
import {readPublicCatalog,postPath,type PublicPost} from '../../../lib/gallery-posts'
import {editorialId,hiddenPost,readVisibility} from '../../../lib/post-moderation'
import {read,update,commentReference} from '../../../lib/paid-comments'
import {eligibleSearchComment,isApprovedSearchComment,searchableCommentStatus,searchVersion} from '../../../lib/comment-search-policy'
import {searchThreadKey} from '../../../lib/public-comments'
import {htmlEscape as e} from '../../../lib/gallery-seo'
import {safeSponsorUrl} from '../../../lib/sponsor-url'
import {contentAllowed} from '../../../lib/age'

export const dynamic='force-dynamic'
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
const pagePath='/studio/comment-search'
const stamp=(t:number)=>new Date(t).toISOString().replace('T',' ').slice(0,16)+' UTC'
async function visiblePosts(){
 const [catalog,moderation]=await Promise.all([readPublicCatalog(),readVisibility()])
 if(!catalog.available||!catalog.moderationAvailable)throw Error('Public catalog unavailable')
 const posts=[...catalog.posts]
 if(!hiddenPost(editorialId,0,moderation))posts.push({id:editorialId,title:'5 AI tools every indie game developer should know',created:0,article:true,channel:'Aempy',game:'Game Development',category:'Articles',ageSuitable:true})
 return posts
}
class ReviewError extends Error{}
export async function GET(req:Request){
 if(!await hasStudioSession())return new Response(null,{status:303,headers:{...headers,Location:'/login'}})
 try{
  const query=new URL(req.url).searchParams,view=query.get('view')==='all'?'all':'pending',cursor=query.get('cursor')||undefined,id=query.get('id')||undefined
  const posts=await visiblePosts()
  const keyed=new Map<string,PublicPost>()
  for(const post of posts){const key=searchThreadKey(post);if(key)keyed.set(key,post)}
  const page=id?null:await list({prefix:'comments/',limit:40,cursor})
  const keys=id?[...keyed.keys()].filter(key=>keyed.get(key)?.id===id):page!.blobs.map(blob=>blob.pathname.match(/^comments\/(.+)\.json$/)?.[1]).filter((key):key is string=>!!key&&keyed.has(key))
  const listRows:string[]=[]
  // Keep this admin-only scan bounded to one storage listing page, not all threads.
  for(let i=0;i<keys.length;i+=6){
   const chunk=await Promise.all(keys.slice(i,i+6).map(async key=>{
    const post=keyed.get(key)!,{thread}=await read(key)
    const entries=thread.entries.filter(entry=>entry.searchConsent===true&&entry.live===true&&(view==='all'||searchableCommentStatus(entry)==='pending'))
    if(!entries.length)return ''
    return '<article class="case"><div class="caseTop"><div><h2>'+e(post.title)+'</h2><p><a href="'+e(postPath(post))+'" target="_blank" rel="noopener noreferrer">Open original post ↗</a> · '+(contentAllowed(post,'guest')?'Guest-eligible content':'Adults-only post: comments cannot appear in public search')+'</p></div></div>'+entries.map(entry=>{
     const status=searchableCommentStatus(entry),reviewable=eligibleSearchComment(entry),url=entry.sponsorUrl?safeSponsorUrl(entry.sponsorUrl):null
     return '<div class="report"><div class="reportTitle"><strong>'+e(entry.name)+' @'+e(entry.username)+'</strong><span>'+e(status)+'</span></div><small>'+e(Number.isFinite(entry.created)?stamp(entry.created):'Invalid date')+'</small><pre>'+e(entry.message)+'</pre>'+(entry.sponsorUrl?'<p>Proposed sponsor destination: '+(url?'<a href="'+e(url)+'" rel="noopener noreferrer nofollow" target="_blank">'+e(url)+'</a>':'Invalid destination')+'</p>':'')+(!reviewable?'<p>This comment is not eligible for public search (text, identity, media or sponsored destination does not meet the requirements).</p>':'')+
     '<form method="post" action="'+pagePath+'"><input type="hidden" name="id" value="'+e(post.id)+'"><input type="hidden" name="ref" value="'+e(commentReference(entry.receipt))+'"><input type="hidden" name="version" value="'+e(searchVersion(entry))+'"><input type="hidden" name="view" value="'+e(view)+'">'+(reviewable&&!isApprovedSearchComment(entry)?'<label><input type="checkbox" name="reviewed" value="yes"> I reviewed the actual text, public identity and any sponsored destination. It is useful, relevant, truthful, appropriate for all ages, and does not disclose private information or violate content or link policies.</label>':'')+'<div class="actions">'+(reviewable&&!isApprovedSearchComment(entry)?'<button class="restore" name="action" value="approve">Approve public search</button>':'')+'<button class="hide" name="action" value="reject">'+(isApprovedSearchComment(entry)?'Remove from public search':'Reject public search')+'</button></div><small>Approval only publishes the reviewed text and eligible sponsored link on a guest-safe original post. Rejection does not remove paid comments from the adult conversation; use its moderation controls if removal is required.</small></form></div>'
    }).join('')+'</article>'
   }))
   listRows.push(...chunk.filter(Boolean))
  }
  const next=page?.hasMore&&page.cursor?'<p><a href="'+pagePath+'?view='+view+'&amp;cursor='+encodeURIComponent(page.cursor)+'">Next storage page →</a></p>':''
  const filtered=id?'&amp;id='+encodeURIComponent(id):''
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Comment search review · Aempy</title><link rel="stylesheet" href="/gallery/moderation.css"></head><body><main><nav class="adminNav"><a href="/dashboard">← Studio dashboard</a><a href="/studio/post-reports">Post moderation</a><a href="/studio/saved-collections">Collection moderation</a></nav><h1>Public comment search review</h1><p>Review only comments explicitly shared for public search by their authors after confirmed live payment. Check relevance, originality, truthful promotion, age suitability, privacy and any sponsor destination. Never approve solely because a comment is paid. Do not open suspicious destinations. Edits and withdrawals invalidate approval.</p><nav class="filters"><a href="'+pagePath+'?view=pending'+filtered+'"'+(view==='pending'?' aria-current="page"':'')+'>Pending</a><a href="'+pagePath+'?view=all'+filtered+'"'+(view==='all'?' aria-current="page"':'')+'>All opted-in comments</a>'+(id?'<a href="'+pagePath+'">All posts</a>':'')+'</nav>'+(listRows.join('')||'<div class="case">No matching comments on this page.</div>')+next+'</main></body></html>',{headers})
 }catch{return new Response('Unable to load comment search review. Try again.',{status:503,headers})}
}
export async function POST(req:Request){
 if(!await hasStudioSession()||req.headers.get('origin')!==new URL(req.url).origin)return new Response('Unauthorized',{status:403,headers})
 if(Number(req.headers.get('content-length'))>12000)return new Response('Request too large',{status:413,headers})
 try{
  const form=await req.formData(),id=String(form.get('id')||''),ref=String(form.get('ref')||''),version=String(form.get('version')||''),action=String(form.get('action')||'')
  if(!/^[0-9a-f]{64}$/.test(ref)||!/^[0-9a-f]{64}$/.test(version)||!['approve','reject'].includes(action)||action==='approve'&&form.get('reviewed')!=='yes')return new Response('Invalid review request.',{status:400,headers})
  const post=(await visiblePosts()).find(post=>post.id===id),key=post?searchThreadKey(post):null
  if(!key)return new Response('Post unavailable.',{status:404,headers})
  // Update the same CAS-protected thread. Do not permit approval after consent
  // withdrawal or after any changes to the exact comment reviewed.
  await update(key,thread=>{
   const entry=thread.entries.find(entry=>commentReference(entry.receipt)===ref)
   if(!entry||entry.searchConsent!==true||entry.live!==true||searchVersion(entry)!==version||action==='approve'&&!eligibleSearchComment(entry))throw new ReviewError('Comment changed, was withdrawn, or is ineligible. Refresh review.')
   entry.searchReview={at:Date.now(),version,status:action==='approve'?'approved':'rejected'}
  })
  const view=form.get('view')==='all'?'all':'pending'
  return new Response(null,{status:303,headers:{...headers,Location:pagePath+'?view='+view+'&id='+encodeURIComponent(id)}})
 }catch(error){return new Response(error instanceof ReviewError?error.message:'Could not update comment review.',{status:error instanceof ReviewError?409:503,headers})}
}
