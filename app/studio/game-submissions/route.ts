import {hasStudioSession} from '../../../lib/studio-auth'
import {readGameSubmissions,reviewGame} from '../../../lib/game-directory'
import {htmlEscape as e} from '../../../lib/gallery-seo'
export const dynamic='force-dynamic'
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}
export async function GET(){
 if(!await hasStudioSession())return new Response(null,{status:303,headers:{Location:'/login','Cache-Control':'no-store'}})
 try{
  const {rows}=await readGameSubmissions()
  const cards=rows.sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||b.created-a.created).map(r=>`<article id="case-${e(r.id)}"><h2>${e(r.name)} <small>${e(r.status)}</small></h2><p>${e(r.developer)} · ${e(r.genre)} · ${e(r.platforms.join(', '))} · ${e(r.releaseStatus)} · ${e(r.price)}${r.blockchain?' · Blockchain / NFT features (verify)':''}</p><p>${e(r.description)}</p><p>Submitted source: <a href="${e(r.official)}" target="_blank" rel="noopener noreferrer nofollow">${e(r.official)}</a></p><small>${e(new Date(r.created).toISOString())}</small><form method="post" action="/studio/game-submissions"><input type="hidden" name="id" value="${e(r.id)}"><button name="status" value="approved">Approve verified listing</button><button name="status" value="rejected">Reject / remove listing</button><button name="status" value="pending">Return to review</button></form></article>`).join('')||'<p>No game submissions yet.</p>'
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Game directory review · Aempy</title><style>body{background:#10171c;color:#eef2f6;font:15px/1.6 system-ui,sans-serif;margin:0}main{max-width:900px;margin:auto;padding:24px 16px}a{color:#d5ff64;overflow-wrap:anywhere}article{background:#182229;border:1px solid #35434b;border-radius:12px;margin:15px 0;padding:16px;overflow-wrap:anywhere}h2{font-size:20px;margin:0}small{color:#a6b7c3}form{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}button{font:inherit;cursor:pointer;padding:9px;border-radius:7px;border:1px solid #51606b;background:#222e36;color:#f2f6f8}button[value=approved]{background:#d5ff64;color:#10170a}</style><main><a href="/admin">← Admin dashboard</a><h1>Game submissions</h1><p>Verify the game exists, its official site, platforms, studio and original description. Links are untrusted until reviewed. Approve only accurate, safe listings; reject spam, duplicates, speculative investment promotions or copied descriptions. Approved games become public directory listings, and rejected games are removed.</p><p>${rows.filter(r=>r.status==='pending').length} pending · ${rows.filter(r=>r.status==='approved').length} approved</p>${cards}</main></html>`,{headers})
 }catch{return new Response('Unable to load submissions.',{status:503,headers})}
}
export async function POST(req:Request){
 if(!await hasStudioSession()||req.headers.get('origin')!==new URL(req.url).origin)return new Response('Unauthorized',{status:403,headers})
 try{
  const form=await req.formData()
  if(!await reviewGame(String(form.get('id')||''),String(form.get('status')||'')))return new Response('Invalid request or duplicate game. Return to game submissions.',{status:400,headers})
  return new Response(null,{status:303,headers:{Location:'/studio/game-submissions','Cache-Control':'no-store'}})
 }catch{return new Response('Could not update listing.',{status:503,headers})}
}
