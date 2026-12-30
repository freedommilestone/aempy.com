import {readAudience} from '../../../lib/age-session'
import {hasStudioSession} from '../../../lib/studio-auth'
import {get} from '@/lib/private-storage'
import {formats,read,subject,validUpload,commentReference} from '../../../lib/paid-comments'

export async function GET(req:Request){
 if(readAudience(req)!=='adult'&&!await hasStudioSession())return new Response(null,{status:403})
 const query=new URL(req.url).searchParams
 const item=await subject(query.get('id')||'')
 const missing=()=>new Response(null,{status:404})
 if(!item)return missing()
 const {thread}=await read(item.key)
 const file=thread.entries.find(e=>commentReference(e.receipt)===query.get('ref'))?.media
 if(!file||!validUpload(file))return missing()
 const blob=await get('comment-media/'+file,{access:'private',useCache:false})
 if(!blob?.stream)return missing()
 const bytes=await new Response(blob.stream).arrayBuffer()
 const size=bytes.byteLength
 const headers=new Headers({'Content-Type':formats[file.split('.')[1]],'Cache-Control':'private, no-store','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"})
 const range=req.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/)
 if(range){
  const start=Number(range[1]),end=Math.min(size-1,range[2]?Number(range[2]):size-1)
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
  headers.set('Content-Range',`bytes ${start}-${end}/${size}`)
  headers.set('Content-Length',String(end-start+1))
  return new Response(bytes.slice(start,end+1),{status:206,headers})
 }
 headers.set('Content-Length',String(size))
 return new Response(bytes,{headers})
}
