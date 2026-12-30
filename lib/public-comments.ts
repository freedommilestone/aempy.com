import {get} from '@/lib/private-storage'
import {contentAllowed} from './age'
import {curatedPosts,type PublicPost} from './gallery-posts'
import {htmlEscape as e,canonical} from './gallery-seo'
import {editorialId} from './post-moderation'
import {isApprovedSearchComment,type SearchEntry} from './comment-search-policy'
import {safeSponsorUrl} from './sponsor-url'
const curatedIds=new Set(curatedPosts.map(p=>p.id))
export function searchThreadKey(post:Pick<PublicPost,'id'|'created'|'art'>){
 if(post.id===editorialId)return editorialId
 // A duplicate curated video ID must not inherit a different post's approved thread.
 if(curatedIds.has(post.id))return post.art?post.id:null
 return /^[\w-]{11}$/.test(post.id)&&Number.isSafeInteger(post.created)&&post.created>0?post.id+'-'+post.created:null
}
export async function approvedSearchComments(post:Pick<PublicPost,'id'|'created'|'art'|'ageSuitable'>,editorial=false){
 if(!editorial&&!contentAllowed(post,'guest'))return []
 const key=searchThreadKey(post)
 if(!key)return []
 try{
  const blob=await get('comments/'+key+'.json',{access:'private',useCache:false})
  const data=blob?.stream?await new Response(blob.stream).json():null
  if(!Array.isArray(data?.entries))return []
  const unique=new Set<string>(),entries:SearchEntry[]=[]
  for(const entry of data.entries.filter(isApprovedSearchComment).sort((a:SearchEntry,b:SearchEntry)=>b.created!-a.created!)){
   // Spam repetition is not useful indexable content, even if previously reviewed.
   const normalized=entry.message!.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,' ').trim()
   if(unique.has(normalized))continue
   unique.add(normalized);entries.push(entry)
   if(entries.length===12)break
  }
  return entries.map(entry=>({name:entry.name!,username:entry.username!,profileId:entry.profileId!,message:entry.message!,created:entry.created!,sponsorUrl:entry.sponsorUrl,sponsorId:entry.sponsorId}))
 }catch{return []}
}
type PublicComment=Awaited<ReturnType<typeof approvedSearchComments>>[number]
export function publicCommentHtml(postId:string,postPath:string,entries:PublicComment[]){
 if(!entries.length)return ''
 return '<div class="publicSearchComments" id="publicSearchComments" role="region" aria-labelledby="publicSearchCommentsTitle"><div class="publicSearchCommentsHeading"><h2 id="publicSearchCommentsTitle">Community insights</h2><p>Comments shared for discovery and reviewed by Aempy. Visible to eligible signed-in adults.</p></div><div class="publicSearchCommentList">'+entries.map(entry=>{
  const date=new Date(entry.created).toISOString()
  const sponsor=entry.sponsorId&&/^[a-f0-9]{32}$/.test(entry.sponsorId)?safeSponsorUrl(entry.sponsorUrl):null
  const sponsorLink=sponsor?'<a class="publicSearchSponsor" href="'+e(sponsor)+'" target="_blank" rel="sponsored ugc nofollow noopener noreferrer" data-sponsor-post="'+e(postId)+'" data-sponsor-id="'+e(entry.sponsorId)+'">Sponsored link · '+e(new URL(sponsor).hostname)+' ↗</a>':''
  return '<div class="publicSearchComment"><div class="publicSearchCommentBy"><a href="/profile/'+e(entry.profileId)+'"><strong>'+e(entry.name)+'</strong> <span>@'+e(entry.username)+'</span></a><time datetime="'+e(date)+'">'+e(date.slice(0,10))+'</time></div><p>'+e(entry.message)+'</p>'+sponsorLink+'</div>'
 }).join('')+'</div><p class="publicSearchCommentHelp"><a href="/help?topic=content&amp;location='+encodeURIComponent(canonical(postPath))+'#contact">Report a public comment</a></p></div>'
}
