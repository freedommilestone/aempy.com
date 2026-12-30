'use client'
import {useEffect,useRef,useState} from 'react'

export type Connection={id:string;name:string;detail:string;href:string;avatar?:string}
type Member={id:string;name:string;username:string;avatar?:string}
type FollowersResult={people:Connection[];linkedCount:number;nextOffset:number|null}
function validMember(p:unknown):p is Member{
 const x=p as Member|null
 return !!x&&typeof x.name==='string'&&typeof x.username==='string'&&/^[a-f0-9]{64}$/.test(x.id)
}
export function memberConnection(p:Member):Connection{
 return {id:'profile:'+p.id,name:p.name,detail:'@'+p.username,href:'/profile/'+p.id,avatar:p.avatar&&new RegExp('^/profile-avatar/'+p.id+'\\?v=\\d{1,8}$').test(p.avatar)?p.avatar:undefined}
}
function ConnectionRow({row}:{row:Connection}){
 return <a className="connectionRow" href={row.href}><span className="connectionAvatar" aria-hidden="true">{row.name.slice(0,1).toUpperCase()}{row.avatar&&<img src={row.avatar} alt="" loading="lazy" onError={e=>{e.currentTarget.hidden=true}}/>}</span><span className="connectionName"><strong>{row.name}</strong><small>{row.detail}</small></span><span className="connectionOpen">View <span aria-hidden="true">›</span></span></a>
}
export default function ConnectionsPanel({userId,audience,following,followingCount,followersCount,followingReady,followingLoading,getToken,onRetry}:{userId:string;audience:'adult'|'teen'|'guest';following:Connection[];followingCount:string;followersCount:string;followingReady:boolean;followingLoading:boolean;getToken:()=>Promise<string|null>;onRetry:()=>void}){
 const [view,setView]=useState<'following'|'followers'>(()=>typeof window!=='undefined'&&new URLSearchParams(location.search).get('view')==='followers'?'followers':'following'),[query,setQuery]=useState(''),[limit,setLimit]=useState(30)
 const [result,setResult]=useState<FollowersResult|null>(null),[loading,setLoading]=useState(false),[failed,setFailed]=useState(false),[attempt,retry]=useState(0),[offset,setOffset]=useState(0)
 const tokenRef=useRef(getToken);tokenRef.current=getToken
 const [searchOpen,setSearchOpen]=useState(false),searchRef=useRef<HTMLInputElement>(null),searchButton=useRef<HTMLButtonElement>(null)
 useEffect(()=>{if(searchOpen)searchRef.current?.focus()},[searchOpen])
 useEffect(()=>{
  function readView(){setView(new URLSearchParams(location.search).get('view')==='followers'?'followers':'following');setQuery('');setSearchOpen(false);setLimit(30);setOffset(0);setResult(null)}
  window.addEventListener('popstate',readView);return()=>window.removeEventListener('popstate',readView)
 },[])
 useEffect(()=>{
  if(view!=='followers'||audience!=='adult')return
  const controller=new AbortController();let active=true
  setLoading(true);setFailed(false)
  async function load(){
   const token=await tokenRef.current();if(!token)throw Error()
   const r=await fetch('/profiles/social/followers?offset='+offset,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
   if(!r.ok)throw Error()
   const d=await r.json()
   if(!Array.isArray(d.people)||!d.people.every(validMember)||!Number.isSafeInteger(d.linkedCount)||d.linkedCount<0||!(d.nextOffset===null||Number.isSafeInteger(d.nextOffset)&&d.nextOffset>offset&&d.nextOffset<=30000))throw Error()
   if(active)setResult(old=>({people:[...new Map([...(offset?old?.people||[]:[]),...d.people.map(memberConnection)].map(x=>[x.id,x])).values()],linkedCount:d.linkedCount,nextOffset:d.nextOffset}))
  }
  load().catch(()=>{if(active)setFailed(true)}).finally(()=>{if(active)setLoading(false)})
  return()=>{active=false;controller.abort()}
 },[view,userId,audience,offset,attempt])
 function select(e:React.MouseEvent<HTMLAnchorElement>,next:'following'|'followers'){
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
  e.preventDefault();if(next===view)return
  setView(next);setQuery('');setSearchOpen(false);setLimit(30)
  if(next==='followers'){setResult(null);setOffset(0)}
  window.history.pushState(null,'',next==='followers'?'/following?view=followers':'/following')
 }
 const filter=query.trim().toLowerCase(),matching=following.filter(p=>!filter||(p.name+' '+p.detail).toLowerCase().includes(filter))
 return <section className="connectionsPage">
  <a className="hubTextButton connectionsBack" href="/account">← Account</a>
  <div className="connectionsHeader"><div><p className="hubEyebrow">YOUR CONNECTIONS</p><h1>Following &amp; followers</h1><p>Find the people and creators in your network.</p></div><a className="hubSecondary" href="/?feed=following">Following feed →</a></div>
  <nav className="connectionsTabs" aria-label="Connections"><a href="/following" aria-current={view==='following'?'page':undefined} onClick={e=>select(e,'following')}><strong>{followingCount}</strong> Following</a><a href="/following?view=followers" aria-current={view==='followers'?'page':undefined} onClick={e=>select(e,'followers')}><strong>{followersCount}</strong> Followers</a></nav>
  <div className="hubPanel connectionsList">
   {view==='following'?<>
    <div className="connectionsListHead"><h2>People &amp; sources you follow</h2><div className="connectionsSearchTools"><span>{matching.length?Math.min(matching.length,limit)+' shown':''}</span><button type="button" ref={searchButton} className="connectionsSearchToggle" aria-label="Search following" aria-expanded={searchOpen} aria-controls="connectionsSearchPanel" onClick={()=>setSearchOpen(v=>!v)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg></button></div></div>
    <label id="connectionsSearchPanel" className="connectionsSearch" hidden={!searchOpen}><svg className="connectionsSearchIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input ref={searchRef} type="search" onKeyDown={e=>{if(e.key==='Escape'){setSearchOpen(false);searchButton.current?.focus()}}} value={query} onChange={e=>{setQuery(e.target.value);setLimit(30)}} placeholder="Search your following" aria-label="Search following"/></label>
    {!followingReady&&<p className="connectionsNote" role="status">{followingLoading?'Loading connections…':<>Some following records are unavailable. <button type="button" className="hubTextButton" onClick={onRetry}>Try again</button></>}</p>}
    {matching.slice(0,limit).map(row=><ConnectionRow key={row.id} row={row}/>)}
    {matching.length>limit&&<button className="hubSecondary" onClick={()=>setLimit(n=>n+30)}>Show more</button>}
    {!matching.length&&followingReady&&<div className="connectionsEmpty"><h3>{filter?'No matching connections':followingCount!=='0'?'No identifiable connections to show':'Not following anyone yet'}</h3><p>{filter?'Try another name or username.':followingCount!=='0'?'Some older or unavailable profiles may not have a visible name.':'Follow accounts and creators to personalize your feed.'}</p>{!filter&&<a className="hubSecondary" href="/discover">Discover more →</a>}</div>}
   </>:<>
    <div className="connectionsListHead"><h2>People who follow you</h2><span>{result?.people.length?result.people.length+' shown':''}</span></div>
    {audience!=='adult'?<p className="connectionsNote">Member follower profiles are available to eligible adult accounts.</p>:<>
     <p className="connectionsNote">Only you can see this list. Older anonymous follows or unavailable member profiles may count in your total without a visible name.</p>
     {result?.people.map(row=><ConnectionRow key={row.id} row={row}/>)}
     {failed?<p role="status" className="connectionsNote">Followers could not be loaded. <button className="hubTextButton" onClick={()=>retry(n=>n+1)}>Try again</button></p>:loading||!result?<p role="status" className="connectionsNote">Loading followers…</p>:result&&!result.people.length&&result.nextOffset===null?<div className="connectionsEmpty"><h3>No identifiable followers to show yet</h3><p>When a member follows your profile, they can appear here.</p></div>:null}
     {result?.nextOffset!=null&&!loading&&!failed&&<button className="hubSecondary" onClick={()=>setOffset(result.nextOffset!)}>Show more followers</button>}
    </>}
   </>}
  </div>
 </section>
}
