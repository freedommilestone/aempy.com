import {hasStudioSession} from '../../../lib/studio-auth'
import {readAdReviews,decideAdReview} from '../../../lib/advertiser-campaigns'
import {adminPage,privateHeaders,redirectAdmin} from '../../../lib/admin-pages'
import {htmlEscape as e} from '../../../lib/gallery-seo'
export const dynamic='force-dynamic'
export async function GET(req:Request){
 if(!await hasStudioSession())return redirectAdmin()
 try{
  const p=new URL(req.url).searchParams,all=p.get('view')==='all',id=p.get('request'),offset=Math.max(0,Math.min(5000,Number(p.get('offset'))||0)),{rows}=await readAdReviews()
  const list=rows.filter(r=>r.status!=='withdrawn'&&(id?r.id===id:all||r.status==='pending')).sort((a,b)=>a.created-b.created)
  const cards=list.slice(offset,offset+30).map(r=>{
   const d=r.draft
   return '<article class="case"><span class="badge">'+e(r.status)+' · '+e(d.kind)+'</span><h2>'+e(d.title)+'</h2><p>'+e(d.sponsor)+' · '+e(d.pitch)+'</p><p>Destination: '+e(d.url)+'</p><p>'+e(d.quantity?d.quantity+' planned impressions':'No priced package')+' · Submitted '+e(new Date(r.created).toISOString())+'</p><small>Reference '+e(r.id)+' · Draft version '+e(d.version)+'</small>'+(r.status==='pending'?'<form method="post" action="/admin/ads"><input type="hidden" name="id" value="'+e(r.id)+'"><input type="hidden" name="version" value="'+r.version+'"><label>Decision note (shared with advertiser)<textarea name="note" maxlength="1000" required></textarea></label><label><input type="checkbox" name="confirmed" value="yes" required> I reviewed the actual creative, destination, rights and disclosure.</label><div class="actions"><button name="status" value="approved">Approve draft</button><button name="status" value="rejected">Request changes</button></div></form>':'<p>Decision: '+e(r.note)+'</p>')+'</article>'
  }).join('')||'<p>No matching submitted campaigns.</p>'
  return adminPage('Advertiser reviews','<a href="/admin">← Operations dashboard</a><h1>Advertiser reviews</h1><p><a href="/admin/auctions">Review placement auctions →</a></p><p>Only campaigns explicitly submitted by advertisers appear here. Approval does not publish an ad or collect payment. Verify the content, destination, disclosures and rights before approving.</p><div class="actions"><a href="/admin/ads">Pending</a><a href="/admin/ads?view=all">All reviews</a></div><p>'+list.length+' matching reviews</p>'+cards+(offset+30<list.length?'<a href="/admin/ads?view='+(all?'all':'pending')+'&amp;offset='+(offset+30)+'">Next page →</a>':''))
 }catch{return adminPage('Advertiser reviews','<h1>Review queue unavailable</h1><a href="/admin">Return to dashboard</a>',503)}
}
export async function POST(req:Request){
 if(!await hasStudioSession()||req.headers.get('origin')!==new URL(req.url).origin)return new Response('Unauthorized',{status:403,headers:privateHeaders})
 if(Number(req.headers.get('content-length'))>6000)return new Response('Request too large',{status:413,headers:privateHeaders})
 try{
  const f=await req.formData()
  if(f.get('confirmed')!=='yes')return adminPage('Review required','<h1>Confirm you reviewed the ad</h1><a href="/admin/ads">Return to queue</a>',400)
  const result=await decideAdReview(String(f.get('id')||''),Number(f.get('version')),String(f.get('status')||''),String(f.get('note')||''))
  if(result.error)return adminPage('Review not saved','<h1>'+e(result.error)+'</h1><a href="/admin/ads">Return to queue</a>',result.status)
  return new Response(null,{status:303,headers:{...privateHeaders,Location:'/admin/ads'}})
 }catch{return adminPage('Review unavailable','<h1>Could not save review</h1><a href="/admin/ads">Return to queue</a>',503)}
}
