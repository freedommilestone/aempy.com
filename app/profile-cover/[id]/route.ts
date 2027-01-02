import {get,put} from '../../../lib/private-storage'
import {getPublicProfile,profileIdFromUser} from '../../../lib/public-profile'
import {validPublicId} from '../../../lib/profile'
import {memberContext} from '../../../lib/member'
import {apiRateGuard,readBoundedJson} from '../../../lib/security-rate-limit'
import sharp from 'sharp'
export const dynamic='force-dynamic'
const path=(id:string)=>'profile-covers/'+id+'.json'
const noCache={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
const fail=(error:string,status:number)=>Response.json({error},{status,headers:noCache})
const valid=(x:unknown):x is string=>typeof x==='string'&&x.length>=24&&x.length<=320000&&/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(x)
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params
 if(!validPublicId(id))return new Response(null,{status:404,headers:noCache})
 try{
  // A deleted/nonexistent account cannot continue serving old cover art.
  if(!await getPublicProfile(id))return new Response(null,{status:404,headers:noCache})
  const doc=await get(path(id),{access:'private',useCache:false})
  const cover=doc?await new Response(doc.stream).json():null
  if(!valid(cover?.jpeg))return new Response(null,{status:404,headers:noCache})
  return new Response(new Uint8Array(Buffer.from(cover.jpeg,'base64')),{headers:{...noCache,'Content-Type':'image/jpeg'}})
 }catch{return new Response(null,{status:503,headers:noCache})}
}
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params
 if(!validPublicId(id)||req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return fail('Invalid request.',403)
 const rate=await apiRateGuard(req,'profile-api');if(rate)return rate
 try{
  const member=await memberContext(req)
  if(!member)return fail('Sign in first.',401)
  if(profileIdFromUser(member.user.id)!==id)return fail('You can only edit your own profile.',403)
  if(!await getPublicProfile(id))return fail('Create your profile first.',404)
  const memberRate=await apiRateGuard(req,'social-member',member.user.id);if(memberRate)return memberRate
  const body=await readBoundedJson(req,330000);if(body instanceof Response)return body
  if(!body||body.cover!==null&&!valid(body.cover))return fail('Choose a small JPEG cover image.',400)
  let jpeg:string|null=null
  if(body.cover!==null){
   try{
    // Decode and re-encode, stripping EXIF and bounding dimensions/size.
    const img=sharp(Buffer.from(body.cover,'base64'),{limitInputPixels:2_000_000,failOn:'error'})
    const meta=await img.metadata()
    if(meta.format!=='jpeg'||!meta.width||!meta.height||meta.width>1600||meta.height>800)return fail('Invalid cover image.',400)
    jpeg=(await img.resize(1000,400,{fit:'cover'}).jpeg({quality:82}).toBuffer()).toString('base64')
    if(!valid(jpeg))return fail('Cover image is too large.',413)
   }catch{return fail('Could not open that cover image.',400)}
  }
  // One stable private record per verified profile; overwrite only this
  // owner's cover. Clearing replaces the previous bytes, not a public bucket.
  await put(path(id),JSON.stringify({jpeg}),{access:'private',addRandomSuffix:false,allowOverwrite:true,contentType:'application/json'})
  return Response.json({coverUrl:jpeg?'/profile-cover/'+id:null},{headers:noCache})
 }catch{return fail('Could not save cover. Try again.',503)}
}
