import 'server-only'
import {randomBytes} from 'node:crypto'
import {get,put} from '@/lib/private-storage'
import {readDirectory} from './game-directory'
import {mediaTitles,mediaPath,mediaType} from './media-directory'
import {getPublicProfile,getPublicProfileCards} from './public-profile'
import type {Audience} from './age'
import coverData from '../app/entertainment/cover-art.json'
import {activityArtwork,activityHue} from './activity-emblem'
export type Entry={key:string;status:string;visible:boolean;version?:string;membershipOnly?:true;teenJoined?:true}
type Shelf={entries:Entry[];invites:boolean}
type State=Record<string,Shelf>
export type Title={key:string;name:string;kind:'game'|'show';label:string;href:string;art?:string;hue?:number}
const PATH='community/interest-library-v1.json'
export const profileKey=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
export const keyValid=(v:unknown):v is string=>typeof v==='string'&&/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(v)
const versionValid=(v:unknown):v is string=>typeof v==='string'&&/^(legacy|[a-f0-9]{32})$/.test(v)
export const badgePath=(id:string,key:string,version:string)=>'/profile/'+id+'/badge/'+encodeURIComponent(key)+'/'+version
export const badgeThread=(id:string,key:string,version:string)=>'badge:'+id+':'+key+':'+version
export function parseBadgeThread(value:unknown){
 if(typeof value!=='string')return null
 const m=value.match(/^badge:([a-f0-9]{64}):((?:game|show):[a-z0-9][a-z0-9-]{0,99}):(legacy|[a-f0-9]{32})$/)
 return m?{id:m[1],key:m[2],version:m[3],thread:value,href:badgePath(m[1],m[2],m[3])}:null
}
export const statuses={game:['Playing','Played','Completed'],show:['Watching','Watched','Completed']}
export async function interestCatalog(){
 const directory=await readDirectory()
 // Do not permit writes against a partial catalog when reviewed submissions are unavailable.
 if(!directory.available)throw Error('Directory unavailable')
 const titles:Title[]=[...directory.games.map(g=>({key:'game:'+g.id,name:g.name,kind:'game' as const,label:g.genre,href:'/game/'+g.id,art:activityArtwork(g.art),hue:activityHue('game:'+g.id)})),...mediaTitles.map(t=>({key:'show:'+t.id,name:t.name,kind:'show' as const,label:mediaType(t),href:mediaPath(t),art:activityArtwork((coverData.covers as Record<string,{url:string}>)[t.id]?.url),hue:activityHue('show:'+t.id)}))]
 return new Map(titles.map(t=>[t.key,t]))
}
const empty=():Shelf=>({entries:[],invites:false})
async function read(){
 const b=await get(PATH,{access:'private',useCache:false})
 const data:State=b?.stream?await new Response(b.stream).json():{}
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Library unavailable')
 return {data,etag:b?.blob.etag}
}
function shelf(data:State,id:string):Shelf{return Object.hasOwn(data,id)?data[id]:empty()}
function safeRows(s:Shelf,catalog:Map<string,Title>,visibleOnly=false,id?:string){
 return s.entries.flatMap(row=>{const title=catalog.get(row.key);return title&&(!visibleOnly||row.visible)?[{...title,status:row.status,visible:row.visible,version:versionValid(row.version)?row.version:'legacy',...(id&&row.visible&&!row.membershipOnly?{badgeHref:badgePath(id,row.key,versionValid(row.version)?row.version:'legacy')}:{})}]:[]})
}
export async function ownLibrary(id:string,audience:Audience){
 const [{data},catalog]=await Promise.all([read(),interestCatalog()])
 const s=shelf(data,id)
 return {entries:safeRows(s,catalog,false,id),catalog:[...catalog.values()],invites:audience==='adult'&&s.invites,canShare:audience==='adult',profile:id}
}
export async function publicLibrary(id:string){
 if(!profileKey(id))return {entries:[],invites:false}
 const [{data},catalog]=await Promise.all([read(),interestCatalog()])
 const s=shelf(data,id)
 const entries=safeRows(s,catalog,true,id).map(({visible,...row})=>row)
 return {entries,invites:s.invites&&entries.length>0}
}
export async function peopleForTitle(key:string,viewer:string){
 const [{data},catalog]=await Promise.all([read(),interestCatalog()])
 const title=catalog.get(key)
 if(!title)return null
 const choices=Object.entries(data).filter(([id,s])=>id!==viewer&&profileKey(id)&&s.entries.some(r=>r.key===key&&r.visible)).slice(0,30)
 const people=(await Promise.all(choices.map(async([id,s])=>{try{const profile=await getPublicProfile(id);const row=s.entries.find(r=>r.key===key&&r.visible);return profile&&row?{id,name:profile.displayName,username:profile.username,avatar:profile.avatarUrl,status:row.status}:null}catch{return null}}))).filter(Boolean)
 return {title,people}
}
// Player faces are drawn only from explicitly shared self-reported activity
// badges, never from signup preferences, private watch history or hidden titles.
// The calling API must verify an adult member before using this function.
async function titleActivityCards(keys:string[],viewer:string,kind:Title['kind']){
 const requested=[...new Set(keys)]
 if(!profileKey(viewer)||requested.length<1||requested.length>24||requested.some(key=>!keyValid(key)||!key.startsWith(kind+':')))throw Error('Invalid game selection.')
 const [{data},catalog]=await Promise.all([read(),interestCatalog()])
 const candidates=new Map(requested.filter(key=>catalog.get(key)?.kind===kind).map(key=>[key,[] as {id:string;status:string}[]]))
 for(const [id,s] of Object.entries(data)){
  if(id===viewer||!profileKey(id)||!Array.isArray(s?.entries))continue
  for(const row of s.entries){
   const list=candidates.get(row.key)
   if(list&&list.length<6&&row.visible===true&&statuses[kind].includes(row.status)&&!list.some(p=>p.id===id))list.push({id,status:row.status})
  }
 }
 const ids=[...new Set([...candidates.values()].flatMap(list=>list.map(p=>p.id)))]
 // Reuse the bounded public-profile lookup. Failed reads fail closed; no
 // placeholder members, private records, birthdates or inferred totals.
 const profiles=new Map<string,Awaited<ReturnType<typeof getPublicProfileCards>>[number]>()
 for(let i=0;i<ids.length;i+=30)for(const profile of await getPublicProfileCards(ids.slice(i,i+30)))profiles.set(profile.id,profile)
 return Object.fromEntries([...candidates].map(([key,list])=>[key,list.flatMap(row=>{
  const profile=profiles.get(row.id)
  return profile?[{id:profile.id,name:profile.name,username:profile.username,avatar:profile.avatar,status:row.status}]:[]
 }).slice(0,3)]))
}
export const gamePlayerCards=(keys:string[],viewer:string)=>titleActivityCards(keys,viewer,'game')
export const showViewerCards=(keys:string[],viewer:string)=>titleActivityCards(keys,viewer,'show')
export async function canInvite(id:string){
 if(!profileKey(id)||!await getPublicProfile(id))return false
 const [{data},catalog]=await Promise.all([read(),interestCatalog()])
 const s=shelf(data,id)
 return s.invites&&safeRows(s,catalog,true).length>0
}
export async function editLibrary(id:string,audience:Audience,x:Record<string,unknown>){
 if(!profileKey(id)||audience==='guest')return {status:403,error:'Confirm your age first.'}
 const catalog=await interestCatalog()
 const title=keyValid(x.key)?catalog.get(x.key):undefined
 if(x.action==='add'&&(!title||Object.keys(x).some(k=>!['action','key','visible'].includes(k))||x.visible!==undefined&&typeof x.visible!=='boolean'))return {status:400,error:'Select a listed title.'}
 if(x.action==='visibility'&&(!title||typeof x.visible!=='boolean'||Object.keys(x).some(k=>!['action','key','visible'].includes(k))))return {status:400,error:'Select a badge and visibility.'}
 if(x.action==='visibility'&&x.visible===true&&audience!=='adult')return {status:403,error:'Public badges are available to adult accounts.'}
 if(x.action==='upsert'&&(!title||typeof x.status!=='string'||!statuses[title.kind].includes(x.status)||typeof x.visible!=='boolean'))return {status:400,error:'Select a listed title and a status.'}
 if(x.action==='delete'&&!keyValid(x.key))return {status:400,error:'Invalid title.'}
 if(x.action==='invites'&&typeof x.value!=='boolean')return {status:400,error:'Invalid preference.'}
 if(!['add','upsert','visibility','delete','invites'].includes(String(x.action)))return {status:400,error:'Invalid action.'}
 for(let i=0;i<5;i++){
  const {data,etag}=await read(),s=shelf(data,id)
  let addedKey:string|undefined
  if(audience!=='adult'){s.entries=s.entries.map(e=>({...e,visible:false}));s.invites=false}
  if((x.action==='upsert'||x.action==='add')&&title){
   if(s.entries.length>=150&&!s.entries.some(r=>r.key===title.key))return {status:429,error:'Your library can contain up to 150 titles.'}
   const previous=s.entries.find(r=>r.key===title.key)
   // One-tap adds are idempotent and never replace existing status, visibility or version.
   if(x.action==='add'&&previous&&audience==='adult')return {status:200,entries:safeRows(s,catalog,false,id),invites:s.invites,canShare:true,profile:id,addedKey:null}
   if(!previous)addedKey=title.key
   const version=previous?(versionValid(previous.version)?previous.version:'legacy'):randomBytes(16).toString('hex')
   s.entries=[{key:title.key,status:x.action==='add'?(previous?.status||(title.kind==='game'?'Played':'Watched')):String(x.status),visible:audience==='adult'&&x.visible===true,version,...(previous?.membershipOnly?{membershipOnly:true as const}:{}),...(previous?.teenJoined?{teenJoined:true as const}:{})},...s.entries.filter(r=>r.key!==title.key)]
  }else if(x.action==='visibility'&&title){
   const previous=s.entries.find(r=>r.key===title.key)
   if(!previous)return {status:404,error:'Badge not found.'}
   s.entries=s.entries.map(r=>r.key===title.key?{...r,visible:audience==='adult'&&x.visible===true}:r)
  }else if(x.action==='delete')s.entries=s.entries.filter(r=>r.key!==x.key)
  else if(x.action==='invites')s.invites=audience==='adult'&&x.value===true
  if(!s.entries.some(r=>r.visible))s.invites=false
  if(s.entries.length)data[id]=s;else delete data[id]
  const json=JSON.stringify(data)
  if(Buffer.byteLength(json)>3_000_000)return {status:503,error:'Library capacity reached. Try again later.'}
  try{await put(PATH,json,{access:'private',addRandomSuffix:false,contentType:'application/json',allowOverwrite:!!etag,ifMatch:etag});return {status:200,entries:safeRows(s,catalog,false,id),invites:s.invites,canShare:audience==='adult',profile:id,addedKey:addedKey??null}}catch(e){if(i===4)throw e}
 }
 throw Error('Library unavailable')
}

