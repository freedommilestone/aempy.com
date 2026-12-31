'use client'

import {useEffect,useRef,useState,type CSSProperties} from 'react'
import {activityArtwork,activityHue,activityInitials} from '../../lib/activity-emblem'

type Title={key:string;name:string;kind:'game'|'show';label:string;href:string;art?:string}
type Badge=Title&{status:string;visible:boolean;badgeHref?:string;version?:string}
type Library={entries:Badge[];catalog:Title[];canShare:boolean;invites:boolean;profile:string}
const statuses={game:['Playing','Played','Completed'],show:['Watching','Watched','Completed']}
function Cover({title}:{title:Title}){
 const src=activityArtwork(title.art)
 return <span className="myBadgeCover activityEmblem" data-emblem-key={title.key} style={{'--badge-hue':activityHue(title.key)} as CSSProperties} aria-hidden="true"><span className="activityEmblemFace"><strong>{activityInitials(title.name)}</strong>{src&&<img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.hidden=true}}/>}</span></span>
}

export function ProfileBadgePreview({getToken,onOpen}:{getToken:()=>Promise<string|null>;onOpen:()=>void}){
 const ref=useRef(getToken);ref.current=getToken
 const [rows,setRows]=useState<Badge[]|null>(null)
 useEffect(()=>{
  let active=true,controller:AbortController|undefined
  async function load(){
   controller?.abort();const request=new AbortController();controller=request
   try{
    const token=await ref.current();if(!token||request.signal.aborted)return
    const response=await fetch('/interests/api?summary=1',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:request.signal})
    const result=await response.json()
    if(active&&!request.signal.aborted&&token===await ref.current()&&response.ok&&Array.isArray(result.entries))setRows(result.entries)
   }catch{}
  }
  load()
  const refresh=()=>{if(!document.hidden)load()}
  window.addEventListener('pageshow',refresh);document.addEventListener('visibilitychange',refresh)
  return()=>{active=false;controller?.abort();window.removeEventListener('pageshow',refresh);document.removeEventListener('visibilitychange',refresh)}
 },[])
 if(!rows?.length)return null
 return <section className="hubPanel myProfileBadgeShelf" aria-label="Your activity badges">
  <div className="hubTitle"><h2>Activity badges <span className="hubCount">{rows.length}</span></h2><a className="hubTextButton" href="/account?view=profile&section=interests" onClick={e=>{if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onOpen()}}}>All badges →</a></div>
  <div className="myProfileBadgeStrip">{rows.slice(0,6).map(t=><a key={t.key} href={t.visible&&t.badgeHref?t.badgeHref:'/account?view=profile&section=interests'} className="myProfileBadgeTile" onClick={e=>{if(!t.visible&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onOpen()}}}><Cover title={t}/><strong>{t.name}</strong><small>{t.visible?'Public':'Private'}</small></a>)}</div>
 </section>
}

