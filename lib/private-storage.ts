import 'server-only'
import * as legacy from '@vercel/blob'
import {createSupabasePrivateStorage,storageClient,documentTables,MIGRATION,MEDIA_BUCKET,type StorageWrite,type StorageRead,type StoragePage} from './supabase-private-storage'

type Mode='vercel'|'vercel-readonly'|'supabase'|'supabase-fresh'
export function storageMode():Mode{
 const mode=process.env.AEMPY_STORAGE_BACKEND||'vercel'
 if(mode!=='vercel'&&mode!=='vercel-readonly'&&mode!=='supabase'&&mode!=='supabase-fresh')throw Error('Invalid storage backend configuration.')
 return mode
}
type SupabaseMode='supabase'|'supabase-fresh'
let backend:ReturnType<typeof createSupabasePrivateStorage>|undefined
let backendMode:SupabaseMode|undefined
let ready:Promise<void>|undefined
async function primary(mode:SupabaseMode){
 // Migration remains verified-only. The separately, explicitly configured
 // fresh mode is the owner's decision to start new data while retaining the
 // inaccessible source. It must never create a fake migration marker, read
 // or write Blob, or silently switch providers on an outage.
 if(!backend||backendMode!==mode){
  const client=storageClient()
  const candidate=createSupabasePrivateStorage(client)
  backend=candidate;backendMode=mode
  ready=Promise.all([
   client.from(MIGRATION).select('source_count,source_digest,verified_at').eq('id','blob-v1').maybeSingle(),
   client.storage.getBucket(MEDIA_BUCKET),
   mode==='supabase-fresh'?Promise.all(documentTables.map(table=>client.from(table).select('path',{head:true}).limit(1))):Promise.resolve([])
  ]).then(([{data,error},bucket,tables])=>{
   if(error)throw Error('Storage migration status unavailable.')
   if(mode==='supabase'){
    if(!data||!Number.isSafeInteger(data.source_count)||data.source_count<1||!/^[a-f0-9]{64}$/.test(data.source_digest)||!data.verified_at)throw Error('Storage migration has not been verified.')
   }else if(data||tables.some(table=>table.error))throw Error('Fresh storage setup unavailable or a verified source inventory already exists.')
   if(bucket.error||!bucket.data||bucket.data.public!==false)throw Error('Private Supabase media bucket unavailable.')
  }).catch(error=>{if(backend===candidate){backend=undefined;backendMode=undefined;ready=undefined}throw error})
 }
 const target=backend;await ready;return target
}
const usesSupabase=(mode:Mode):mode is SupabaseMode=>mode==='supabase'||mode==='supabase-fresh'
export async function get(path:string,options:{access:'private';useCache?:boolean}):Promise<StorageRead|null>{
 const mode=storageMode()
 if(usesSupabase(mode))return (await primary(mode)).get(path,options)
 const result=await legacy.get(path,options)
 if(!result)return null
 if(result.statusCode!==200||!result.stream)throw Error('Private storage read unavailable.')
 return {stream:result.stream,blob:result.blob}
}
export async function put(path:string,body:string|Buffer,options:StorageWrite){
 const mode=storageMode()
 if(mode==='vercel-readonly')throw Error('Storage is temporarily read-only during migration.')
 if(usesSupabase(mode))return (await primary(mode)).put(path,body,options)
 return legacy.put(path,body,options)
}
export async function del(path:string){
 const mode=storageMode()
 if(mode==='vercel-readonly')throw Error('Storage is temporarily read-only during migration.')
 if(usesSupabase(mode))return (await primary(mode)).del(path)
 return legacy.del(path)
}
export async function list(options:{prefix:string;limit?:number;cursor?:string}):Promise<StoragePage>{
 const mode=storageMode()
 if(usesSupabase(mode))return (await primary(mode)).list(options)
 return legacy.list(options)
}