export async function sharedBadge(thread:string){
 const parsed=parseBadgeThread(thread);if(!parsed)return null
 const [{data},catalog,profile]=await Promise.all([read(),interestCatalog(),getPublicProfile(parsed.id)])
 const row=shelf(data,parsed.id).entries.find(r=>r.key===parsed.key&&r.visible&&!r.membershipOnly&&(versionValid(r.version)?r.version:'legacy')===parsed.version),title=catalog.get(parsed.key)
 return row&&title&&profile?{...parsed,title,status:row.status,owner:{id:parsed.id,name:profile.displayName,username:profile.username,avatar:profile.avatarUrl}}:null
}


// The existing, versioned private shelf is the sole roster. Legacy public
// activity is already a community membership; private activity stays private.
// New memberships do not create a badge discussion or payment thread.
export async function titleMembership(key:string,id:string,audience:Audience='adult'){
 const [{data},catalog]=await Promise.all([read(),interestCatalog()])
 const title=catalog.get(key);if(!title)return null
 const entry=shelf(data,id).entries.find(r=>r.key===key)
 return {title,joined:(audience==='teen'?entry?.teenJoined===true:entry?.visible===true)&&!!entry&&statuses[title.kind].includes(entry.status),privateMembership:audience==='teen'}
}
export async function setTitleMembership(id:string,key:string,joined:boolean,audience:Audience='adult'){
 const catalog=await interestCatalog(),title=catalog.get(key)
 if(!profileKey(id)||!title)return {status:404,error:'Community unavailable.'}
 for(let i=0;i<5;i++){
  const {data,etag}=await read(),s=shelf(data,id),previous=s.entries.find(r=>r.key===key)
  const active=(audience==='teen'?previous?.teenJoined===true:previous?.visible===true)&&!!previous&&statuses[title.kind].includes(previous.status)
  if(active===joined)return {status:200}
  if(joined){
   if(s.entries.filter(r=>r.visible||r.teenJoined).length>=150)return {status:429,error:'You can join up to 150 title communities.'}
   // An explicitly private old badge must not reappear as a paid badge just
   // because its owner now chooses to join the community.
   const version=previous?(versionValid(previous.version)?previous.version:'legacy'):randomBytes(16).toString('hex')
   s.entries=[{...previous,key,status:previous?.status&&!!previous&&statuses[title.kind].includes(previous.status)?previous.status:title.kind==='game'?'Playing':'Watching',visible:audience==='adult',version,membershipOnly:true,...(audience==='teen'?{teenJoined:true as const}:{teenJoined:undefined})},...s.entries.filter(r=>r.key!==key)]
  }else{
   // Preserve historical activity and receipt identity, and do not leave
   // independently joined parties when leaving their larger community.
   s.entries=s.entries.map(r=>r.key===key?{...r,visible:false,teenJoined:undefined}:r)
  }
  if(!s.entries.some(r=>r.visible))s.invites=false
  if(s.entries.length)data[id]=s;else delete data[id]
  const json=JSON.stringify(data)
  if(Buffer.byteLength(json)>3_000_000)return {status:503,error:'Community membership temporarily unavailable.'}
  try{await put(PATH,json,{access:'private',addRandomSuffix:false,contentType:'application/json',allowOverwrite:!!etag,ifMatch:etag});return {status:200}}catch(e){if(i===4)throw e}
 }
 throw Error('Community membership unavailable')
}
export const titleCommunityPath=(key:string)=>'/communities/title/'+encodeURIComponent(key)
export async function sharedTitleKeys(id:string,audience:Audience='adult'){
 if(!profileKey(id))return new Set<string>()
 const {data}=await read()
 return new Set(shelf(data,id).entries.filter(r=>(audience==='teen'?r.teenJoined===true:r.visible===true)&&keyValid(r.key)&&statuses[r.key.startsWith('game:')?'game':'show'].includes(r.status)).map(r=>r.key))
}
export async function titleCommunities(id:string,audience:Audience='adult'){
 const [keys,catalog]=await Promise.all([sharedTitleKeys(id,audience),interestCatalog()])
 return [...keys].flatMap(key=>catalog.has(key)?[catalog.get(key)!]:[])
}
export async function titleCommunityPeople(key:string,viewer:string,audience:Audience='adult'){
 const [{data},catalog]=await Promise.all([read(),interestCatalog()])
 const title=catalog.get(key);if(!title)return null
 const mine=shelf(data,viewer).entries.find(r=>r.key===key),kind=title.kind
 if(audience==='teen')return {title,joined:mine?.teenJoined===true&&statuses[kind].includes(mine.status),privateMembership:true,people:[]}
 const rows=Object.entries(data).flatMap(([id,s])=>{
  const row=profileKey(id)&&Array.isArray(s?.entries)?s.entries.find(r=>r.key===key&&r.visible===true&&statuses[kind].includes(r.status)):undefined
  return row?[{id,status:row.status,invites:s.invites===true}]:[]
 })
 // Only show existing profiles. The count is based on shared badges, not
 // private watch history, and the bounded sample is for signed-in adults.
 const people=[]
 const sample=rows.filter(r=>r.id!==viewer).slice(0,30)
 const cards=new Map((await getPublicProfileCards(sample.map(r=>r.id))).map(p=>[p.id,p]))
 for(const row of sample){const card=cards.get(row.id);if(card)people.push({...card,status:row.status,invites:row.invites})}
 return {title,joined:mine?.visible===true&&statuses[kind].includes(mine.status),hasPrivateBadge:!!mine&&!mine.visible,memberCount:rows.length,people}
}

