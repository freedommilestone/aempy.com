import {hasStudioSession} from '../../../lib/studio-auth'
import {readTickets,setTicketStatus,supportTopics} from '../../../lib/support'

export const dynamic='force-dynamic'
const esc=(s:unknown)=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}
export async function GET(){
 if(!await hasStudioSession())return new Response(null,{status:303,headers:{Location:'/login','Cache-Control':'no-store'}})
 try{
  const {tickets}=await readTickets()
  const rows=[...tickets].sort((a,b)=>Number(b.status==='new'&&b.topic==='intimate')-Number(a.status==='new'&&a.topic==='intimate')||Number(b.status==='new')-Number(a.status==='new')||b.created-a.created)
  const cards=rows.map(t=>`<article class="ticket" id="case-${esc(t.id)}"><div class="ticketHead"><strong>${esc(supportTopics[t.topic]||t.topic)}</strong><span>${esc(t.status)}</span></div>
  <small>Received ${esc(new Date(t.created).toISOString())} · Reference ${esc(t.id)}</small><p>${esc(t.name||'No name provided')} · ${esc(t.email)}</p>
  ${t.location?`<p>Content link: <a href="${esc(t.location)}" rel="noopener noreferrer">${esc(t.location)}</a></p>`:''}
  ${t.attested?'<p>Requester affirmed their authority and good-faith belief of nonconsensual publication.</p>':''}
  <pre>${esc(t.details)}</pre>
  <form method="post" action="/studio/support"><input type="hidden" name="id" value="${esc(t.id)}"><label>Review status <select name="status">${['new','reviewing','resolved','closed'].map(s=>`<option value="${s}" ${s===t.status?'selected':''}>${s}</option>`).join('')}</select></label><button>Save status</button></form></article>`).join('')||'<p>No support requests.</p>'
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Private support inbox · Aempy</title><style>
  body{background:#10171c;color:#eef2f6;font:15px/1.6 system-ui,sans-serif;margin:0}main{max-width:900px;margin:auto;padding:24px 16px 60px}a{color:#d5ff64;overflow-wrap:anywhere}h1{font-size:30px;margin:12px 0}small{color:#a6b7c3;overflow-wrap:anywhere}p{overflow-wrap:anywhere}.ticket{background:#182229;border:1px solid #35434b;border-radius:12px;margin:15px 0;padding:16px}.ticketHead{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.ticketHead span{border:1px solid #56654c;border-radius:5px;color:#d5ff64;padding:2px 7px}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere;color:#e4eaf0;background:#10171c;padding:12px;border-radius:8px}form{display:flex;align-items:center;gap:10px;flex-wrap:wrap}select,button{font:inherit;padding:7px 9px;border:1px solid #51606b;border-radius:7px;background:#222e36;color:#f2f6f8}button{cursor:pointer;color:#10170a;background:#d5ff64}
  </style><main><a href="/admin">← Admin dashboard</a><p><a href="/studio/post-reports">Post moderation queue →</a></p><h1>Private support inbox</h1><p>Review new requests promptly, especially urgent safety or removal reports. Reply using the contact email provided. Mark a case resolved only after taking the appropriate action; changing status does not itself remove content or send an email.</p><p>${tickets.filter(t=>t.status==='new').length} new · ${tickets.length} total</p>${cards}</main></html>`,{headers})
 }catch{return new Response('Unable to load support inbox. Try again.',{status:503,headers})}
}
export async function POST(req:Request){
 if(!await hasStudioSession()||req.headers.get('origin')!==new URL(req.url).origin)return new Response('Unauthorized',{status:403,headers})
 try{
  const form=await req.formData()
  if(!await setTicketStatus(String(form.get('id')||''),String(form.get('status')||'')))return new Response('Invalid request',{status:400,headers})
  return new Response(null,{status:303,headers:{Location:'/studio/support','Cache-Control':'no-store'}})
 }catch{return new Response('Could not update status',{status:503,headers})}
}
