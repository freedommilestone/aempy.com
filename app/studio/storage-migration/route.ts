import {hasStudioSession} from '../../../lib/studio-auth'
import {migrationInventory,migratePrivateStorage,migrationMessage} from '../../../lib/migrate-private-storage'
import {storageMode} from '../../../lib/private-storage'
import {htmlEscape as e} from '../../../lib/gallery-seo'
export const dynamic='force-dynamic'
export const maxDuration=120
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers})
const page='/studio/storage-migration'
const browser=(req:Request)=>req.headers.get('accept')?.includes('text/html')===true
function view(body:string,status=200){
 return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Storage migration · Aempy Studio</title><link rel="stylesheet" href="/gallery/moderation.css"></head><body><main><nav class="adminNav"><a href="/dashboard">← Studio dashboard</a></nav><h1>Transfer private storage</h1><p>Existing posts, comments, reactions, payout records and media remain in the original store. No data is deleted or made public.</p>'+body+'</main></body></html>',{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}})
}
export async function GET(req:Request){
 if(process.env.AEMPY_STORAGE_MIGRATION!=='enabled')return reply({error:'Not found.'},404)
 if(!await hasStudioSession())return browser(req)?new Response(null,{status:303,headers:{...headers,Location:'/login'}}):reply({error:'Studio authentication required.'},401)
 try{
  const mode=storageMode(),source=await migrationInventory()
  if(!browser(req))return reply({mode,source})
  return view('<div class="case"><h2>Original store inventory</h2><p>'+source.documents+' JSON records · '+source.media+' media files · '+source.bytes.toLocaleString('en-US')+' bytes</p><p>Storage mode: '+e(mode)+'</p>'+(mode==='vercel-readonly'?'<form method="post" action="'+page+'"><input type="hidden" name="action" value="copy"><input type="hidden" name="sourceDigest" value="'+source.sourceDigest+'"><label><input type="checkbox" name="confirmFrozen" value="yes" required> I verified the production site and all older deployments are not writing to the original store.</label><div class="actions"><button class="restore" type="submit">Copy and verify records</button></div></form>':'<p>Copy is disabled until the production write freeze is configured.</p>')+'</div>')
 }catch(error){
  const message=migrationMessage(error)
  return browser(req)?view('<div class="case"><h2>Source not ready</h2><p>'+e(message)+'</p><a href="'+page+'">Check again</a></div>',503):reply({error:message},503)
 }
}
export async function POST(req:Request){
 if(process.env.AEMPY_STORAGE_MIGRATION!=='enabled')return reply({error:'Not found.'},404)
 const contentType=req.headers.get('content-type')
 if(!await hasStudioSession()||req.headers.get('origin')!==new URL(req.url).origin||!['application/json','application/x-www-form-urlencoded'].includes(contentType||''))return reply({error:'Unauthorized.'},403)
 try{
  if(Number(req.headers.get('content-length')||0)>1000)return reply({error:'Invalid request.'},400)
  const raw=await req.text();if(raw.length>1000)return reply({error:'Invalid request.'},400)
  const params=contentType==='application/x-www-form-urlencoded'?new URLSearchParams(raw):null
  const data=params?{action:params.get('action'),confirmFrozen:params.get('confirmFrozen')==='yes',sourceDigest:params.get('sourceDigest')}:JSON.parse(raw)
  if(data?.action!=='copy'||data?.confirmFrozen!==true||typeof data.sourceDigest!=='string'||!/^[a-f0-9]{64}$/.test(data.sourceDigest))return reply({error:'Confirm the frozen source inventory first.'},400)
  const verified=await migratePrivateStorage(data.sourceDigest)
  return browser(req)?view('<div class="case"><h2>Verified copy complete</h2><p>'+verified.objects+' objects were copied and verified. The original store is unchanged. Production has not switched providers.</p></div>'):reply({verified,mode:storageMode(),cutover:false,message:'Verified copy complete. Production has not switched providers.'})
 }catch(error){
  const message=migrationMessage(error)
  return browser(req)?view('<div class="case"><h2>Transfer not complete</h2><p>'+e(message)+'</p><p>Original records remain untouched. <a href="'+page+'">Return to inventory</a>.</p></div>',503):reply({error:message,cutover:false},503)
 }
}
