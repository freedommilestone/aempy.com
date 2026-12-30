import 'server-only'
import {get,put} from '@vercel/blob'
import {readDirectory} from './game-directory'
import {mediaTitles,mediaPath,mediaType} from './media-directory'
import {getPublicProfile} from './public-profile'
import type {Audience} from './age'
export type Entry={key:string;status:string;visible:boolean}
type Shelf={entries:Entry[];invites:boolean}
type State=Record<string,Shelf>
export type Title={key:string;name:string;kind:'game'|'show';label:string;href:string;art?:string}
const PATH='community/interest-library-v1.json'
export const profileKey=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const keyValid=(v:unknown):v is string=>typeof v==='string'&&/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(v)
export const statuses={game:['Playing','Played','Completed'],show:['Watching','Watched','Completed']}
export async function interestCatalog(){
 const directory=await readDirectory()
 // Do not permit writes against a partial catalog when reviewed submissions are unavailable.
 if(!directory.available)throw Error('Directory unavailable')
 const titles:Title[]=[...directory.games.map(g=>({key:'game:'+g.id,name:g.name,kind:'game' as const,label:g.genre,href:'/game/'+g.id,art:g.art||undefined})),...mediaTitles.map(t=>({key:'show:'+t.id,name:t.name,kind:'show' as const,label:mediaType(t),href:mediaPath(t)}))]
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
function safeRows(s:Shelf,catalog:Map<string,Title>,visibleOnly=false){
 return s.entries.flatMap(row=>{const title=catalog.get(row.key);return title&&(!visibleOnly||row.visible)?[{...title,status:row.status,visible:row.visible}]:[]})
}
export async function ownLibrary(id:string,audience:Audience){
 const [{data},catalog]=await Promise.all([read(),interestCatalog()])
 const s=shelf(data,id)
 return {entries:safeRows(s,catalog),catalog:[...catalog.values()],invites:audience==='adult'&&s.invites,canShare:audience==='adult',profile:id}
}
export async function publicLibrary(id:string){
 if(!profileKey(id))return {entries:[],invites:false}
 const [{data},catalog]=await Promise.all([read(),interestCatalog()])
 const s=shelf(data,id)
 const entries=safeRows(s,catalog,true).map(({visible,...row})=>row)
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
 if(x.action==='upsert'&&(!title||typeof x.status!=='string'||!statuses[title.kind].includes(x.status)||typeof x.visible!=='boolean'))return {status:400,error:'Select a listed title and a status.'}
 if(x.action==='delete'&&!keyValid(x.key))return {status:400,error:'Invalid title.'}
 if(x.action==='invites'&&typeof x.value!=='boolean')return {status:400,error:'Invalid preference.'}
 if(!['upsert','delete','invites'].includes(String(x.action)))return {status:400,error:'Invalid action.'}
 for(let i=0;i<5;i++){
  const {data,etag}=await read(),s=shelf(data,id)
  if(audience!=='adult'){s.entries=s.entries.map(e=>({...e,visible:false}));s.invites=false}
  if(x.action==='upsert'&&title){
   if(s.entries.length>=150&&!s.entries.some(r=>r.key===title.key))return {status:429,error:'Your library can contain up to 150 titles.'}
   s.entries=[{key:title.key,status:String(x.status),visible:audience==='adult'&&x.visible===true},...s.entries.filter(r=>r.key!==title.key)]
  }else if(x.action==='delete')s.entries=s.entries.filter(r=>r.key!==x.key)
  else if(x.action==='invites')s.invites=audience==='adult'&&x.value===true
  if(!s.entries.some(r=>r.visible))s.invites=false
  if(s.entries.length)data[id]=s;else delete data[id]
  const json=JSON.stringify(data)
  if(Buffer.byteLength(json)>3_000_000)return {status:503,error:'Library capacity reached. Try again later.'}
  try{await put(PATH,json,{access:'private',addRandomSuffix:false,contentType:'application/json',allowOverwrite:!!etag,ifMatch:etag});return {status:200,entries:safeRows(s,catalog),invites:s.invites,canShare:audience==='adult',profile:id}}catch(e){if(i===4)throw e}
 }
 throw Error('Library unavailable')
}
