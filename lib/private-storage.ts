import 'server-only'
import * as legacy from '@vercel/blob'
import {createSupabasePrivateStorage,storageClient,MIGRATION,MEDIA_BUCKET,type StorageWrite,type StorageRead,type StoragePage} from './supabase-private-storage'

type Mode='vercel'|'vercel-readonly'|'supabase'
export function storageMode():Mode{
 const mode=process.env.AEMPY_STORAGE_BACKEND||'vercel'
 if(mode!=='vercel'&&mode!=='vercel-readonly'&&mode!=='supabase')throw Error('Invalid storage backend configuration.')
 return mode
}
let backend:ReturnType<typeof createSupabasePrivateStorage>|undefined
let ready:Promise<void>|undefined
async function primary(){
 // A verified copy is mandatory before interpreting missing Supabase
 // rows as empty. No automatic fallback or split-brain writes.
 if(!backend){
  const client=storageClient()
  ready=Promise.all([client.from(MIGRATION).select('source_count,source_digest,verified_at').eq('id','blob-v1').maybeSingle(),client.storage.getBucket(MEDIA_BUCKET)]).then(([{data,error},bucket])=>{
   if(error||!data||!Number.isSafeInteger(data.source_count)||data.source_count<1||!/^[a-f0-9]{64}$/.test(data.source_digest)||!data.verified_at)throw Error('Storage migration has not been verified.')
   if(bucket.error||!bucket.data||bucket.data.public!==false)throw Error('Private Supabase media bucket unavailable.')
  }).catch(error=>{backend=undefined;ready=undefined;throw error})
  backend=createSupabasePrivateStorage(client)
 }
 const target=backend;await ready;return target
}
export async function get(path:string,options:{access:'private';useCache?:boolean}):Promise<StorageRead|null>{
 if(storageMode()==='supabase')return (await primary()).get(path,options)
 const result=await legacy.get(path,options)
 if(!result)return null
 if(result.statusCode!==200||!result.stream)throw Error('Private storage read unavailable.')
 return {stream:result.stream,blob:result.blob}
}
export async function put(path:string,body:string|Buffer,options:StorageWrite){
 const mode=storageMode()
 if(mode==='vercel-readonly')throw Error('Storage is temporarily read-only during migration.')
 if(mode==='supabase')return (await primary()).put(path,body,options)
 return legacy.put(path,body,options)
}
export async function del(path:string){
 const mode=storageMode()
 if(mode==='vercel-readonly')throw Error('Storage is temporarily read-only during migration.')
 if(mode==='supabase')return (await primary()).del(path)
 return legacy.del(path)
}
export async function list(options:{prefix:string;limit?:number;cursor?:string}):Promise<StoragePage>{
 if(storageMode()==='supabase')return (await primary()).list(options)
 return legacy.list(options)
}
