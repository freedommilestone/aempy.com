import {hasStudioSession} from '../../../lib/studio-auth'
import {hiddenPost,readModeration,readModerationPosts,reportReasons,reviewReportedPost,urgentReport,type Report,type ModerationPost} from '../../../lib/post-moderation'
import {htmlEscape as e} from '../../../lib/gallery-seo'
export const dynamic='force-dynamic'
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'}
const stamp=(t:number)=>new Date(t).toISOString().replace('T',' ').slice(0,16)+' UTC'
const pending=(r:Report)=>r.status==='new'||r.status==='reviewing'
export async function GET(req:Request){
 if(!await hasStudioSession())return new Response(null,{status:303,headers:{...headers,Location:'/login'}})
 try{
  const [{state},posts]=await Promise.all([readModeration(),readModerationPosts()])
  const ids=new Set([...state.reports.map(r=>r.postId),...posts.map(p=>p.id),...Object.keys(state.decisions)])
  const groups=[...ids].map(id=>{
   const post=posts.find(p=>p.id===id)
   const reports=state.reports.filter(r=>r.postId===id)
   const decision=Object.hasOwn(state.decisions,id)?state.decisions[id]:undefined
   const hidden=hiddenPost(id,post?.legacyReports||0,state.decisions)
   const open=reports.filter(pending),urgent=open.some(r=>urgentReport(r.reason))
   const legacy=!!post?.legacyReports&&!decision?.history.length
   return {id,post,reports,decision,hidden,open,urgent,legacy,latest:Math.max(0,...reports.map(r=>r.created),decision?.history[0]?.at||0)}
  }).sort((a,b)=>Number(b.urgent)-Number(a.urgent)||Number(!!b.open.length||b.legacy)-Number(!!a.open.length||a.legacy)||b.latest-a.latest)
  const view=new URL(req.url).searchParams.get('view')||'open'
  const filtered=groups.filter(x=>view==='age'&&!!x.post?.ageVersion||view==='all'||view==='hidden'&&x.hidden||view==='closed'&&!x.open.length&&!x.legacy||!['all','hidden','closed','age'].includes(view)&&(x.open.length||x.legacy))
  const rows=filtered.map(({id,post,reports,decision,hidden,open,urgent,legacy})=>{
   const title=post?.title||reports[0]?.postTitle||'Removed post'
   const channel=post?.channel||reports[0]?.postChannel||'Unknown publisher'
   const link=(post&&!hidden?'<a href="'+e(post.path)+'" target="_blank" rel="noopener">Open public post ↗</a>':'')+(post&&!post.article?' &nbsp; <a href="https://www.youtube.com/watch?v='+e(id)+'" target="_blank" rel="noopener noreferrer">Open original YouTube source ↗</a>':'')
   const ageReview=post?.ageVersion?'<div class="report"><strong>Audience review: '+(decision?.ageReview?.audience==='teen'&&decision.ageReview.version===post.ageVersion?'Teen-appropriate (reviewed)':decision?.ageReview?.audience==='adult'?'Adults only':'Unreviewed / default restriction')+'</strong><p>Only mark teen-appropriate after reviewing the actual content. Edits invalidate approval. Use a moderation note to document the decision.</p></div>':''
   const linkReview=post?.externalUrl||post?.relatedUrl?'<p>External destination(s): '+e([post.externalUrl,post.relatedUrl].filter(Boolean).join(' · '))+'</p>':''
   const preview=linkReview+(post?.article&&post.description?'<details class="details"><summary>Read current article text privately</summary><pre>'+e(post.description)+'</pre></details>':'')
   const reportList=reports.map(r=>'<div class="report"><div class="reportTitle"><strong>'+e(reportReasons[r.reason]||r.reason)+'</strong><span>'+e(r.status)+'</span></div><small>'+e(stamp(r.created))+' · '+e(r.id)+'</small><pre>'+e(r.details||'No additional details provided.')+'</pre></div>').join('')
   const history=decision?.history.length?'<details class="details"><summary>Review history ('+decision.history.length+')</summary>'+decision.history.map(h=>'<div class="history"><strong>'+e(h.action)+'</strong> · '+e(stamp(h.at))+(h.note?'<p>'+e(h.note)+'</p>':'')+'</div>').join('')+'</details>':''
   return '<article class="case" id="case-'+e(id)+'"><div class="caseTop"><div><h2>'+e(title)+'</h2><p>'+e(channel)+' · '+e(id)+'</p></div><div class="badges">'+(urgent?'<span class="urgent">Priority review</span>':'')+'<span>'+e(!post?'Removed by publisher':hidden?'Hidden':'Visible')+'</span><span>'+open.length+' open</span></div></div><p>'+link+(post&&post.legacyReports?' · '+post.legacyReports+' legacy reports (no recorded reasons)':'')+'</p>' +preview+ageReview+reportList+history+'<form method="post" action="/studio/post-reports"><input type="hidden" name="id" value="'+e(id)+'"><input type="hidden" name="view" value="'+e(view)+'"><input type="hidden" name="ageVersion" value="'+e(post?.ageVersion||'')+'"><label>Private review note<textarea name="note" maxlength="1000" rows="2" placeholder="Reason for moderation decision (optional)"></textarea></label><div class="actions"><button name="action" value="reviewing">Mark reviewing</button><button name="action" value="dismiss">Dismiss reports</button>'+(post?.ageVersion?'<button name="action" value="age-teen" class="restore">Approve for teens</button><button name="action" value="age-adult">Restrict to adults</button>':'')+(post?(hidden?'<button name="action" value="restore" class="restore">Restore post</button>':'<button name="action" value="hide" class="hide">Hide post from Aempy</button>'):'')+'</div><small>Hide/restore changes Aempy visibility, not the original external video, and retains review history. Dismiss does not change visibility.</small></form></article>'
  }).join('')||'<div class="case"><h2>No matching reports</h2><p>New reports will appear here when submitted.</p></div>'
  const count=state.reports.filter(pending).length
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Post moderation · Aempy</title><link rel="stylesheet" href="/gallery/moderation.css"></head><body><main><nav class="adminNav"><a href="/admin">← Admin dashboard</a><a href="/studio/support">Support inbox</a><a href="/studio/game-submissions">Game submissions</a></nav><h1>Post moderation</h1><p>Review reports before deciding what to do. Prioritize child safety, credible threats and intimate-content concerns. Formal copyright and removal notices may also arrive in the private support inbox. Never reproduce or download illegal or sensitive evidence.</p><div class="stats"><span><strong>'+count+'</strong> open reports</span><span><strong>'+groups.filter(g=>g.urgent).length+'</strong> priority posts</span><span><strong>'+groups.filter(g=>g.hidden).length+'</strong> hidden posts</span></div><nav class="filters" aria-label="Review filters">'+[['open','Needs review'],['all','All posts'],['age','Audience review'],['hidden','Hidden posts'],['closed','Closed']].map(([v,l])=>'<a href="/studio/post-reports?view='+v+'" '+(v===view?'aria-current="page"':'')+'>'+l+'</a>').join('')+'</nav>'+rows+'</main></body></html>',{headers})
 }catch{return new Response('Unable to load moderation queue. Try again.',{status:503,headers})}
}
export async function POST(req:Request){
 if(!await hasStudioSession()||req.headers.get('origin')!==new URL(req.url).origin)return new Response('Unauthorized',{status:403,headers})
 if(Number(req.headers.get('content-length'))>12000)return new Response('Request too large',{status:413,headers})
 try{
  const form=await req.formData(),id=String(form.get('id')||''),action=String(form.get('action')||''),note=String(form.get('note')||''),view=String(form.get('view')||'open')
  if(!await reviewReportedPost(id,action,note,String(form.get('ageVersion')||'')))return new Response('Invalid moderation request.',{status:400,headers})
  return new Response(null,{status:303,headers:{...headers,Location:'/studio/post-reports?view='+(['open','all','hidden','closed','age'].includes(view)?view:'open')}})
 }catch{return new Response('Could not update moderation decision.',{status:503,headers})}
}
