import {documentTables,MIGRATION,MEDIA_BUCKET,storageClient} from '../../../lib/supabase-private-storage'

// Destination connectivity only, not migration status or a write probe.
// Return no configuration, error detail, credentials or record data.
export const dynamic='force-dynamic'
const ttl=60000
let checkedAt=0
let check:Promise<boolean>|undefined
async function reachable(){
 try{
  const client=storageClient()
  const [documents,marker,bucket]=await Promise.all([
   Promise.all(documentTables.map(table=>client.from(table).select('path',{head:true}).limit(1))),
   client.from(MIGRATION).select('id',{head:true}).limit(1),
   client.storage.getBucket(MEDIA_BUCKET)
  ])
  return documents.every(result=>!result.error)&&!marker.error&&!bucket.error&&bucket.data?.public===false
 }catch{return false}
}
function cachedCheck(){
 const now=Date.now()
 if(!check||now-checkedAt>=ttl){checkedAt=now;check=reachable()}
 return check
}
export async function GET(){
 const ready=await cachedCheck()
 return Response.json({destinationReachable:ready},{status:ready?200:503,headers:{'Cache-Control':'public, max-age=30, s-maxage=60','X-Robots-Tag':'noindex, nofollow'}})
}