export default function ProfileInterests({getToken,add}:{getToken:()=>Promise<string|null>;add?:string}){
 const tokenRef=useRef(getToken);tokenRef.current=getToken
 const mutation=useRef<AbortController|null>(null)
 const [data,setData]=useState<Library|null>(null)
 const [problem,setProblem]=useState('')
 const [notice,setNotice]=useState('')
 const [celebration,setCelebration]=useState<Badge|null>(null)
 const [busy,setBusy]=useState(false)
 const [loading,setLoading]=useState(true)
 const [retry,setRetry]=useState(0)
 const [open,setOpen]=useState(!!add)
 const [search,setSearch]=useState('')
 const [kind,setKind]=useState<'all'|'game'|'show'>('all')
 const [selectedStatus,setSelectedStatus]=useState<Record<string,string>>({})
 const input=useRef<HTMLInputElement>(null)
 const trigger=useRef<HTMLButtonElement>(null)
 async function api(controller:AbortController,body?:Record<string,unknown>){
  const token=await tokenRef.current()
  if(!token||controller.signal.aborted)throw Error('Sign in to manage your activity.')
  const response=await fetch('/interests/api',{cache:'no-store',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{}),signal:controller.signal})
  const result=await response.json()
  if(controller.signal.aborted||token!==await tokenRef.current())throw Error('Your session changed. Please try again.')
  if(!response.ok)throw Error(result.error||'Activity temporarily unavailable.')
  if(!Array.isArray(result.entries))throw Error('Activity temporarily unavailable.')
  return result
 }
 useEffect(()=>{
  const controller=new AbortController()
  setLoading(true);setProblem('');setData(null);setCelebration(null)
  api(controller).then((value:Library)=>{
   if(controller.signal.aborted)return
   if(!Array.isArray(value.catalog))throw Error('Activity catalog unavailable.')
   setData(value)
   if(add){
    const match=value.catalog.find(t=>t.key===add)
    if(match){
     setSearch(match.name)
     // A title-page Played/Watched action prepares a private draft, never writes automatically.
     if(!value.entries.some(entry=>entry.key===match.key))
      setSelectedStatus(old=>({...old,[match.key]:old[match.key]|| (match.kind==='game'?'Played':'Watched')}))
    }
   }
  }).catch(e=>{if(!controller.signal.aborted)setProblem(e.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
  return()=>{controller.abort();mutation.current?.abort();mutation.current=null}
 },[retry,add])
 useEffect(()=>{
  if(!celebration)return
  const timer=setTimeout(()=>setCelebration(null),4500)
  return()=>clearTimeout(timer)
 },[celebration])
 async function change(body:Record<string,unknown>){
  if(mutation.current||!data)return
  const controller=new AbortController();mutation.current=controller;setBusy(true);setProblem('');setNotice('');setCelebration(null)
  try{
   const result=await api(controller,body)
   if(controller.signal.aborted)return
   setData(old=>old?{...old,entries:result.entries,canShare:result.canShare,invites:result.invites}:null)
   // The successful compare-and-swap result identifies the new creation.
   // Do not celebrate edits, concurrent duplicate adds, or failed writes.
   const added=body.action==='upsert'&&result.addedKey===body.key?result.entries.find((entry:Badge)=>entry.key===result.addedKey):null
   if(added)setCelebration(added)
   else setNotice(body.action==='delete'?'Activity removed.':body.action==='invites'?'Invitation preference saved.':'Activity updated.')
   if(body.action==='upsert'&&!data.entries.some(entry=>entry.key===body.key))setSearch('')
  }catch(e){if(!controller.signal.aborted)setProblem(e instanceof Error?e.message:'Could not update activity.')}
  finally{if(mutation.current===controller){mutation.current=null;setBusy(false)}}
 }
 function toggle(){
  setOpen(v=>!v)
  if(open){setSearch('');setKind('all');trigger.current?.focus()}
  else requestAnimationFrame(()=>input.current?.focus())
 }
 const query=search.trim().toLowerCase()
 const existing=new Set(data?.entries.map(e=>e.key))
 const results=data&&query?data.catalog.filter(t=>t.name.toLowerCase().includes(query)&&!existing.has(t.key)).slice(0,12):[]
 const entries=data?.entries.filter(t=>kind==='all'||t.kind===kind)||[]
 return <section className="hubPanel myProfileInterests" aria-label="My Activity">
  <div className="hubTitle"><div><h2>My Activity</h2><p>Log the games you play and shows you watch. Share a badge to help people find you.</p></div><button ref={trigger} type="button" className="hubPrimary" aria-expanded={open} aria-controls="myInterestSearch" onClick={toggle} disabled={!data}>＋ Log activity</button></div>
  {problem&&<div className="hubStatus" role="alert">{problem} {!data&&!loading&&<button type="button" onClick={()=>setRetry(n=>n+1)}>Try again</button>}</div>}
  {notice&&<p role="status" className="myBadgeNotice">{notice}</p>}
  <div className="myBadgeSrOnly" role="status" aria-live="polite" aria-atomic="true">{celebration?'Activity badge added: '+celebration.name+', '+celebration.status+', '+(celebration.visible?'public':'private')+'.':''}</div>
  {celebration&&<div className="myBadgeUnlock" key={celebration.key+':'+(celebration.version||'new')} data-badge-unlocked={celebration.key}>
   <div className="myBadgeUnlockArt" aria-hidden="true">
    <span className="myBadgeUnlockSpark sparkOne"/><span className="myBadgeUnlockSpark sparkTwo"/><span className="myBadgeUnlockSpark sparkThree"/>
    <Cover title={celebration}/>
    <span className="myBadgeUnlockSeal"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="M6 12.5 10 16.5 18 8.5" stroke="#172514" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
   </div>
   <div className="myBadgeUnlockCopy" aria-hidden="true"><strong>Activity badge added!</strong><span>{celebration.name}</span><small>{celebration.status} · {celebration.visible?'Public badge':'Private badge'}</small></div>
   <button className="myBadgeUnlockClose" type="button" aria-label="Dismiss activity badge confirmation" onClick={()=>setCelebration(null)}>×</button>
  </div>}
  {loading&&<p role="status">Loading your activity…</p>}
  {data&&<>
   <div id="myInterestSearch" hidden={!open} className="myInterestSearch" onKeyDown={e=>{if(e.key==='Escape'&&open){e.stopPropagation();toggle()}}}>
    <label>Find a game or show<input ref={input} type="search" value={search} placeholder="Search games, anime, movies" onChange={e=>setSearch(e.target.value)} autoComplete="off"/></label>
    <label>Filter activity<select value={kind} onChange={e=>setKind(e.target.value as typeof kind)}><option value="all">All</option><option value="game">Games</option><option value="show">Shows &amp; movies</option></select></label>
    <div className="myBadgeResults">{results.map(t=><div key={t.key} className="myBadgeResult"><Cover title={t}/><div><strong>{t.name}</strong><small>{t.label}</small></div><div className="myBadgeAdd"><select aria-label={'Activity for '+t.name} value={selectedStatus[t.key]||''} onChange={e=>setSelectedStatus(old=>({...old,[t.key]:e.target.value}))}><option value="">Choose status</option>{statuses[t.kind].map(status=><option key={status}>{status}</option>)}</select><button type="button" className="hubSecondary" disabled={busy||!selectedStatus[t.key]} onClick={()=>change({action:'upsert',key:t.key,status:selectedStatus[t.key],visible:false})}>＋ Add</button></div></div>)}{query&&!results.length&&<p>No new matching titles.</p>}</div>
   </div>
   {entries.length?<div className="myBadgeGrid">{entries.map(t=><article key={t.key} className={'myBadgeCard'+(celebration?.key===t.key?' myBadgeNew':'')}><div className="myBadgeInfo"><Cover title={t}/><div><a className="myBadgeName" href={t.visible&&t.badgeHref?t.badgeHref:t.href}>{t.name}</a><small>{t.status} · {t.visible?'Public':'Private'}</small>{t.visible&&t.badgeHref&&<a className="hubTextButton" href={t.badgeHref}>Discussion →</a>}</div></div>{data.canShare&&<button type="button" className="myBadgeVisibility hubSecondary" disabled={busy} onClick={()=>change({action:'visibility',key:t.key,visible:!t.visible})}>{t.visible?'Hide from profile':'Show on profile'}</button>}
    <details className="myBadgeControls"><summary>Manage badge</summary><label>Status<select aria-label={'Status for '+t.name} value={t.status} disabled={busy} onChange={e=>change({action:'upsert',key:t.key,status:e.target.value,visible:t.visible})}>{statuses[t.kind].map(s=><option key={s}>{s}</option>)}</select></label>
      <div className="myBadgeActions"><button type="button" className="hubSecondary" disabled={busy} aria-label={'Remove '+t.name} onClick={()=>change({action:'delete',key:t.key})}>Remove</button>{data.canShare&&<a className="hubTextButton" href={'/interests?people='+encodeURIComponent(t.key)}>Find people →</a>}</div>
    </details>
   </article>)}</div>:<div className="hubEmpty"><strong>No titles here yet</strong><p>Log a game or show you have played or watched. You can choose which badges appear on your public profile.</p></div>}
   {data.canShare&&<details className="myBadgePrivacy"><summary>Badge privacy &amp; community invitations</summary><p>You control whether each badge is public or private. Shared game badges can appear on Discover and your profile for signed-in adult members.</p><label><input type="checkbox" checked={data.invites} disabled={busy||!data.entries.some(t=>t.visible)} onChange={e=>change({action:'invites',value:e.target.checked})}/> Allow community invitations</label><small>Only community owners or moderators. Off by default.</small></details>}
  </>}
 </section>
}
