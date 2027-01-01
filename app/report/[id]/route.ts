import {apiRateGuard} from '../../../lib/security-rate-limit'
import {cookies} from 'next/headers'
import {randomUUID} from 'node:crypto'
import {reportReasons,parseReport,readModerationPosts,readVisibility,hiddenPost,submitPostReport,validPostId,type ModerationPost} from '../../../lib/post-moderation'
import {htmlEscape as e} from '../../../lib/gallery-seo'
export const dynamic='force-dynamic'
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'}
const copyright=(path:string)=>'/help?'+new URLSearchParams({topic:'copyright',location:'https://www.aempy.com'+path})+'#contact'
const help=(path:string)=>'/help?'+new URLSearchParams({topic:'content',location:'https://www.aempy.com'+path})+'#contact'
function html(post:ModerationPost|null,hidden:boolean,options:{error?:string;reason?:string;details?:string;reference?:string;duplicate?:boolean;status?:number}={}){
 const target=post?.path||'/'
 const content=options.reference?'<section class="reportCard reportComplete"><span class="reportCheck">✓</span><h1>Report received</h1><p>Your report is private and has been sent to Aempy for review. Reporting a post does not automatically remove it.</p><p>Reference <code>'+e(options.reference)+'</code></p>'+(options.duplicate?'<p>This is your existing report for the same reason today.</p>':'')+'<a class="reportPrimary" href="'+e(hidden?'/':target)+'">Return to '+(hidden?'Home':'post')+' →</a></section>':post?'<h1>Report post<span>.</span></h1><p class="reportIntro">Tell us what happened. Our moderation team will review your report. No account is required and your report is not public.</p><section class="reportCard"><div class="reportSubject"><small>REPORTING</small><strong>'+e(hidden?'Previously listed post':post.title)+'</strong>'+(hidden?'':'<span>'+e(post.channel)+'</span>')+'</div><form method="post" action="/report/'+e(post.id)+'"><fieldset><legend>Why are you reporting this post?</legend>'+Object.entries(reportReasons).map(([key,label])=>'<label class="reportReason"><input type="radio" name="reason" value="'+key+'" required '+(options.reason===key?'checked':'')+'><span>'+e(label)+'</span></label>').join('')+'</fieldset><label for="reportDetails">Additional details <small>(optional except Other)</small></label><textarea id="reportDetails" name="details" maxlength="2000" rows="5" placeholder="Describe the concern, relevant timestamp or source URL. Do not include private information or upload sensitive media.">'+e(options.details||'')+'</textarea><div class="reportTrap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div><p class="reportHint">For a formal copyright or takedown request, use <a href="'+e(copyright(target))+'">Copyright concern</a> so you can provide contact information and identify the original work. For serious, immediate danger, contact local emergency services.</p>'+(options.error?'<p class="reportError" role="alert">'+e(options.error)+'</p>':'')+'<button class="reportPrimary" type="submit">Submit report →</button></form></section>':'<section class="reportCard"><h1>Post unavailable</h1><p>'+e(options.error||'This post could not be found.')+'</p><a href="/help#contact">Contact Help &amp; Safety</a></section>'
 return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Report post | Aempy</title><link rel="stylesheet" href="/gallery/report.css"></head><body><header class="reportHeader"><a href="/" aria-label="Aempy home">aempy<span>.</span></a><a href="/help">Help &amp; Safety</a></header><main><a class="reportBack" href="'+e(post&&!hidden?target:'/')+'">← Back to '+(post&&!hidden?'post':'Home')+'</a>'+content+'<p class="reportFooter">Need help with a comment, payment, copyright claim or removal request? <a href="'+e(post?help(target):'/help#contact')+'">Contact Aempy privately</a> · <a href="/community-guidelines">Community guidelines</a> · <a href="/privacy">Privacy</a></p></main></body></html>',{status:options.status||200,headers})
}
async function lookup(id:string){
 if(!validPostId(id))return null
 const post=(await readModerationPosts()).find(p=>p.id===id)
 if(!post)return null
 return {post,hidden:hiddenPost(id,post.legacyReports,await readVisibility())}
}
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 try{const {id}=await params;const found=await lookup(id);return found?html(found.post,found.hidden):html(null,true,{status:404})}
 catch{return html(null,true,{status:503,error:'Reporting is temporarily unavailable. Use Help & Safety to submit your concern.'})}
}
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 if(req.headers.get('origin')!==new URL(req.url).origin||!req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return html(null,true,{status:403,error:'Invalid request. Open the report page again.'})
 if(Number(req.headers.get('content-length'))>16000)return html(null,true,{status:413,error:'Report details are too long.'})
 const rate=await apiRateGuard(req,'report-api');if(rate){
  const page=html(null,true,{status:rate.status,error:rate.status===429?'Report limit reached. Try again shortly or use Help & Safety.':'Reporting is temporarily unavailable. Use Help & Safety to submit your concern.'})
  const retry=rate.headers.get('retry-after');if(retry)page.headers.set('Retry-After',retry)
  return page
 }
 try{
  const {id}=await params;const found=await lookup(id)
  if(!found)return html(null,true,{status:404})
  const form=new URLSearchParams(await req.text())
  if(form.toString().length>16000)return html(found.post,found.hidden,{status:413,error:'Report details are too long.'})
  const reason=form.get('reason'),details=form.get('details')||'',input=parseReport(reason,details,form.get('website'))
  if(!input)return html(found.post,found.hidden,{status:400,error:'Choose a reason. For Other, describe the concern in at least 10 characters.',reason:reason||'',details:details.slice(0,2000)})
  const jar=await cookies()
  const previous=jar.get('aempy_reporter')?.value
  const key=previous&&/^[a-f0-9-]{36}$/.test(previous)?previous:randomUUID()
  jar.set('aempy_reporter',key,{httpOnly:true,secure:new URL(req.url).protocol==='https:',sameSite:'lax',path:'/report',maxAge:31536000})
  const ip=(req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')||'').split(',')[0].trim().slice(0,100)
  const result=await submitPostReport(id,input,key,ip)
  if(result.status===201||result.status===200)return html(found.post,found.hidden,{status:result.status,reference:result.id,duplicate:result.duplicate})
  return html(found.post,found.hidden,{status:result.status,error:result.status===429?'Report limit reached. If the issue is urgent, use Help & Safety.':'Could not save your report. Try again or use Help & Safety.',reason:input.reason,details:input.details})
 }catch{return html(null,true,{status:503,error:'Could not confirm your report. Try again or use Help & Safety.'})}
}
