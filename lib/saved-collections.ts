import 'server-only'
import {validPublicId} from './profile'
import {get,put} from '@/lib/private-storage'
import {createHash,randomUUID} from 'node:crypto'
import {contentAllowed,type Audience} from './age'
import {readPublicCatalog,postPath,thumb,type PublicPost} from './gallery-posts'
import {repostKey} from './repost-discovery'

const PATH='community/saved-collections-v1.json'
const REACTIONS_PATH='community/reposts.json'
const LIMIT=50
const COLLECTION_LIMIT=20
const AUTO_LIMIT=500
type Entry={id:string;key:string}
type Status='private'|'pending'|'approved'|'hidden'
type AutoKind='saved'|'reposts'
type AutoCollection={kind:AutoKind;player:string;managed:Entry[];excluded:Entry[]}
export type SavedCollection={id:string;owner:string;name:string;description:string;created:number;updated:number;status:Status;entries:Entry[];auto?:AutoCollection;profileId?:string}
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
const sameRef=(a:Entry,b:Entry)=>a.id===b.id&&a.key===b.key
const refSet=(rows:Entry[])=>new Set(rows.map(r=>r.key))
const distinct=(rows:Entry[])=>[...new Map(rows.map(r=>[r.key,r])).values()]
const sameRefs=(a:Entry[],b:Entry[])=>a.length===b.length&&a.every((x,i)=>sameRef(x,b[i]))
const collectionLimit=(c:SavedCollection)=>c.auto?AUTO_LIMIT:LIMIT
const autoId=(owner:string,kind:AutoKind)=>createHash('sha256').update('aempy-default-collection:'+owner+':'+kind).digest('hex').slice(0,32)
const touch=(c:SavedCollection,now:number)=>{delete c.profileId;if(c.status!=='hidden')c.status='private';c.updated=Math.max(now,c.updated+1)}
type ActivityState={shares?:{player?:string;id?:string;key?:string}[];reactions?:Record<string,{videos?:string[];savedAt?:Record<string,number>}>}
async function readActivity():Promise<ActivityState>{
 const blob=await get(REACTIONS_PATH,{access:'private',useCache:false})
 const state:ActivityState=blob?.stream?await new Response(blob.stream).json():{shares:[],reactions:{}}
 if(!state||typeof state!=='object'||state.shares!==undefined&&!Array.isArray(state.shares)||state.reactions!==undefined&&(!state.reactions||typeof state.reactions!=='object'||Array.isArray(state.reactions)))throw Error('Activity unavailable')
 return state
}
function activityRefs(state:ActivityState,player:string,kind:AutoKind):Entry[]{
 if(kind==='reposts')return distinct((state.shares||[]).filter(r=>r.player===player).map(r=>({id:r.id,key:r.key})).filter(validRef)).slice(0,AUTO_LIMIT)
 return distinct(Object.entries(state.reactions||{}).reverse().filter(([,r])=>Array.isArray(r?.videos)&&r.videos.includes(player)).sort(([,a],[,b])=>(b?.savedAt?.[player]||0)-(a?.savedAt?.[player]||0)).map(([key])=>({id:key.slice(0,11),key})).filter(validRef)).slice(0,AUTO_LIMIT)
}
// Merge live saves/reposts into a persistent, editable shelf. The timeline
// remains the source of truth, so a failed separate collection write cannot
// lose an engagement or create a duplicate. A new save/repost never publishes
// a previously private item; changed selections require fresh review.
function reconcile(c:SavedCollection,source:Entry[],now:number){
 if(!c.auto)return false
 const auto=c.auto,sourceKeys=refSet(source),oldManaged=refSet(auto.managed)
 const excluded=auto.excluded.filter(r=>sourceKeys.has(r.key)),excludedKeys=refSet(excluded)
 const desired=source.filter(r=>!excludedKeys.has(r.key))
 const desiredKeys=refSet(desired)
 const kept=c.entries.filter(r=>!oldManaged.has(r.key)||desiredKeys.has(r.key))
 const keptKeys=refSet(kept)
 const entries=distinct([...desired.filter(r=>!keptKeys.has(r.key)).slice(0,Math.max(0,AUTO_LIMIT-kept.length)),...kept])
 const entryKeys=refSet(entries),managed=desired.filter(r=>entryKeys.has(r.key))
 const changed=!sameRefs(c.entries,entries),meta=!sameRefs(auto.managed,managed)||!sameRefs(auto.excluded,excluded)
 if(changed){c.entries=entries;touch(c,now)}
 if(meta){auto.managed=managed;auto.excluded=excluded}
 return changed||meta
}
function syncAutomatic(s:State,activity:ActivityState,userId?:string,now=Date.now()){
 let changed=false
 const owner=userId?collectionOwner(userId):null,player=userId?saver(userId):null
 if(owner&&player)for(const kind of ['saved','reposts'] as const){
  const source=activityRefs(activity,player,kind)
  if(!source.length||s.collections.some(c=>c.owner===owner&&c.auto?.kind===kind))continue
  if(s.collections.length>=1000)throw Error('Collection storage is full.')
  s.collections.push({id:autoId(owner,kind),owner,name:kind==='saved'?'Save history':'Reposted posts',description:kind==='saved'?'Posts you save on Aempy.':'Posts you repost on Aempy.',created:now,updated:now,status:'private',entries:[],auto:{kind,player,managed:[],excluded:[]}})
  changed=true
 }
 for(const c of s.collections)if(c.auto&&(!owner||c.owner===owner))changed=reconcile(c,activityRefs(activity,c.auto.player,c.auto.kind),now)||changed
 return changed
}
export async function readSavedCollections(userId?:string,skipSync=false){
 const blob=await get(PATH,{access:'private',useCache:false})
 const s:State=blob?.stream?await new Response(blob.stream).json():{collections:[]}
 if(!s||!Array.isArray(s.collections)||s.collections.some(c=>!validId(c.id)||typeof c.owner!=='string'||!/^[a-f0-9]{64}$/.test(c.owner)||!settings(c)||!Number.isFinite(c.updated)||!Number.isFinite(c.created)||!['private','pending','approved','hidden'].includes(c.status)||!Array.isArray(c.entries)||c.entries.some(x=>!validRef(x))||c.auto!==undefined&&(!c.auto||!['saved','reposts'].includes(c.auto.kind)||!/^[a-f0-9]{20}$/.test(c.auto.player)||!Array.isArray(c.auto.managed)||c.auto.managed.some(x=>!validRef(x))||!Array.isArray(c.auto.excluded)||c.auto.excluded.some(x=>!validRef(x)))))throw Error('Invalid collection store')
 // The automatic save shelf is permanently private, including previously
 // submitted/approved records. Enforce on reads even during an activity outage.
 let privacyChanged=false
 for(const c of s.collections)if(c.auto?.kind==='saved'){
  if(c.name==='Saved posts'){c.name='Save history';privacyChanged=true}
  if(['pending','approved'].includes(c.status)){touch(c,Date.now());privacyChanged=true}
 }
 const activity=!skipSync&&(userId||s.collections.some(c=>c.auto&&['approved','pending'].includes(c.status)))?await readActivity():null
 const synced=activity?syncAutomatic(s,activity,userId):false
 return {state:s,etag:blob?.blob.etag,synced:synced||privacyChanged}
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
export const publishableSavedCollection=(c:SavedCollection,items:PublicPost[])=>c.auto?.kind!=='saved'&&items.length>=1&&items.length<=LIMIT&&items.length===c.entries.length
export function publicSavedCollections(collections:SavedCollection[],posts:PublicPost[]){
 // Automatic shelves can mirror engagement, but publication is always an
 // explicit, reviewed selection. Re-evaluate visibility on every read.
 return collections.filter(c=>c.status==='approved'&&c.auto?.kind!=='saved').map(c=>({id:c.id,name:c.name,description:c.description,updated:c.updated,items:collectionPosts(c,posts,'guest')})).filter(c=>meaningfulSavedCollection(c.items)).sort((a,b)=>b.updated-a.updated||a.id.localeCompare(b.id))
}
export async function profileSavedCollections(id:string,posts:PublicPost[]){
 if(!validPublicId(id))return []
 const {state}=await readSavedCollections()
 return state.collections.filter(c=>c.profileId===id&&c.status==='approved'&&c.auto?.kind!=='saved').map(c=>({name:c.name,href:savedCollectionPath(c.id),count:collectionPosts(c,posts,'guest').length})).filter(c=>c.count>0)
}
export async function savedCollectionSitemapEntries(posts:PublicPost[]){
 try{const {state}=await readSavedCollections();return {available:true,entries:publicSavedCollections(state.collections,posts).map(c=>({path:savedCollectionPath(c.id),lastModified:c.updated}))}}
 catch{return {available:false,entries:[] as {path:string;lastModified:number}[]}}
}
const card=(p:PublicPost)=>({id:p.id,key:repostKey(p),title:p.title,channel:p.channelLabel||p.channel,href:postPath(p),image:thumb(p),game:p.game,category:p.category,kind:p.externalUrl?'link':p.article?'article':p.short?'short':'video'})
export async function readPrivateLibrary(userId:string,posts:PublicPost[],audience:Audience){
 const activity=await readActivity(),player=saver(userId),byKey=new Map(posts.filter(p=>contentAllowed(p,audience)).map(p=>[repostKey(p),p]))
 const list=(kind:AutoKind)=>activityRefs(activity,player,kind).flatMap(ref=>{const p=byKey.get(ref.key);const savedAt=kind==='saved'?activity.reactions?.[ref.key]?.savedAt?.[player]:undefined;return p&&p.id===ref.id?[{...card(p),...(typeof savedAt==='number'&&Number.isFinite(savedAt)&&savedAt>0&&savedAt<=Date.now()?{savedAt}:{})}]:[]})
 return {saves:list('saved'),reposts:list('reposts')}
}
export async function readPrivateSaves(userId:string,posts:PublicPost[],audience:Audience){return (await readPrivateLibrary(userId,posts,audience)).saves}
function own(c:SavedCollection,posts:PublicPost[],audience:Audience){
 const safe=collectionPosts(c,posts,'guest'),eligible=collectionPosts(c,posts,audience),byKey=new Map(eligible.map(p=>[repostKey(p),p]))
 return {id:c.id,name:c.name,description:c.description,status:c.status,updated:c.updated,kind:c.auto?.kind||'custom',alwaysPrivate:c.auto?.kind==='saved',onProfile:validPublicId(c.profileId)&&c.status==='approved'&&c.auto?.kind!=='saved',limit:collectionLimit(c),canPublish:audience==='adult'&&c.status!=='hidden'&&publishableSavedCollection(c,safe),href:c.status==='approved'&&c.auto?.kind!=='saved'?savedCollectionPath(c.id):undefined,items:c.entries.map(ref=>{const post=byKey.get(ref.key);return post&&post.id===ref.id?card(post):{...ref,title:'Unavailable post',channel:'Removed, changed or age-restricted'}})}
}
function addTo(c:SavedCollection,ref:Entry){
 if(c.auto&&c.auto.excluded.some(r=>sameRef(r,ref))){
  c.auto.excluded=c.auto.excluded.filter(r=>!sameRef(r,ref))
  if(!c.auto.managed.some(r=>sameRef(r,ref)))c.auto.managed.push(ref)
 }
 c.entries.unshift(ref)
}
function removeFrom(c:SavedCollection,ref:Entry){
 c.entries=c.entries.filter(r=>!sameRef(r,ref))
 if(c.auto){
  // Remember the exact moved/removed source until it is unsaved/unreposted.
  if(c.auto.managed.some(r=>sameRef(r,ref))&&!c.auto.excluded.some(r=>sameRef(r,ref)))c.auto.excluded.push(ref)
  c.auto.managed=c.auto.managed.filter(r=>!sameRef(r,ref))
 }
}
export async function savedCollectionAction(s:State,owner:string,audience:Audience,x:Record<string,unknown>,posts:PublicPost[],now=Date.now(),profileId?:string):Promise<Result>{
 if(audience==='guest'&&!['mine','private','delete','remove'].includes(String(x.action)))return fail(403,'Complete your age confirmation first.')
 const rows=s.collections.filter(c=>c.owner===owner)
 const mine=()=>s.collections.filter(c=>c.owner===owner).sort((a,b)=>Number(!a.auto)-Number(!b.auto)||a.created-b.created).map(c=>own(c,posts,audience))
 if(x.action==='mine')return done({collections:mine()})
 if(x.action==='create'){
  const values=settings(x);if(!values)return fail(400,'Enter a name (3–80 characters) and description (10–500 characters), without links.')
  if(rows.filter(c=>!c.auto).length>=COLLECTION_LIMIT||s.collections.length>=1000)return fail(429,'Collection limit reached.')
  const c:SavedCollection={...values,id:randomUUID().replaceAll('-',''),owner,created:now,updated:now,status:'private',entries:[]}
  s.collections.push(c);return done({collection:own(c,posts,audience)},true)
 }
 if(!validId(x.id))return fail(404,'Collection not found.')
 const c=rows.find(c=>c.id===x.id);if(!c)return fail(404,'Collection not found.')
 if(x.action==='delete'){
  if(c.auto)return fail(400,'Automatic collections cannot be deleted. Move or remove their posts instead.')
  s.collections=s.collections.filter(r=>r!==c);return done({deleted:true},true)
 }
 // Even restricted shelves can be removed/private, but a moderation restriction
 // cannot be used to recycle the same collection ID into a public shelf.
 if(x.action==='private'){
  if(c.status==='hidden')return fail(403,'This collection is already restricted and not public.')
  if(c.status==='private')return done({collection:own(c,posts,audience)})
  delete c.profileId;c.status='private';c.updated=Math.max(now,c.updated+1);return done({collection:own(c,posts,audience)},true)
 }
 if(c.status==='hidden')return fail(403,'This collection has been restricted by moderation.')
 if(x.action==='profileLink'){
  if(audience!=='adult'||c.status!=='approved'||c.auto?.kind==='saved'||typeof x.value!=='boolean')return fail(403,'Only approved public collections can appear on an adult profile.')
  if(x.value){if(!validPublicId(profileId)||!collectionPosts(c,posts,'guest').length)return fail(400,'Profile or public content unavailable.');c.profileId=profileId}else delete c.profileId
  return done({collection:own(c,posts,audience)},true)
 }
 if(x.action==='publish'){
  if(c.auto?.kind==='saved')return fail(403,'Save history is always private.')
  if(audience!=='adult')return fail(403,'Public collections are available to adult accounts only.')
  if(x.accept!==true)return fail(400,'Confirm that you want to make these selected posts public.')
  const safe=collectionPosts(c,posts,'guest')
  if(!publishableSavedCollection(c,safe))return fail(400,'Include 1–50 guest-safe posts in the collection. Remove unavailable or adults-only posts first.')
  if(c.status==='approved'||c.status==='pending')return done({collection:own(c,posts,audience)})
  if(x.showOnProfile===true){if(!validPublicId(profileId))return fail(400,'Complete your public profile first.');c.profileId=profileId}else delete c.profileId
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
   if(c.entries.length>=collectionLimit(c))return fail(429,'Collection is full.')
   addTo(c,ref)
  }else{
   if(!c.entries.some(r=>r.key===ref.key&&r.id===ref.id))return done({collection:own(c,posts,audience)})
   removeFrom(c,ref)
  }
 }else if(x.action==='copy'||x.action==='move'){
  if(!validId(x.targetId)||x.targetId===c.id)return fail(400,'Choose a different collection.')
  const target=rows.find(r=>r.id===x.targetId)
  if(!target)return fail(404,'Collection not found.')
  if(target.status==='hidden')return fail(403,'That collection is restricted.')
  const ref={id:x.postId,key:x.key}
  if(!validRef(ref)||!c.entries.some(r=>sameRef(r,ref)))return fail(404,'Post is not in this collection.')
  if(!findPost(posts,ref,audience))return fail(404,'Post unavailable.')
  const exists=target.entries.some(r=>sameRef(r,ref))
  if(!exists&&target.entries.length>=collectionLimit(target))return fail(429,'Destination collection is full.')
  if(!exists){addTo(target,ref);touch(target,now)}
  if(x.action==='move'){removeFrom(c,ref);touch(c,now)}
  return done({collections:mine(),targetId:target.id},!exists||x.action==='move')
 }else return fail(400,'Unknown action.')
 // A changed title/description or exact post selection needs fresh consent
 // and review. Nothing becomes public merely by saving or editing.
 delete c.profileId;c.status='private';c.updated=Math.max(now,c.updated+1)
 return done({collection:own(c,posts,audience)},true)
}
export async function updateSavedCollections(fn:(s:State)=>Promise<Result>|Result,options:{userId?:string;skipSync?:boolean}={}){
 for(let attempt=0;attempt<5;attempt++){
  const {state,etag,synced}=await readSavedCollections(options.userId,options.skipSync),res=await fn(state)
  if(!res.changed&&!(synced&&res.status===200))return res
  const data=JSON.stringify(state)
  if(Buffer.byteLength(data)>3_000_000)return fail(503,'Storage is temporarily full.')
  try{await put(PATH,data,{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return res}catch{if(attempt===4)throw Error('Could not save collection');await new Promise(r=>setTimeout(r,70*(attempt+1)))}
 }
 return fail(503,'Could not save collection.')
}
export async function syncUserCollections(userId:string){
 return updateSavedCollections(()=>done({ok:true}),{userId})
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
   if(c.status!=='pending'||!publishableSavedCollection(c,items))return fail(409,'Collection is not eligible for approval.')
   c.status='approved'
  }else if(action==='hide')c.status='hidden'
  else if(action==='restore'&&c.status==='hidden')c.status='private'
  else return fail(400,'Unknown action.')
  c.updated=Math.max(Date.now(),version+1);return done({ok:true},true)
 },{skipSync:action!=='approve'})
}
