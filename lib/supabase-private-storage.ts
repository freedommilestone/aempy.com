import {createClient,type SupabaseClient} from '@supabase/supabase-js'
import {createHash,randomUUID} from 'node:crypto'

import {DOCUMENTS,documentTable,candidateTables} from './storage-domains'
export {DOCUMENTS,documentTables,documentTable} from './storage-domains'
export const MIGRATION='aempy_storage_migration',MEDIA_BUCKET='aempy-private-media'
export const MAX_DOCUMENT=20*1024*1024,MAX_MEDIA=4_000_000
const hash=(data:string|Buffer)=>createHash('sha256').update(data).digest('hex')
export const contentHash=hash
export function privatePath(path:string){
 if(typeof path!=='string'||!path.length||path.length>512||!/^[\w./:-]+$/.test(path)||path.split('/').some(x=>!x||x==='.'||x==='..'))throw Error('Invalid storage path.')
 if(path.endsWith('.json'))return 'document' as const
 if(/^comment-media\/[a-f0-9-]{36}\.(jpg|png|gif|webp|mp4|webm)$/.test(path))return 'media' as const
 throw Error('Unsupported storage object; migration stopped without dropping it.')
}
export type StorageRead={stream:ReadableStream<Uint8Array>;blob:{pathname:string;etag:string;uploadedAt:Date;size:number;contentType:string}}
export type StorageWrite={access:'private';addRandomSuffix?:boolean;allowOverwrite?:boolean;ifMatch?:string;contentType?:string}
export type Listed={pathname:string;etag:string;uploadedAt:Date;size:number}
export type StoragePage={blobs:Listed[];hasMore:boolean;cursor?:string}
export class StorageConflict extends Error{constructor(){super('Storage changed; retry the operation.');this.name='StorageConflict'}}
const unavailable=()=>Error('Private Supabase storage unavailable.')
export function storageClient(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,secret=process.env.SUPABASE_STORAGE_SECRET_KEY
 if(!url||!secret||secret===process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||secret.startsWith('sb_publishable_'))throw unavailable()
 return createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',signal:init?.signal||AbortSignal.timeout(20000)})}})
}
function checkOptions(opts:StorageWrite){if(opts.access!=='private'||opts.addRandomSuffix===true)throw Error('Only stable private storage paths are supported.')}
function response(path:string,bytes:Buffer|string,etag:string,updatedAt:string,contentType:string):StorageRead{
 const size=typeof bytes==='string'?Buffer.byteLength(bytes):bytes.length
 const stream=new Response(typeof bytes==='string'?bytes:new Uint8Array(bytes)).body
 if(!stream)throw unavailable()
 return {stream,blob:{pathname:path,etag,uploadedAt:new Date(updatedAt),size,contentType}}
}
type Doc={path:string;body:string;etag:string;content_type:string;content_sha256:string;updated_at:string;size_bytes:number}
export function createSupabasePrivateStorage(client:SupabaseClient){
 const bucket=()=>client.storage.from(MEDIA_BUCKET)
 async function get(path:string,opts:{access:'private';useCache?:boolean}):Promise<StorageRead|null>{
  if(opts.access!=='private')throw Error('Private storage required.')
  if(privatePath(path)==='media'){
   // Only an explicit missing-object result is a miss; authorization, missing
   // bucket, rate-limit and outage errors must never be interpreted as empty.
   const exists=await bucket().exists(path)
   if(!exists.data){const error=exists.error as {code?:string;status?:number}|null;if(!error||error.code==='NoSuchKey'||error.status===404&&!error.code)return null;throw unavailable()}
   if(exists.error)throw unavailable()
   const {data,error}=await bucket().download(path)
   if(error||!data)throw unavailable()
   const bytes=Buffer.from(await data.arrayBuffer())
   return response(path,bytes,hash(bytes),new Date().toISOString(),'application/octet-stream')
  }
  const {data,error}=await client.from(documentTable(path)).select('path,body,etag,content_type,content_sha256,updated_at,size_bytes').eq('path',path).maybeSingle<Doc>()
  if(error)throw unavailable()
  if(!data)return null
  if(typeof data.body!=='string'||hash(data.body)!==data.content_sha256||Buffer.byteLength(data.body)!==data.size_bytes)throw Error('Stored document integrity check failed.')
  return response(path,data.body,data.etag,data.updated_at,data.content_type)
 }
 async function put(path:string,body:string|Buffer,opts:StorageWrite){
  checkOptions(opts)
  if(privatePath(path)==='media'){
   if(opts.ifMatch||opts.allowOverwrite)throw Error('Media uploads are immutable.')
   if(!Buffer.isBuffer(body)||!body.length||body.length>MAX_MEDIA)throw Error('Invalid media size.')
   const {error}=await bucket().upload(path,new Uint8Array(body),{upsert:false,contentType:'application/octet-stream',cacheControl:'0'})
   if(error)throw unavailable()
   return {pathname:path,etag:hash(body)}
  }
  if(typeof body!=='string'||Buffer.byteLength(body)>MAX_DOCUMENT)throw Error('Document exceeds storage limits.')
  JSON.parse(body)
  const row={path,body,etag:randomUUID(),content_type:'application/json',content_sha256:hash(body),updated_at:new Date().toISOString()}
  // Compare-and-swap in a single atomic UPDATE keeps webhook receipts,
  // votes, follows and money ledgers safe under concurrent mutations.
  const table=documentTable(path)
  const query=opts.ifMatch?client.from(table).update(row).eq('path',path).eq('etag',opts.ifMatch):opts.allowOverwrite?client.from(table).upsert(row,{onConflict:'path'}):client.from(table).insert(row)
  const {data,error}=await query.select('etag').maybeSingle()
  if(error){if(error.code==='23505')throw new StorageConflict();throw unavailable()}
  if(!data)throw new StorageConflict()
  return {pathname:path,etag:row.etag}
 }
 async function del(path:string){
  // Application deletion only applies to expired/unpublished comment media.
  // No general document deletion, and never remove a source Blob during copy.
  if(privatePath(path)!=='media')throw Error('Document deletion is disabled.')
  const {error}=await bucket().remove([path]);if(error)throw unavailable()
 }
 async function list({prefix,limit=40,cursor}:{prefix:string;limit?:number;cursor?:string}):Promise<StoragePage>{
  if(!/^[\w/-]{1,160}$/.test(prefix)||!prefix.endsWith('/')||prefix.includes('..')||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('Invalid storage listing.')
  let after:string|undefined
  if(cursor){if(cursor.length>1024||!/^supabase:[A-Za-z0-9_-]+$/.test(cursor))throw Error('Invalid storage cursor.');after=Buffer.from(cursor.slice(9),'base64url').toString('utf8');if(!after.startsWith(prefix)||privatePath(after)!=='document')throw Error('Invalid storage cursor.')}
  const batches=await Promise.all(candidateTables(prefix).map(async table=>{
   let q=client.from(table).select('path,etag,size_bytes,updated_at').like('path',prefix.replace(/_/g,'\\_')+'%').order('path',{ascending:true}).limit(limit+1)
   if(after)q=q.gt('path',after)
   const {data,error}=await q
   if(error||!Array.isArray(data))throw unavailable()
   if(data.some(row=>documentTable(row.path)!==table))throw Error('Storage domain mismatch.')
   return data
  }))
  const data=batches.flat().sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)
  if(new Set(data.map(row=>row.path)).size!==data.length)throw Error('Duplicate storage paths.')
  const blobs=data.slice(0,limit).map(row=>({pathname:row.path,etag:row.etag,size:row.size_bytes,uploadedAt:new Date(row.updated_at)}))
  const hasMore=data.length>limit
  return {blobs,hasMore,cursor:hasMore?'supabase:'+Buffer.from(blobs.at(-1)!.pathname).toString('base64url'):undefined}
 }
 return {get,put,del,list}
}
