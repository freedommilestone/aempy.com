import 'server-only'
import * as source from '@vercel/blob'
import {createHash,randomUUID} from 'node:crypto'
import {storageClient,createSupabasePrivateStorage,privatePath,contentHash,documentTables,documentTable,MIGRATION,MEDIA_BUCKET,MAX_DOCUMENT,MAX_MEDIA,type Listed} from './supabase-private-storage'

const pageSize=100
// Bounded work for the Studio function. Refuse oversized inventories rather
// than silently skipping anything. A data operator can use a batch migration.
const maxObjects=500,maxBytes=80*1024*1024
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
const normalized=(v:string)=>v.replace(/^W\//,'').replace(/^"|"$/g,'')
type Summary={objects:number;documents:number;media:number;bytes:number;sourceDigest:string}
type Inventory={items:Listed[];summary:Summary}
class MigrationError extends Error{constructor(message:string){super(message);this.name='MigrationError'}}
export function migrationMessage(error:unknown){return error instanceof MigrationError?error.message:'Migration could not access private storage. No cutover was performed.'}

async function inventory():Promise<Inventory>{
 const items:Listed[]=[],seen=new Set<string>(),cursors=new Set<string>();let cursor:string|undefined,bytes=0
 for(;;){
  let page:Awaited<ReturnType<typeof source.list>>
  try{page=await source.list({limit:pageSize,cursor})}catch{throw new MigrationError('Vercel Blob inventory is inaccessible. Restore source access before migration.')}
  for(const item of page.blobs){
   const kind=privatePath(item.pathname)
   if(seen.has(item.pathname)||!Number.isSafeInteger(item.size)||item.size<1||!item.etag||item.size>(kind==='document'?MAX_DOCUMENT:MAX_MEDIA)||!Number.isFinite(item.uploadedAt.getTime()))throw new MigrationError('Unexpected source object metadata. No cutover was performed.')
   seen.add(item.pathname);items.push({pathname:item.pathname,etag:item.etag,uploadedAt:item.uploadedAt,size:item.size});bytes+=item.size
   if(items.length>maxObjects||bytes>maxBytes)throw new MigrationError('Source exceeds the safe one-run copy limit. Use a reviewed batch migration; no cutover was performed.')
  }
  if(!page.hasMore)break
  if(!page.cursor||cursors.has(page.cursor))throw new MigrationError('Source inventory pagination is incomplete.')
  cursors.add(page.cursor);cursor=page.cursor
 }
 // A failed/incorrectly scoped source cannot certify an empty replacement.
 if(!items.length)throw new MigrationError('Source inventory is empty. Verify the original store rather than switching to an empty destination.')
 items.sort((a,b)=>a.pathname<b.pathname?-1:a.pathname>b.pathname?1:0)
 const documents=items.filter(i=>privatePath(i.pathname)==='document').length
 return {items,summary:{objects:items.length,documents,media:items.length-documents,bytes,sourceDigest:digest(items.map(i=>[i.pathname,normalized(i.etag),i.size]))}}
}
export async function migrationInventory(){return (await inventory()).summary}

async function realSource(item:Listed){
 let blob:Awaited<ReturnType<typeof source.get>>
 try{blob=await source.get(item.pathname,{access:'private',useCache:false,abortSignal:AbortSignal.timeout(20000)})}catch{throw new MigrationError('Vercel Blob is refusing source reads. Existing records cannot be copied yet.')}
 if(!blob||blob.statusCode!==200||!blob.stream||normalized(blob.blob.etag)!==normalized(item.etag))throw new MigrationError('Source changed or a source object is missing. No cutover was performed.')
 const data=Buffer.from(await new Response(blob.stream).arrayBuffer())
 if(data.length!==item.size)throw new MigrationError('Source size verification failed.')
 return data
}
async function ensurePrivateBucket(client:ReturnType<typeof storageClient>){
 const {data,error}=await client.storage.listBuckets()
 if(error||!data)throw new MigrationError('Supabase Storage access is unavailable.')
 const current=data.find(b=>b.id===MEDIA_BUCKET)
 if(current){if(current.public!==false)throw new MigrationError('The destination media bucket must be private.');return}
 const result=await client.storage.createBucket(MEDIA_BUCKET,{public:false,fileSizeLimit:MAX_MEDIA,allowedMimeTypes:['application/octet-stream']})
 if(result.error)throw new MigrationError('Private Supabase media bucket could not be created.')
}
async function targetPaths(client:ReturnType<typeof storageClient>){
 const keys:string[]=[]
 for(const table of documentTables)for(let offset=0;;offset+=pageSize){
  const {data,error}=await client.from(table).select('path').order('path').range(offset,offset+pageSize-1)
  if(error||!data)throw new MigrationError('Destination document inventory unavailable.')
  if(data.some(r=>documentTable(r.path)!==table))throw new MigrationError('A destination record is in the wrong storage domain.')
  keys.push(...data.map(r=>r.path))
  if(keys.length>maxObjects)throw new MigrationError('Destination has unexpected additional documents.')
  if(data.length<pageSize)break
 }
 if(new Set(keys).size!==keys.length)throw new MigrationError('Duplicate destination document paths.')
 const bucket=client.storage.from(MEDIA_BUCKET),root=await bucket.list('',{limit:100})
 if(root.error||!root.data||root.data.some(row=>row.name!=='comment-media'||row.id!==null))throw new MigrationError('Unexpected files in destination media bucket.')
 for(let offset=0;;offset+=pageSize){
  const result=await bucket.list('comment-media',{limit:pageSize,offset,sortBy:{column:'name',order:'asc'}})
  if(result.error||!result.data)throw new MigrationError('Destination media inventory unavailable.')
  for(const row of result.data){if(!row.id)throw new MigrationError('Unexpected nested media folder.');keys.push('comment-media/'+row.name)}
  if(keys.length>maxObjects)throw new MigrationError('Destination has unexpected additional files.')
  if(result.data.length<pageSize)break
 }
 return keys.sort()
}
export async function migratePrivateStorage(confirmDigest:string):Promise<Summary>{
 // The application facade rejects all storage writes in this deployment.
 // Operator must also confirm the source is frozen (including old deploys).
 if(process.env.AEMPY_STORAGE_BACKEND!=='vercel-readonly')throw new MigrationError('Enable migration read-only mode and verify the production alias before copying.')
 const before=await inventory()
 if(before.summary.sourceDigest!==confirmDigest)throw new MigrationError('Source inventory changed. Review the new inventory before copying.')
 const client=storageClient(),target=createSupabasePrivateStorage(client)
 const marker=await client.from(MIGRATION).select('id').eq('id','blob-v1').maybeSingle()
 if(marker.error)throw new MigrationError('Supabase migration schema or server credential is unavailable.')
 if(marker.data)throw new MigrationError('A verified migration already exists. Do not rerun after cutover.')
 await ensurePrivateBucket(client)
 for(const item of before.items){
  const bytes=await realSource(item),checksum=contentHash(bytes)
  const present=await target.get(item.pathname,{access:'private',useCache:false})
  if(present){
   const previous=Buffer.from(await new Response(present.stream).arrayBuffer())
   if(contentHash(previous)!==checksum)throw new MigrationError('Destination has a conflicting object. It was not overwritten.')
  }else if(privatePath(item.pathname)==='document'){
   // UTF-8 JSON bytes must round trip exactly; reject invalid or ambiguous
   // text rather than changing historical payment/moderation records.
   const body=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
   if(contentHash(body)!==checksum)throw new MigrationError('Source document encoding is not lossless.')
   JSON.parse(body)
   const {error}=await client.from(documentTable(item.pathname)).insert({path:item.pathname,body,etag:randomUUID(),content_type:'application/json',content_sha256:checksum,updated_at:item.uploadedAt.toISOString()})
   if(error)throw new MigrationError('Document copy collided or failed. No existing records overwritten.')
  }else await target.put(item.pathname,bytes,{access:'private',addRandomSuffix:false,allowOverwrite:false,contentType:'application/octet-stream'})
  const copied=await target.get(item.pathname,{access:'private',useCache:false})
  if(!copied||contentHash(Buffer.from(await new Response(copied.stream).arrayBuffer()))!==checksum)throw new MigrationError('Destination checksum verification failed.')
 }
 const expected=before.items.map(i=>i.pathname).sort(),actual=await targetPaths(client)
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw new MigrationError('Source and destination object inventories differ. No cutover was performed.')
 const after=await inventory()
 if(after.summary.sourceDigest!==before.summary.sourceDigest)throw new MigrationError('Source changed during migration. No cutover was performed.')
 const {error}=await client.from(MIGRATION).insert({id:'blob-v1',source_count:before.summary.objects,source_bytes:before.summary.bytes,source_digest:before.summary.sourceDigest,verified_at:new Date().toISOString()})
 if(error)throw new MigrationError('Verification marker could not be saved. Cutover remains blocked.')
 return before.summary
}