// One scan of the private membership shelf for the viewer's joined titles.
// Only explicitly public memberships are eligible. The preview uses existing
// public profile cards for other members, never the viewer or private activity.
export async function joinedCommunityMemberPreviews(viewer:string){
 return memberPreviews(viewer,(await read()).data)
}
async function memberPreviews(viewer:string,data:State){
 const keys=new Set(shelf(data,viewer).entries.filter(r=>r.visible===true&&keyValid(r.key)&&statuses[r.key.startsWith('game:')?'game':'show'].includes(r.status)).map(r=>r.key))
 const groups=new Map([...keys].map(key=>[key,{memberCount:0,ids:[] as string[]}]))
 const entries=Object.entries(data).sort(([a],[b])=>a.localeCompare(b))
 for(const [id,s] of entries){
  if(id===viewer||!profileKey(id)||!Array.isArray(s?.entries))continue
  const seen=new Set<string>()
  for(const r of s.entries){
   const group=groups.get(r?.key)
   if(!group||seen.has(r.key)||r.visible!==true||!statuses[r.key.startsWith('game:')?'game':'show'].includes(r.status))continue
   seen.add(r.key);group.memberCount++
   if(group.ids.length<4)group.ids.push(id)
  }
 }
 const ids=[...new Set([...groups.values()].flatMap(g=>g.ids))]
 const batches=Array.from({length:Math.ceil(ids.length/30)},(_,i)=>ids.slice(i*30,i*30+30))
 const cards=new Map<string,Awaited<ReturnType<typeof getPublicProfileCards>>[number]>()
 for(let i=0;i<batches.length;i+=4)for(const batch of await Promise.all(batches.slice(i,i+4).map(getPublicProfileCards)))for(const card of batch)cards.set(card.id,card)
 return Object.fromEntries([...groups].map(([key,g])=>[key,{memberCount:g.memberCount,people:g.ids.flatMap(id=>cards.has(id)?[cards.get(id)!]:[])}]))
}

