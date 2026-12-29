import 'server-only'
import {get,put} from '@vercel/blob'
import {createHash,randomUUID} from 'node:crypto'
import {contentAllowed,type Audience} from './age'
import {readPublicCatalog,postPath,thumb,type PublicPost} from './gallery-posts'
import {repostKey} from './repost-discovery'

const PATH='community/saved-collections-v1.json'
const REACTIONS_PATH='community/reposts.json'
const LIMIT=50
const COLLECTION_LIMIT=20
type Entry={id:string;key:string}
type Status='private'|'pending'|'approved'|'hidden'
export type SavedCollection={id:string;owner:string;name:string;description:string;created:number;updated:number;status:Status;entries:Entry[]}
type State={collections:SavedCollection[]}
type Result={status:number;data:unknown;changed?:boolean}
const fail=(status:number,error:string):Result=>({status,data:{error}})
const done=(data:unknown,changed=false):Result=>({status:200,data,changed})
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x)
const validRef=(x:unknown):x is Entry=>!!x&&typeof x==='object'&&typeof (x as Entry).id==='string'&&/^[-\w]{11}$/.test((x as Entry).id)&&typeof (x as Entry).key==='string'&&/^[\w-]{11}(?:-\d{1,16})?$/.test((x as Entry).key)
const clean=(x:unknown,min:number,max:number)=>typeof x==='string'&&x.trim().length>=min&&x.trim().length<=max&&!/[\u0000-\u001f\u007f\p{Cf}]/u.test(x)&&!/(?:https?:\/\/|www\.)/i.test(x)?x.trim():null
const settings=(x:Record<string,unknown>)=>{const name=clean(x.name,3,80),description=clean(x.description,10,500);return name&&description?{name,description}:null}
export const collectionOwner=(userId:string)=>createHash('sha256').update('aempy-saved-collections:'+userId).digest('hex')
const saver=(userId:string)=>createHash('sha256').update('aempy-player:user:'+userId).digest('hex').slice(0,20)
export const savedCollectionPath=(id:string)=>'/collections/saved/'+id
export async function readSavedCollections(){
 const blob=await get(PATH,{access:'private',useCache:false})
 const s:State=blob?.stream?await new Response(blob.stream).json():{collections:[]}
 if(!s||!Array.isArray(s.collections)||s.collections.some(c=>!validId(c.id)||typeof c.owner!=='string'||!/^[a-f0-9]{64}$/.test(c.owner)||!settings(c)||!Number.isFinite(c.updated)||!Number.isFinite(c.created)||!['private','pending','approved','hidden'].includes(c.status)||!Array.isArray(c.entries)||c.entries.some(x=>!validRef(x))))throw Error('Invalid collection store')
 return {state:s,etag:blob?.blob.etag}
}
function findPost(posts:PublicPost[],ref:Entry,audience:Audience){
 return posts.find(p=>p.id===ref.id&&repostKey(p)===ref.key&&contentAllowed(p,audience))
}
export function collectionPosts(c:SavedCollection,posts:PublicPost[],audience:Audience='guest'){
 const map=new Map<string,PublicPost>(),seen=new Set<string>(),eligible=new Map(posts.filter(p=>contentAllowed(p,audience)).map(p=>[repostKey(p),p]))
 for(const ref of c.entries){const p=eligible.get(ref.key);if(!p||p.id!==ref.id||seen.has(p.id))continue;seen.add(p.id);map.set(ref.key,p)}
 return [...map.values()]
}
export const meaningfulSavedCollection=(items:PublicPost[])=>items.length>=3&&new Set(items.map(p=>p.channel)).size>=2
export function publicSavedCollections(collections:SavedCollection[],posts:PublicPost[]){
 // Public shelves never derive from private save signals; explicit collection
 // publication plus moderator approval only. Re-evaluate visibility on every read.
 return collections.filter(c=>c.status==='approved').map(c=>({id:c.id,name:c.name,description:c.description,updated:c.updated,items:collectionPosts(c,posts,'guest')})).filter(c=>meaningfulSavedCollection(c.items)).sort((a,b)=>b.updated-a.updated||a.id.localeCompare(b.id))
}
export async function savedCollectionSitemapEntries(posts:PublicPost[]){
 try{const {state}=await readSavedCollections();return {available:true,entries:publicSavedCollections(state.collections,posts).map(c=>({path:savedCollectionPath(c.id),lastModified:c.updated}))}}
 catch{return {available:false,entries:[] as {path:string;lastModified:number}[]}}
}
const card=(p:PublicPost)=>({id:p.id,key:repostKey(p),title:p.title,channel:p.channelLabel||p.channel,href:postPath(p),image:thumb(p)})
export async function readPrivateSaves(userId:string,posts:PublicPost[],audience:Audience){
 const blob=await get(REACTIONS_PATH,{access:'private',useCache:false})
 const state=blob?.stream?await new Response(blob.stream).json():{reactions:{}}
 const reactions=state?.reactions||{},me=saver(userId)
 return posts.filter(p=>contentAllowed(p,audience)&&Array.isArray(reactions[repostKey(p)]?.videos)&&reactions[repostKey(p)].videos.includes(me)).slice(0,500).map(card)
}
function own(c:SavedCollection,posts:PublicPost[],audience:Audience){
 const safe=collectionPosts(c,posts,'guest'),eligible=collectionPosts(c,posts,audience),byKey=new Map(eligible.map(p=>[repostKey(p),p]))
 return {id:c.id,name:c.name,description:c.description,status:c.status,updated:c.updated,canPublish:audience==='adult'&&c.status!=='hidden'&&meaningfulSavedCollection(safe)&&safe.length===c.entries.length,href:c.status==='approved'?savedCollectionPath(c.id):undefined,items:c.entries.map(ref=>{const post=byKey.get(ref.key);return post&&post.id===ref.id?card(post):{...ref,title:'Unavailable post',channel:'Removed, changed or age-restricted'}})}
}
export async function savedCollectionAction(s:State,owner:string,audience:Audience,x:Record<string,unknown>,posts:PublicPost[],now=Date.now()):Promise<Result>{
 if(audience==='guest'&&!['mine','private','delete','remove'].includes(String(x.action)))return fail(403,'Complete your age confirmation first.')
 const rows=s.collections.filter(c=>c.owner===owner)
 const mine=()=>rows.map(c=>own(c,posts,audience))
 if(x.action==='mine')return done({collections:mine()})
 if(x.action==='create'){
  const values=settings(x);if(!values)return fail(400,'Enter a name (3–80 characters) and description (10–500 characters), without links.')
  if(rows.length>=COLLECTION_LIMIT||s.collections.length>=1000)return fail(429,'Collection limit reached.')
  const c:SavedCollection={...values,id:randomUUID().replaceAll('-',''),owner,created:now,updated:now,status:'private',entries:[]}
  s.collections.push(c);return done({collection:own(c,posts,audience)},true)
 }
 if(!validId(x.id))return fail(404,'Collection not found.')
 const c=rows.find(c=>c.id===x.id);if(!c)return fail(404,'Collection not found.')
 if(x.action==='delete'){
  s.collections=s.collections.filter(r=>r!==c);return done({deleted:true},true)
 }
 // Even restricted shelves can be removed/private, but a moderation restriction
 // cannot be used to recycle the same collection ID into a public shelf.
 if(x.action==='private'){
  if(c.status==='hidden')return fail(403,'This collection is already restricted and not public. You may delete it.')
  if(c.status==='private')return done({collection:own(c,posts,audience)})
  c.status='private';c.updated=Math.max(now,c.updated+1);return done({collection:own(c,posts,audience)},true)
 }
 if(c.status==='hidden')return fail(403,'This collection has been restricted by moderation.')
 if(x.action==='publish'){
  if(audience!=='adult')return fail(403,'Public collections are available to adult accounts only.')
  if(x.accept!==true)return fail(400,'Confirm that you want to make these selected posts public.')
  const safe=collectionPosts(c,posts,'guest')
  if(!meaningfulSavedCollection(safe)||safe.length!==c.entries.length)return fail(400,'Include at least three eligible public posts from two creators. Remove unavailable or adults-only posts first.')
  if(c.status==='approved'||c.status==='pending')return done({collection:own(c,posts,audience)})
  c.status='pending';c.updated=Math.max(now,c.updated+1);return done({collection:own(c,posts,audience)},true)
 }
 if(x.action==='edit'){
  const values=settings(x);if(!values)return fail(400,'Enter a name and description without links.')
  if(values.name===c.name&&values.description===c.description)return done({collection:own(c,posts,audience)})
  Object.assign(c,values)
 }else if(x.action==='add'||x.action==='remove'){
  const ref={id:x.postId,key:x.key}
  if(!validRef(ref))return fail(400,'Invalid post.')
  if(x.action==='add'){
   if(!findPost(posts,ref,audience))return fail(404,'Post unavailable.')
   if(c.entries.some(r=>r.key===ref.key))return done({collection:own(c,posts,audience)})
   if(c.entries.length>=LIMIT)return fail(429,'Collection is full (50 posts).')
   c.entries.unshift(ref)
  }else{
   if(!c.entries.some(r=>r.key===ref.key&&r.id===ref.id))return done({collection:own(c,posts,audience)})
   c.entries=c.entries.filter(r=>r.key!==ref.key||r.id!==ref.id)
  }
 }else return fail(400,'Unknown action.')
 // A changed title/description or exact post selection needs fresh consent
 // and review. Nothing becomes public merely by saving or editing.
 c.status='private';c.updated=Math.max(now,c.updated+1)
 return done({collection:own(c,posts,audience)},true)
}
export async function updateSavedCollections(fn:(s:State)=>Promise<Result>|Result){
 for(let attempt=0;attempt<5;attempt++){
  const {state,etag}=await readSavedCollections(),res=await fn(state)
  if(!res.changed)return res
  const data=JSON.stringify(state)
  if(Buffer.byteLength(data)>3_000_000)return fail(503,'Storage is temporarily full.')
  try{await put(PATH,data,{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return res}catch{if(attempt===4)throw Error('Could not save collection');await new Promise(r=>setTimeout(r,70*(attempt+1)))}
 }
 return fail(503,'Could not save collection.')
}
export async function moderateSavedCollection(id:string,version:number,action:string){
 if(!validId(id))return fail(404,'Collection not found.')
 const catalog=action==='approve'?await readPublicCatalog():null
 if(catalog&&!catalog.available)return fail(503,'Catalog unavailable.')
 return updateSavedCollections(s=>{
  const c=s.collections.find(r=>r.id===id&&r.status!=='private');if(!c)return fail(404,'Collection not found.')
  if(c.updated!==version)return fail(409,'Collection has changed; review again.')
  if(action==='approve'){
   const items=collectionPosts(c,catalog!.posts,'guest')
   if(c.status!=='pending'||!meaningfulSavedCollection(items)||items.length!==c.entries.length)return fail(409,'Collection is not eligible for approval.')
   c.status='approved'
  }else if(action==='hide')c.status='hidden'
  else if(action==='restore'&&c.status==='hidden')c.status='private'
  else return fail(400,'Unknown action.')
  c.updated=Math.max(Date.now(),version+1);return done({ok:true},true)
 })
}
