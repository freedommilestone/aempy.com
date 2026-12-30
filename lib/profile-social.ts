import 'server-only'
import {get,put} from '@vercel/blob'
import {getPublicProfile} from './public-profile'
import {validPublicId} from './profile'
type Follow={from:string;to:string;at:number}
const PATH='community/profile-follows-v1.json'
export async function readProfileFollows(){
 const b=await get(PATH,{access:'private',useCache:false})
 const rows:Follow[]=b?.stream?await new Response(b.stream).json():[]
 if(!Array.isArray(rows))throw Error('Follow graph unavailable')
 return {rows,etag:b?.blob.etag}
}
export async function socialProfile(id:string,viewer:string){
 const {rows}=await readProfileFollows()
 const following=rows.filter(r=>r.from===id),followers=rows.filter(r=>r.to===id)
 const own=id===viewer
 const discoverable=(await (await import('./interest-library')).publicLibrary(id)).entries.length>0
 const list=own?(await Promise.all(following.slice(0,100).map(async r=>{try{const p=await getPublicProfile(r.to);return p?{id:r.to,name:p.displayName,username:p.username,avatar:p.avatarUrl,channelKey:p.channelKey}:null}catch{return null}}))).filter(Boolean):undefined
 return {following:following.length,followers:followers.length,followed:followers.some(r=>r.from===viewer),self:own,discoverable,canFollow:!own&&discoverable,...(own?{people:list}:{})}
}
export async function changeProfileFollow(from:string,to:string,value:boolean){
 if(!validPublicId(from)||!validPublicId(to)||from===to)return {status:400,error:'Choose another profile.'}
 if(value&&(!await getPublicProfile(from)||!await getPublicProfile(to)||(await (await import('./interest-library')).publicLibrary(to)).entries.length===0))return {status:404,error:'Profile unavailable.'}
 for(let attempt=0;attempt<5;attempt++){
  const {rows,etag}=await readProfileFollows(),exists=rows.some(r=>r.from===from&&r.to===to)
  if(exists===value)return {status:200,followed:value}
  if(value&&(rows.length>=30000||rows.filter(r=>r.from===from).length>=100))return {status:429,error:'Following limit reached.'}
  const next=value?[{from,to,at:Date.now()},...rows]:rows.filter(r=>r.from!==from||r.to!==to)
  try{await put(PATH,JSON.stringify(next),{access:'private',addRandomSuffix:false,contentType:'application/json',allowOverwrite:!!etag,ifMatch:etag});return {status:200,followed:value}}catch(e){if(attempt===4)throw e}
 }
 throw Error('Follow graph unavailable')
}
