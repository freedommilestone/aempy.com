import {hasStudioSession} from '../../../lib/studio-auth'
import {adminPage,privateHeaders,redirectAdmin} from '../../../lib/admin-pages'
import {htmlEscape as e} from '../../../lib/gallery-seo'
import {readRound,nextRound,roundOffset,validRound,rules,lotSummaries,reviewAuctionBid,finalizeAuction,roundDate,allocate} from '../../../lib/placement-auctions'
export const dynamic='force-dynamic'
const usd=(c:number)=>'$'+(c/100).toFixed(2)
export async function GET(req:Request){
 if(!await hasStudioSession())return redirectAdmin()
 try{
  const p=new URL(req.url).searchParams,current=nextRound(),id=p.get('round')||current
  if(!validRound(id)||id>current)return adminPage('Invalid round','<h1>Invalid auction round</h1><a href="/admin/auctions">Current round</a>',400)
  const {round}=await readRound(id),closed=roundDate(id)<=Date.now(),config=rules(id),result=round.final?.allocations||null
  const summary=lotSummaries(round).map(l=>'<article class="metric"><p>'+e(l.lot==='game'?'Games':'Entertainment')+'</p><strong>'+l.approved+' / '+l.slots+'</strong><small>Approved offers · '+l.pending+' pending · '+usd(l.reserve)+' reserve</small></article>').join('')
  const cards=round.bids.filter(b=>b.review!=='withdrawn').sort((a,b)=>Number(b.review==='pending')-Number(a.review==='pending')||a.submittedAt-b.submittedAt).map(b=>{
   const d=b.creative,outcome=result?.find(r=>r.bidId===b.id)
   return '<article class="case" id="case-'+e(b.id)+'"><span class="badge">'+e(b.lot)+' · '+e(b.review)+'</span><h2>'+e(d.title)+'</h2><p>'+e(d.sponsor)+' · '+e(d.pitch)+'</p><p>Destination: '+e(d.url)+'</p><p>Private maximum '+usd(b.maxCents)+' · Version '+b.version+'</p><small>Offer '+e(b.id)+'</small>'+(outcome?'<p>Provisional rank '+outcome.rank+' · Clearing price '+usd(outcome.priceCents)+'</p>':result?'<p>Not allocated</p>':'')+(!closed&&!round.final&&b.review==='pending'?'<form method="post" action="/admin/auctions"><input type="hidden" name="round" value="'+e(id)+'"><input type="hidden" name="bid" value="'+e(b.id)+'"><input type="hidden" name="version" value="'+b.version+'"><label>Decision note<textarea name="note" required maxlength="1000"></textarea></label><label><input type="checkbox" name="confirmed" value="yes" required> I reviewed the actual creative, destination, rights and sponsorship disclosure.</label><div class="actions"><button name="action" value="approved">Approve offer</button><button name="action" value="rejected">Reject offer</button></div></form>':b.note?'<p>Review note: '+e(b.note)+'</p>':'')+'</article>'
  }).join('')||'<p>No submitted offers in this round.</p>'
  const final=closed&&!round.final?'<section><h2>Finalize preview</h2><p>'+allocate(round.bids).length+' provisional allocations from reviewed offers. Pending offers will not qualify. Finalization locks results; it never collects payment or activates placements.</p><form method="post" action="/admin/auctions"><input type="hidden" name="round" value="'+e(id)+'"><input type="hidden" name="revision" value="'+round.revision+'"><label>Finalization note<textarea name="note" maxlength="1000" required></textarea></label><label><input type="checkbox" name="confirmed" value="yes" required> Confirm finalization of nonbinding results only.</label><div class="actions"><button name="action" value="finalize">Finalize preview</button></div></form></section>':round.final?'<p>Preview finalized '+e(new Date(round.final.at).toISOString())+' · '+e(round.final.note)+'</p>':''
  return adminPage('Placement auctions','<a href="/admin">← Operations dashboard</a><h1>Placement auctions</h1><p>Private bid review and provisional weekly winner selection. No payment or ad delivery is enabled.</p><div class="actions"><a href="/admin/auctions">Current round</a>'+[-1,-2,-3].map(n=>'<a href="/admin/auctions?round='+roundOffset(current,n)+'">'+roundOffset(current,n)+'</a>').join('')+'</div><p>Closes '+e(new Date(config.closesAt).toISOString())+' · '+(closed?'Closed':'Accepting nonbinding offers')+'</p><div class="summary">'+summary+'</div>'+final+'<section><h2>Submitted offers</h2>'+cards+'</section>')
 }catch{return adminPage('Auction unavailable','<h1>Could not load auctions</h1><a href="/admin">Return to dashboard</a>',503)}
}
export async function POST(req:Request){
 if(!await hasStudioSession()||req.headers.get('origin')!==new URL(req.url).origin)return new Response('Unauthorized',{status:403,headers:privateHeaders})
 if(Number(req.headers.get('content-length'))>6000)return new Response('Too large',{status:413,headers:privateHeaders})
 try{
  const f=await req.formData(),id=String(f.get('round')||''),action=String(f.get('action')||''),note=String(f.get('note')||'')
  if(f.get('confirmed')!=='yes')return adminPage('Review required','<h1>Confirm your review</h1><a href="/admin/auctions">Return</a>',400)
  const r=action==='finalize'?await finalizeAuction(id,Number(f.get('revision')),note):await reviewAuctionBid(id,String(f.get('bid')||''),Number(f.get('version')),action,note)
  if(r.error)return adminPage('Auction not updated','<h1>'+e(r.error)+'</h1><a href="/admin/auctions">Return to auctions</a>',r.status)
  return new Response(null,{status:303,headers:{...privateHeaders,Location:'/admin/auctions?round='+id}})
 }catch{return adminPage('Auction unavailable','<h1>Could not save decision</h1><a href="/admin/auctions">Return</a>',503)}
}
