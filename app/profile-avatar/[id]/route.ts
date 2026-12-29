import {publicProfileClient} from '../../../lib/public-profile'
import {avatarBytes} from '../../../lib/avatar'
import {validPublicId} from '../../../lib/profile'
export const dynamic='force-dynamic'
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params
 if(!validPublicId(id))return new Response(null,{status:404})
 try{
  const client=publicProfileClient()
  if(!client)return new Response(null,{status:503})
  const {data,error}=await client.from('aempy_public_profiles').select('avatar_jpeg').eq('public_id',id).maybeSingle()
  if(error)throw error
  const jpeg=avatarBytes(data?.avatar_jpeg)
  if(!jpeg)return new Response(null,{status:404})
  return new Response(new Uint8Array(jpeg),{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=60'}})
 }catch{return new Response(null,{status:503})}
}
