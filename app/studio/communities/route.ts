import {hasStudioSession} from '../../../lib/studio-auth'
import {readCommunities,moderateCommunity} from '../../../lib/communities'
import {htmlEscape as e} from '../../../lib/gallery-seo'
export const dynamic='force-dynamic'
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex,nofollow','Referrer-Policy':'no-referrer'}
const form=(slug:string,version:number,action:string,label:string,target='')=>'<form method="post" action="/studio/communities"><input type="hidden" name="slug" value="'+e(slug)+'"><input type="hidden" name="version" value="'+e(version)+'"><input type="hidden" name="target" value="'+e(target)+'"><button name="action" value="'+e(action)+'">'+e(label)+'</button></form>'
export async function GET(){
 if(!await hasStudioSession())return new Response(null,{status:303,headers:{...headers,Location:'/login'}})
 try{
  const {state}=await readCommunities()
  const cards=[...state.communities].sort((a,b)=>Number(b.reports.some(r=>!r.resolved))-Number(a.reports.some(r=>!r.resolved))||Number(b.review==='pending')-Number(a.review==='pending')||b.updated-a.updated).map(c=>{
   const reports=c.reports.filter(r=>!r.resolved).map(r=>{
    const p=r.postId?c.posts.find(p=>p.id===r.postId):null
    const d=r.playDateId?(c.playDates||[]).find(d=>d.id===r.playDateId):null
    return '<div class="report"><strong>'+e(r.reason)+' · '+(d?'Play date':p?'Discussion':'Community')+'</strong><p>Received '+e(new Date(r.created).toISOString())+'</p>'+(d?'<p>'+e(d.name)+' · '+e(new Date(d.start).toISOString())+' · '+(d.hidden?'Hidden':d.cancelled?'Cancelled':'Visible to party members')+'</p>'+(!d.hidden?form(c.slug,d.updated,'hidePlayDate','Hide reported play date',d.id):''):'')+(p?'<p>'+e(p.title)+' · '+(p.hidden?'Removed':'Visible to members')+'</p><details><summary>Review reported text privately</summary><pre>'+e(p.body)+'</pre></details>'+(!p.hidden?form(c.slug,c.updated,'hidePost','Hide reported discussion',p.id):''):'')+form(c.slug,c.updated,'resolve','Resolve report',r.id)+'</div>'
   }).join('')
   return '<article class="case" id="case-'+e(c.slug)+'"><h2>'+e(c.name)+'</h2><p>'+e(c.slug)+' · '+e(c.category)+' · '+e(c.mode)+' · '+e(c.review)+(c.archived?' · Archived':'')+'</p><p>Creator: '+e(c.owner.name)+' (@'+e(c.owner.username)+')</p><p>'+e(c.description)+'</p><h3>Rules</h3><pre>'+e(c.rules)+'</pre><p>'+c.members.length+' members · '+c.posts.filter(p=>!p.hidden).length+' member posts</p><p>Approve only the public listing details after checking age appropriateness, impersonation, rights and safety. Member discussions remain restricted to members.</p><div class="actions">'+(c.review==='hidden'?form(c.slug,c.updated,'restore','Restore to pending review'):(!c.archived?form(c.slug,c.updated,'approve','Approve public listing'):'')+form(c.slug,c.updated,'hide','Hide community'))+'</div><h3>Open reports</h3>'+(reports||'<p>No open reports.</p>')+'</article>'
  }).join('')||'<article class="case"><h2>No communities yet</h2><p>New spaces and reports will appear here.</p></article>'
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Community moderation | Aempy</title><link rel="stylesheet" href="/gallery/moderation.css"></head><body><main><nav class="adminNav"><a href="/admin">← Admin dashboard</a><a href="/studio/post-reports">Post moderation</a><a href="/studio/support">Support inbox</a></nav><h1>Community moderation</h1><p>Review public listing metadata and member reports. Prioritize urgent safety issues. Never reproduce or download sensitive or illegal evidence. Approving a listing never approves or indexes private member posts.</p>'+cards+'</main></body></html>',{headers})
 }catch{return new Response('Community moderation temporarily unavailable.',{status:503,headers})}
}
export async function POST(req:Request){
 if(!await hasStudioSession()||req.headers.get('origin')!==new URL(req.url).origin)return new Response('Unauthorized',{status:403,headers})
 if(Number(req.headers.get('content-length'))>12000)return new Response('Request too large',{status:413,headers})
 try{
  const f=await req.formData()
  const r=await moderateCommunity(String(f.get('slug')||''),String(f.get('action')||''),String(f.get('target')||''),Number(f.get('version')))
  if(r.status!==200)return new Response('Could not update. Reload and review the current listing.',{status:r.status,headers})
  return new Response(null,{status:303,headers:{...headers,Location:'/studio/communities'}})
 }catch{return new Response('Could not save moderation decision.',{status:503,headers})}
}
