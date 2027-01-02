'use client'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import type {ProfileDetails} from '../../lib/profile'
import type {Audience} from '../../lib/age'
import {channelHref} from '../../lib/account-hub'
import './connections-screen.css'

export type ConnectionView='following'|'followers'
type Row={id:string;kind:'member'|'source'|'collection';name:string;detail:string;href:string;avatar?:string;following:boolean}
type Member={id:string;name:string;username:string;avatar?:string;channelKey?:string;followed?:boolean}
const icons={back:'M20 12H4m7-7-7 7 7 7',home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',discover:'M3 9l2-3h14l2 3 1 9-3 2-4-4H9l-4 4-3-2 1-9zM7 10v4M5 12h4m5 0h1m2 0h1',post:'M12 5v14M5 12h14',communities:'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-3a5 5 0 0 1 10 0v3m0 0v-3a5 5 0 0 1 10 0v3',bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4'} as const
function Glyph({name}:{name:keyof typeof icons}){return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={icons[name]} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}
const label=(view:ConnectionView)=>view==='followers'?'Followers':'Following'
function Shell({view,identity,children,loading=false}:{view:ConnectionView;identity?:ProfileDetails;children:ReactNode;loading?:boolean}){
 const back=identity?.publicId&&/^[a-f0-9]{64}$/.test(identity.publicId)?'/profile/'+identity.publicId:'/account?view=profile'
 return <div className="accountHub connectionScreen" data-connections-view={view} aria-busy={loading}>
  <header className="connectionTop">
   <a className="connectionBack" href={back} aria-label="Go back" onClick={e=>window.aempyContextNavigation?.goBack(e.nativeEvent)}><Glyph name="back"/></a>
   <div className="connectionTopName"><h1 aria-label={label(view)}>{identity?.displayName||label(view)}</h1>{identity?<small>@{identity.username}</small>:<span className="connectionNameSkeleton" aria-hidden="true"/>}</div>
  </header>
  <nav className="connectionViewTabs" aria-label="Connections"><a href="/following" aria-current={view==='following'?'page':undefined}>Following</a><a href="/followers" aria-current={view==='followers'?'page':undefined}>Followers</a></nav>
  <section className="connectionRows" aria-label={label(view)+' list'}>{children}</section>
  <nav className="hubBottomNav" aria-label="Main navigation"><a href="/"><Glyph name="home"/><span>Home</span></a><a href="/discover"><Glyph name="discover"/><span>Discover</span></a><a className="hubBottomCreate" href="/create"><Glyph name="post"/><span>Post</span></a><a href="/communities"><Glyph name="communities"/><span>Communities</span></a><a href="/notifications"><Glyph name="bell"/><span>Notifications</span></a></nav>
 </div>
}
function RowsLoading(){return <div className="connectionSkeletonRows" aria-hidden="true">{[1,2,3].map(i=><div key={i} className="connectionSkeletonRow"><i/><span><i/><i/></span><i/></div>)}</div>}
export function ConnectionsLoading({view,status,onRetry,onSignOut}:{view:ConnectionView;status:string;onRetry?:()=>void;onSignOut?:()=>void}){
 return <Shell view={view} loading={!onRetry}>{onRetry?<div className="connectionMessage"><p role="status">{status}</p><button className="connectionRetry" type="button" onClick={onRetry}>Try again</button>{onSignOut&&<button type="button" onClick={onSignOut}>Sign out</button>}</div>:<><RowsLoading/><span className="connectionSr" role="status">{status}</span></>}</Shell>
}
function isMember(p:unknown):p is Member{
 const x=p as Member|null
 return !!x&&typeof x.name==='string'&&typeof x.username==='string'&&typeof x.id==='string'&&/^[a-f0-9]{64}$/.test(x.id)
}
function memberRow(p:Member,following:boolean):Row{
 return {id:p.id,kind:'member',name:p.name,detail:'@'+p.username,href:'/profile/'+p.id,following,avatar:p.avatar&&new RegExp('^/profile-avatar/'+p.id+'\\?v=\\d{1,8}$').test(p.avatar)?p.avatar:undefined}
}
function ConnectionRow({row,busy,onFollow}:{row:Row;busy:boolean;onFollow:()=>void}){
 const [photo,setPhoto]=useState<'pending'|'loaded'|'failed'>(row.avatar?'pending':'failed')
 return <div className="connectionScreenRow">
  <a className="connectionScreenIdentity" href={row.href}><span className="connectionScreenAvatar" aria-hidden="true">{photo==='failed'&&row.name.slice(0,1).toUpperCase()}{row.avatar&&photo!=='failed'&&<img src={row.avatar} alt="" loading="lazy" data-loaded={photo==='loaded'} onLoad={()=>setPhoto('loaded')} onError={()=>setPhoto('failed')}/>}</span><span className="connectionScreenName"><strong>{row.name}</strong><small>{row.detail}</small></span></a>
  <button className="connectionFollow" type="button" aria-label={(row.following?'Unfollow ':'Follow ')+row.name} aria-pressed={row.following} disabled={busy} onClick={onFollow}>{row.following?'Following':'Follow'}</button>
 </div>
}
export default function ConnectionsScreen({view,identity,userId,audience,getToken}:{view:ConnectionView;identity:ProfileDetails;userId:string;audience:Audience;getToken:()=>Promise<string|null>}){
 const [rows,setRows]=useState<Row[]>([]),[loading,setLoading]=useState(true),[failed,setFailed]=useState(false),[partial,setPartial]=useState(false),[nextOffset,setNextOffset]=useState<number|null>(null),[offset,setOffset]=useState(0),[limit,setLimit]=useState(30),[attempt,setAttempt]=useState(0),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState('')
 const ref=useRef(getToken);ref.current=getToken
 const scope=useRef(userId+':'+view);scope.current=userId+':'+view
 useEffect(()=>{
  const abort=new AbortController(),signal=abort.signal;setLoading(true);setFailed(false);setError('')
  if(!offset){setRows([]);setPartial(false);setNextOffset(null)}
  async function load(){
   if(view==='followers'&&audience!=='adult')return
   const token=await ref.current();if(signal.aborted)return;if(!token)throw Error('Sign in again.')
   async function request(path:string,body?:unknown){const r=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal});if(!r.ok)throw Error('Connections unavailable.');return r.json()}
   if(view==='followers'){
    const d=await request('/profiles/social/followers?offset='+offset)
    if(!Array.isArray(d.people)||!d.people.every(isMember)||!(d.nextOffset===null||Number.isSafeInteger(d.nextOffset)&&d.nextOffset>offset&&d.nextOffset<=30000))throw Error()
    if(!signal.aborted){setRows(old=>[...new Map([...(offset?old:[]),...d.people.map((m:Member)=>memberRow(m,m.followed===true))].map(row=>[row.kind+':'+row.id,row])).values()]);setNextOffset(d.nextOffset)}
   }else{
    const [social,source,reposts]=await Promise.allSettled([audience==='adult'?request('/profiles/social'):Promise.resolve({people:[]}),request('/subscriptions',{action:'read'}),request('/timeline',{action:'read'})])
    if(signal.aborted)return
    const members=social.status==='fulfilled'&&Array.isArray(social.value.people)?social.value.people.filter(isMember):[]
    const memberKeys=new Set(members.map((m:Member)=>m.channelKey))
    const legacy=source.status==='fulfilled'&&Array.isArray(source.value.channels)?source.value.channels.filter((c:{channel?:string;following?:boolean})=>c?.following&&typeof c.channel==='string'&&!memberKeys.has(c.channel)): []
    const collectionIds=reposts.status==='fulfilled'&&Array.isArray(reposts.value.following)?reposts.value.following.filter((x:unknown)=>typeof x==='string'&&/^[a-f0-9]{20}$/.test(x)):[]
    const all:Row[]=[...members.map((m:Member)=>memberRow(m,true)),...legacy.map((c:{channel:string})=>({id:c.channel,kind:'source' as const,name:c.channel,detail:'Content source',href:channelHref(c.channel),following:true})),...collectionIds.map((id:string)=>({id,kind:'collection' as const,name:'Player '+id.slice(0,7),detail:'Public collection',href:'/collections/player/'+encodeURIComponent(id),following:true}))]
    setRows([...new Map(all.map(row=>[row.kind+':'+row.id,row])).values()]);setPartial([social,source,reposts].some(x=>x.status==='rejected'))
   }
  }
  load().catch(()=>{if(!signal.aborted)setFailed(true)}).finally(()=>{if(!signal.aborted)setLoading(false)})
  return()=>abort.abort()
 },[userId,view,audience,offset,attempt])
 async function toggle(row:Row){
  if(busy)return;const k=row.kind+':'+row.id,target=!row.following,activeScope=scope.current;setBusy(k);setError('')
  try{
   const token=await ref.current();if(!token)throw Error('Sign in again to continue.')
   const endpoint=row.kind==='member'?'/profiles/social':row.kind==='source'?'/subscriptions':'/timeline'
   const body=row.kind==='member'?{profile:row.id,value:target}:row.kind==='source'?{action:'follow',name:row.id,value:target}:{action:'follow',id:row.id,value:target}
   const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'})
   const d=await r.json().catch(()=>null);if(!r.ok)throw Error(d?.error||'Could not update following. Try again.')
   if(scope.current!==activeScope)return
   setRows(old=>old.map(x=>x.kind===row.kind&&x.id===row.id?{...x,following:target}:x))
   try{localStorage.setItem('aempy-connections-revision',String(Date.now()))}catch{}
  }catch(e){if(scope.current===activeScope)setError(e instanceof Error?e.message:'Could not update following.')}
  finally{if(scope.current===activeScope)setBusy(null)}
 }
 return <Shell view={view} identity={identity} loading={loading}>
  {view==='followers'&&audience!=='adult'?<p className="connectionMessage">Member followers are available to eligible adult accounts.</p>:<>
   {rows.slice(0,view==='following'?limit:rows.length).map(row=><ConnectionRow key={row.kind+':'+row.id} row={row} busy={busy===row.kind+':'+row.id} onFollow={()=>toggle(row)}/>)}
   {error&&<p className="connectionMessage" role="status">{error}</p>}
   {loading&&<><RowsLoading/><span className="connectionSr" role="status">Loading {view}…</span></>}
   {!loading&&(failed||partial)&&<div className="connectionMessage"><p role="status">Some connections are unavailable.</p><button className="connectionRetry" onClick={()=>setAttempt(x=>x+1)}>Try again</button></div>}
   {!loading&&!failed&&!partial&&!rows.length&&nextOffset===null&&<div className="connectionEmpty"><strong>{view==='following'?'Not following anyone yet':'No followers to show yet'}</strong><p>{view==='following'?'Follow people and creators you enjoy.':'Your identifiable followers will appear here.'}</p></div>}
   {!loading&&!failed&&view==='followers'&&nextOffset!==null&&<button className="connectionMore" onClick={()=>setOffset(nextOffset)}>Show more followers</button>}
   {view==='following'&&rows.length>limit&&<button className="connectionMore" onClick={()=>setLimit(n=>n+30)}>Show more</button>}
  </>}
 </Shell>
}
