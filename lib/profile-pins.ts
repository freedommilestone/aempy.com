import {get,put} from '@/lib/private-storage'
import {validPublicId} from './profile'
import type {PublicPost} from './gallery-posts'

export type ProfilePin={postId:string;created:number}
const path=(id:string)=>'profile-pins/'+id+'.json'
export function validPin(value:unknown):value is ProfilePin{
 if(!value||typeof value!=='object')return false
 const p=value as ProfilePin
 return typeof p.postId==='string'&&/^[\w-]{11}$/.test(p.postId)&&Number.isSafeInteger(p.created)&&p.created>0
}
export function matchesPin(post:Pick<PublicPost,'id'|'created'>,pin:ProfilePin|null|undefined){
 return !!pin&&post.id===pin.postId&&post.created===pin.created
}
export async function readProfilePin(id:string){
 if(!validPublicId(id))return {pin:null,etag:undefined}
 const doc=await get(path(id),{access:'private',useCache:false})
 const value=doc?await new Response(doc.stream).json():null
 return {pin:validPin(value?.pin)?value.pin:null,etag:doc?.blob.etag}
}
export async function changeProfilePin(id:string,action:'pin'|'unpin',target:ProfilePin){
 if(!validPublicId(id)||!validPin(target))throw Error('Invalid pin.')
 for(let attempt=0;attempt<4;attempt++){
  const {pin,etag}=await readProfilePin(id)
  if(action==='unpin'&&(!pin||pin.postId!==target.postId||pin.created!==target.created))return {conflict:!!pin,pin}
  const next=action==='pin'?target:null
  if(pin&&next&&pin.postId===next.postId&&pin.created===next.created)return {conflict:false,pin:next}
  try{
   await put(path(id),JSON.stringify({pin:next}),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'})
   return {conflict:false,pin:next}
  }catch(e){if(attempt===3)throw e}
 }
 throw Error('Pin unavailable.')
}
