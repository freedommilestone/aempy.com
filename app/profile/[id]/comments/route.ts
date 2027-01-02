import {apiRateGuard} from '../../../../lib/security-rate-limit'
import {readAudience} from '../../../../lib/age-session'
import {validPublicId} from '../../../../lib/profile'
import {getPublicProfile} from '../../../../lib/public-profile'
import {readPublicCatalog,postPath} from '../../../../lib/gallery-posts'
import {contentAllowed} from '../../../../lib/age'
import {searchThreadKey} from '../../../../lib/public-comments'
import {get,list} from '../../../../lib/private-storage'
import type {Entry} from '../../../../lib/paid-comments'
import {createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie, Authorization','X-Robots-Tag':'noindex, nofollow'}})
type Position={cursor?:string;offset:number}
function cursorKey(){const secret=process.env.STUDIO_SESSION_SECRET;if(!secret)throw Error('Cursor unavailable.');return createHash('sha256').update('aempy-profile-comments:'+secret).digest()}
function seal(id:string,p:Position){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',cursorKey(),iv);cipher.setAAD(Buffer.from(id));const bytes=Buffer.concat([cipher.update(JSON.stringify(p),'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),bytes]).toString('base64url')}
function unseal(id:string,cursor:string):Position{
 if(cursor.length>2048||!/^[A-Za-z0-9_-]+$/.test(cursor))throw Error('Invalid cursor.')
 const b=Buffer.from(cursor,'base64url');if(b.length<29)throw Error('Invalid cursor.')
 const cipher=createDecipheriv('aes-256-gcm',cursorKey(),b.subarray(0,12));cipher.setAAD(Buffer.from(id));cipher.setAuthTag(b.subarray(12,28))
 const p=JSON.parse(Buffer.concat([cipher.update(b.subarray(28)),cipher.final()]).toString())
 if(!Number.isSafeInteger(p.offset)||p.offset<0||p.cursor!==undefined&&(typeof p.cursor!=='string'||p.cursor.length>1024))throw Error('Invalid cursor.')
 return p
}
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params
 // Same audience policy as the public comment thread, with a bearer bound
 // to the signed age cookie. Never project guest/teen, test or held comments.
 if(!req.headers.get('authorization')||readAudience(req)!=='adult')return reply({error:'Comments are available to eligible signed-in adults.'},403)
 if(!validPublicId(id))return reply({error:'Profile unavailable.'},404)
 const rate=await apiRateGuard(req,'profile-api');if(rate)return rate
 const token=new URL(req.url).searchParams.get('cursor')||undefined
 let position:Position={offset:0};try{if(token)position=unseal(id,token)}catch{return reply({error:'Invalid page.'},400)}
 try{
  const [profile,catalog]=await Promise.all([getPublicProfile(id),readPublicCatalog()])
  if(!profile)return reply({error:'Profile unavailable.'},404)
  if(!catalog.available)return reply({error:'Comments temporarily unavailable.'},503)
  const eligible=new Map(catalog.posts.filter(p=>contentAllowed(p,'adult')).flatMap(p=>{const key=searchThreadKey(p);return key?[['comments/'+key+'.json',p] as const]:[]}))
  // Only a bounded page of canonical thread records is touched per request.
  // Ordinary public comments were already posted under this member's ID.
  // Search-index consent remains separate and this feed is explicitly noindex.
  const page=await list({prefix:'comments/',limit:24,cursor:position.cursor})
  const paths=page.blobs.filter(b=>eligible.has(b.pathname))
  const entries:{postTitle:string;href:string;message:string;created:number;attachment:boolean}[]=[]
  for(let i=0;i<paths.length;i+=6){
   const batch=await Promise.all(paths.slice(i,i+6).map(async b=>{
    const post=eligible.get(b.pathname)!
    const doc=await get(b.pathname,{access:'private',useCache:false})
    const thread=doc?await new Response(doc.stream).json():null
    if(!Array.isArray(thread?.entries))return []
    return thread.entries.filter((e:Entry)=>e&&e.profileId===id&&e.live===true&&!e.paymentHeld&&!!e.name&&typeof e.message==='string'&&(!!e.message.trim()||!!e.media)&&Number.isSafeInteger(e.created)&&e.created>0&&e.created<=8640000000000000).map((e:Entry)=>({postTitle:post.title,href:postPath(post)+'?comments='+encodeURIComponent(post.id),message:e.message.slice(0,400),created:e.created,attachment:!!e.media}))
   }))
   for(const rows of batch)entries.push(...rows)
  }
  entries.sort((a,b)=>b.created-a.created)
  const end=position.offset+40
  const next=end<entries.length?seal(id,{...position,offset:end}):page.hasMore&&page.cursor?seal(id,{cursor:page.cursor,offset:0}):null
  return reply({entries:entries.slice(position.offset,end),nextCursor:next})
 }catch{return reply({error:'Comments temporarily unavailable. Try again.'},503)}
}