// Use one consistent shelf snapshot for memberships and avatar previews.
export async function joinedCommunityDirectory(viewer:string,withPreviews:boolean,audience:Audience='adult'){
 const [{data},catalog]=await Promise.all([read(),interestCatalog()])
 const keys=new Set(shelf(data,viewer).entries.filter(r=>(audience==='teen'?r.teenJoined===true:r.visible===true)&&keyValid(r.key)&&statuses[r.key.startsWith('game:')?'game':'show'].includes(r.status)).map(r=>r.key))
 const titleCommunities=[...keys].flatMap(key=>catalog.has(key)?[catalog.get(key)!]:[])
 if(!withPreviews||audience==='teen')return {titleCommunities,...(audience==='teen'?{privateMembership:true}:{})}
 // An optional profile preview must never prevent the memberships from loading.
 let timer:ReturnType<typeof setTimeout>|undefined
 const memberPreviewsResult=await Promise.race([memberPreviews(viewer,data).catch(()=>null),new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),1200)})]).finally(()=>clearTimeout(timer))
 return {titleCommunities,memberPreviews:memberPreviewsResult}
}

// Full roster is joined-community-only, paginated by stable public profile
// ID. Re-check membership and visibility on every page; a stale cursor is
// harmless even when someone joined or left after the preceding request.
export async function joinedCommunityRoster(key:string,viewer:string,after?:string){
 const [{data},catalog]=await Promise.all([read(),interestCatalog()])
 const title=catalog.get(key)
 if(!title)return {status:404 as const,error:'Community unavailable.'}
 const eligible=(s:Shelf)=>Array.isArray(s?.entries)&&s.entries.some(r=>r?.key===key&&r.visible===true&&statuses[title.kind].includes(r.status))
 if(!eligible(shelf(data,viewer)))return {status:403 as const,error:'Join this community to browse its members.'}
 const ids=Object.entries(data).filter(([id,s])=>id!==viewer&&profileKey(id)&&eligible(s)).map(([id])=>id).sort()
 const page=ids.filter(id=>!after||id>after).slice(0,30)
 const people=await getPublicProfileCards(page)
 const last=page.at(-1)
 return {status:200 as const,title,memberCount:ids.length,people,nextCursor:last&&ids.some(id=>id>last)?last:null}
}
