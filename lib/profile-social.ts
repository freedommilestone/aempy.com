import 'server-only'
import {get,put} from '@/lib/private-storage'
import {getPublicProfile,getProfilesByChannelKeys,profileIdFromUser} from './public-profile'
import {validPublicId} from './profile'
import {memberLegacyKey,readLegacyChannels,removeLegacyFollow} from './legacy-follows'
type Follow={from:string;to:string;at:number;legacyKey?:string}
const PATH='community/profile-follows-v1.json',OPT='community/profile-follow-opt-in-v1.json'
export async function readProfileFollows(){
 const b=await get(PATH,{access:'private',useCache:false})
 const rows:Follow[]=b?.stream?await new Response(b.stream).json():[]
 if(!Array.isArray(rows))throw Error('Follow graph unavailable')
 return {rows,etag:b?.blob.etag}
}
async function options(){
 const b=await get(OPT,{access:'private',useCache:false}),rows:string[]=b?.stream?await new Response(b.stream).json():[]
 if(!Array.isArray(rows))throw Error('Social preferences unavailable')
 return {rows,etag:b?.blob.etag}
}
export async function enableProfileFollowing(id:string,value:boolean){
 if(!validPublicId(id)||!await getPublicProfile(id))return {status:404,error:'Profile unavailable.'}
 for(let i=0;i<5;i++){
  const {rows,etag}=await options(),present=rows.includes(id)
  if(present===value)return {status:200}
  if(value&&rows.length>=30000)return {status:429,error:'Profile limit reached.'}
  const next=value?[...rows,id]:rows.filter(x=>x!==id)
  try{await put(OPT,JSON.stringify(next),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return {status:200}}catch(e){if(i===4)throw e}
 }
 throw Error('Social preferences unavailable')
}
async function eligibility(id:string){
 const {rows}=await options()
 if(rows.includes(id))return {enabled:true,discoverable:true}
 if((await (await import('./interest-library')).publicLibrary(id)).entries.length>0)return {enabled:false,discoverable:true}
 // Publishing is verified adult-only. A profile with a visible account-owned
 // post can be followed even without badges. Passive viewers can opt in.
 const catalog=await (await import('./gallery-posts')).readPublicCatalog()
 return {enabled:false,discoverable:catalog.posts.some(p=>p.profileId===id)}
}
async function legacyFor(id:string,channel:string|undefined,uid?:string){
 const {rows}=await readLegacyChannels()
 const candidates=rows.filter(([key,row])=>key===channel||!!uid&&/^Player [a-f0-9]{7}$/.test(key)&&row.members.includes(memberLegacyKey(uid,key)))
 const profiles=candidates.length?await getProfilesByChannelKeys(candidates.map(([key])=>key)):new Map()
 const legacy=candidates.find(([key,row])=>key===channel&&profiles.get(key)?.publicId===id&&(!row.manager||profileIdFromUser(row.manager)===id))?.[1]
 const people=uid?candidates.flatMap(([key,row])=>{
  const p=profiles.get(key)
  return p?.publicId&&(!row.manager||profileIdFromUser(row.manager)===p.publicId)&&row.members.includes(memberLegacyKey(uid,key))?[p]:[]
 }):[]
 return {legacy,people}
}
export function countProfileFollowers(followers:Follow[],legacyMembers:ReadonlySet<string>){
 // Existing channel subscriber hashes cannot be reversed into profile IDs.
 // Deduplicate every known relationship; disclose a lower bound for old
 // overlapping records rather than inventing an exact count.
 const known=followers.filter(r=>r.legacyKey),overlap=known.filter(r=>legacyMembers.has(r.legacyKey!)).length,unknown=followers.length-known.length
 const remaining=legacyMembers.size-overlap
 const followersCount=legacyMembers.size+known.length-overlap+Math.max(0,unknown-remaining)
 const followersLowerBound=remaining>0&&unknown>0
 return {followers:followersCount,followersLowerBound}
}
export async function socialProfile(id:string,viewer:string,uid?:string){
 const p=await getPublicProfile(id)
 const {rows}=await readProfileFollows()
 const following=rows.filter(r=>r.from===id),followers=rows.filter(r=>r.to===id)
 const own=id===viewer
 const {enabled,discoverable}=await eligibility(id)
 const {legacy,people}=await legacyFor(id,p?.channelKey,uid)
 const legacyMembers=new Set(legacy?.members||[])
 const legacyFollowed=!!uid&&!!p?.channelKey&&legacyMembers.has(memberLegacyKey(uid,p.channelKey))
 const followerCounts=countProfileFollowers(followers,legacyMembers)
 const direct=own?(await Promise.all(following.slice(0,100).map(async r=>{try{return await getPublicProfile(r.to)}catch{return null}}))).filter(Boolean):[]
 const list=own?[...new Map([...direct,...people].filter(x=>x?.publicId&&x.publicId!==id).map(x=>[x!.publicId!,{id:x!.publicId!,name:x!.displayName,username:x!.username,avatar:x!.avatarUrl,channelKey:x!.channelKey}])).values()]:undefined
 return {following:own?new Set([...following.map(r=>r.to),...people.flatMap(x=>x.publicId?[x.publicId]:[])]).size:following.length,...followerCounts,followed:legacyFollowed||followers.some(r=>r.from===viewer),self:own,discoverable,enabled,canFollow:!own&&discoverable,...(own?{people:list}:{})}
}
export async function changeProfileFollow(from:string,to:string,value:boolean,uid?:string){
 if(!validPublicId(from)||!validPublicId(to)||from===to)return {status:400,error:'Choose another profile.'}
 const target=await getPublicProfile(to)
 if(value&&(!await getPublicProfile(from)||!target||!(await eligibility(to)).discoverable))return {status:404,error:'Profile unavailable.'}
 // A single button understands and can undo any legacy member-channel follow.
 // Old anonymous/source subscribers remain untouched.
 const {legacy}=await legacyFor(to,target?.channelKey,uid)
 const legacyKey=uid&&target?.channelKey?memberLegacyKey(uid,target.channelKey):undefined
 if(value&&legacyKey&&legacy?.members.includes(legacyKey))return {status:200,followed:true}
 if(!value&&uid&&target?.channelKey&&legacyKey&&legacy?.members.includes(legacyKey))await removeLegacyFollow(uid,target.channelKey)
 for(let attempt=0;attempt<5;attempt++){
  const {rows,etag}=await readProfileFollows(),exists=rows.some(r=>r.from===from&&r.to===to)
  if(exists===value)return {status:200,followed:value}
  if(value&&(rows.length>=30000||rows.filter(r=>r.from===from).length>=100))return {status:429,error:'Following limit reached.'}
  const next=value?[{from,to,at:Date.now(),...(legacyKey?{legacyKey}:{})},...rows]:rows.filter(r=>r.from!==from||r.to!==to)
  try{await put(PATH,JSON.stringify(next),{access:'private',addRandomSuffix:false,contentType:'application/json',allowOverwrite:!!etag,ifMatch:etag});return {status:200,followed:value}}catch(e){if(attempt===4)throw e}
 }
 throw Error('Follow graph unavailable')
}
// Include preserved legacy account-channel follows in the unified feed. No
// backfill of anonymous follows; no attempt to reverse stored follower hashes.
export async function effectiveProfileFollowing(uid:string,id:string){
 const [{rows},{people}]=await Promise.all([readProfileFollows(),legacyFor(id,undefined,uid)])
 return [...new Set([...rows.filter(r=>r.from===id).map(r=>r.to),...people.flatMap(p=>p.publicId?[p.publicId]:[])])].filter(x=>x!==id)
}
