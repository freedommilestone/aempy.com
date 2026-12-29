import {hasStudioSession} from '../../../lib/studio-auth'
import {readSavedCollections,moderateSavedCollection,collectionPosts,meaningfulSavedCollection} from '../../../lib/saved-collections'
import {readPublicCatalog,postPath} from '../../../lib/gallery-posts'
import {htmlEscape as e} from '../../../lib/gallery-seo'
export const dynamic='force-dynamic'
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex,nofollow','Referrer-Policy':'no-referrer'}
const form=(id:string,version:number,action:string,label:string)=>'<form method="post" action="/studio/saved-collections"><input type="hidden" name="id" value="'+e(id)+'"><input type="hidden" name="version" value="'+e(version)+'"><button name="action" value="'+e(action)+'">'+e(label)+'</button></form>'
export async function GET(){
 if(!await hasStudioSession())return new Response(null,{status:303,headers:{...headers,Location:'/login'}})
 try{
  const [{state},catalog]=await Promise.all([readSavedCollections(),readPublicCatalog()])
  if(!catalog.available)return new Response('Post catalog temporarily unavailable.',{status:503,headers})
  const cards=state.collections.filter(c=>c.status!=='private').sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||b.updated-a.updated).map(c=>{
   const posts=collectionPosts(c,catalog.posts,'guest'),allowed=meaningfulSavedCollection(posts)&&posts.length===c.entries.length
   return '<article class="case"><h2>'+e(c.name)+'</h2><p>'+e(c.description)+'</p><p>Status: '+e(c.status)+' · '+posts.length+' of '+c.entries.length+' eligible public posts.</p><ul>'+posts.map(p=>'<li><a href="'+e(postPath(p))+'">'+e(p.title)+'</a> · '+e(p.channelLabel||p.channel)+'</li>').join('')+'</ul><div class="actions">'+(c.status==='pending'&&allowed?form(c.id,c.updated,'approve','Approve public collection'):'')+(c.status!=='hidden'?form(c.id,c.updated,'hide','Restrict collection'):form(c.id,c.updated,'restore','Restore to private'))+'</div></article>'
  }).join('')||'<article class="case"><h2>No public collection submissions</h2><p>Private collections are not listed here.</p></article>'
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Saved collection moderation | Aempy</title><link rel="stylesheet" href="/gallery/moderation.css"></head><body><main><nav class="adminNav"><a href="/dashboard">← Studio dashboard</a><a href="/studio/post-reports">Post moderation</a><a href="/studio/communities">Community moderation</a></nav><h1>Saved collection moderation</h1><p>Only opted-in submissions appear here. Review title, description, topic relevance, rights and age appropriateness. Reject spam, misleading listings or link schemes; approval is not a search-ranking guarantee.</p>'+cards+'</main></body></html>',{headers})
 }catch{return new Response('Collection moderation temporarily unavailable.',{status:503,headers})}
}
export async function POST(req:Request){
 if(!await hasStudioSession()||req.headers.get('origin')!==new URL(req.url).origin)return new Response('Unauthorized',{status:403,headers})
 if(Number(req.headers.get('content-length'))>12000)return new Response('Request too large',{status:413,headers})
 try{
  const f=await req.formData(),r=await moderateSavedCollection(String(f.get('id')||''),Number(f.get('version')),String(f.get('action')||''))
  if(r.status!==200)return new Response('Could not update. Reload and review current collection.',{status:r.status,headers})
  return new Response(null,{status:303,headers:{...headers,Location:'/studio/saved-collections'}})
 }catch{return new Response('Could not save moderation decision.',{status:503,headers})}
}
