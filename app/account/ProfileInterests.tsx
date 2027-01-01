'use client'

import {useEffect,useRef,useState} from 'react'
import {activityArtwork,activityInitials} from '../../lib/activity-emblem'

type Title={key:string;name:string;kind:'game'|'show';label:string;href:string;art?:string;visible?:boolean}
type Library={entries:Title[];catalog:Title[];canShare:boolean;invites:boolean}
const titleLink=(key:string)=>'/communities/title/'+encodeURIComponent(key)
function Cover({title}:{title:Title}){
 const src=activityArtwork(title.art)
 return <span className="myCommunityArtwork" aria-hidden="true">{activityInitials(title.name)}{src&&<img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.hidden=true}}/>}</span>
}

export default function ProfileInterests({getToken,add,initialExpanded=false}:{getToken:()=>Promise<string|null>;add?:string;initialExpanded?:boolean}){
 const tokenRef=useRef(getToken);tokenRef.current=getToken
 const mutation=useRef<AbortController|null>(null)
 const background=useRef<AbortController|null>(null)
 const [data,setData]=useState<Library|null>(null)
 const [problem,setProblem]=useState('')
 const [loading,setLoading]=useState(true)
 const [retry,setRetry]=useState(0)
 const [expanded,setExpanded]=useState(initialExpanded)
 const [busy,setBusy]=useState(false)
 async function api(controller:AbortController,path:string,body?:Record<string,unknown>){
  const token=await tokenRef.current()
  if(!token||controller.signal.aborted)throw Error('Sign in to manage your communities.')
  const response=await fetch(path,{cache:'no-store',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{}),signal:controller.signal})
  const result=await response.json()
  if(controller.signal.aborted||token!==await tokenRef.current())throw Error('Your session changed. Please try again.')
  if(!response.ok)throw Error(result.error||'Communities temporarily unavailable.')
  return result
 }
 async function read(controller:AbortController){
  const result=await api(controller,'/interests/api')
  if(!Array.isArray(result.entries)||!Array.isArray(result.catalog))throw Error('Communities temporarily unavailable.')
  return result as Library
 }
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setProblem('');setData(null)
  read(controller).then(value=>{if(!controller.signal.aborted)setData(value)}).catch(e=>{if(!controller.signal.aborted)setProblem(e.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
  return()=>{controller.abort();background.current?.abort();mutation.current?.abort();background.current=mutation.current=null}
 },[retry,add])
 useEffect(()=>{
  if(!data)return
  const refresh=()=>{
   if(document.hidden||mutation.current)return
   background.current?.abort();const controller=new AbortController();background.current=controller
   read(controller).then(value=>{if(!controller.signal.aborted)setData(value)}).catch(()=>{})
  }
  const show=(e:PageTransitionEvent)=>{if(e.persisted)refresh()}
  const storage=(e:StorageEvent)=>{if(['aempy-membership-refresh','aempy-badge-refresh'].includes(e.key||''))refresh()}
  window.addEventListener('pageshow',show);window.addEventListener('storage',storage);document.addEventListener('visibilitychange',refresh)
  return()=>{background.current?.abort();background.current=null;window.removeEventListener('pageshow',show);window.removeEventListener('storage',storage);document.removeEventListener('visibilitychange',refresh)}
 },[!!data])
 async function change(key:string|null,value?:boolean){
  if(!data||mutation.current)return
  background.current?.abort();const controller=new AbortController();mutation.current=controller;setBusy(true);setProblem('')
  try{
   if(key){
    const response=await api(controller,'/communities/api',{action:'leaveTitle',titleKey:key,confirm:true,summary:true})
    if(response.joined!==false)throw Error('Could not leave community.')
    // Preserve independently joined parties and the old private history.
    setData(old=>old?{...old,entries:old.entries.map(item=>item.key===key?{...item,visible:false}:item),invites:old.entries.some(item=>item.key!==key&&item.visible)?old.invites:false}:null)
    try{localStorage.setItem('aempy-membership-refresh',String(Date.now())+':'+Math.random())}catch{}
   }else{
    const response=await api(controller,'/interests/api',{action:'invites',value:!!value})
    setData(old=>old?{...old,invites:!!response.invites}:null)
   }
  }catch(e){if(!controller.signal.aborted)setProblem(e instanceof Error?e.message:'Could not update membership.')}
  finally{if(mutation.current===controller){mutation.current=null;setBusy(false)}}
 }
 const joined=data?.canShare?data.entries.filter(t=>t.visible===true):[]
 const visible=expanded?joined:joined.slice(0,4)
 const suggested=add?data?.catalog.find(t=>t.key===add):undefined
 return <section id="myProfileBadges" className="hubPanel myProfileInterests" aria-label="My communities">
  <div className="hubTitle"><div><h2>My communities {data?.canShare&&<span className="myBadgeCount">{joined.length}</span>}</h2></div><a className="hubTextButton" href="/communities?view=mine">View all →</a></div>
  {problem&&<p className="hubStatus" role="alert">{problem} {!data&&!loading&&<button type="button" onClick={()=>setRetry(n=>n+1)}>Try again</button>}</p>}
  {loading&&<p role="status">Loading your communities…</p>}
  {data&&(!data.canShare?<div className="hubEmpty"><p>Title communities are available to adult members.</p><a className="hubTextButton" href="/discover">Explore titles →</a></div>:<>
    {suggested&&!joined.some(t=>t.key===suggested.key)&&<p><a className="hubTextButton" href={titleLink(suggested.key)}>Open {suggested.name} community →</a></p>}
    {joined.length?<div className="myCommunityList">{visible.map(title=><article className="myCommunityRow" key={title.key}><a className="myCommunityIdentity" href={titleLink(title.key)}><Cover title={title}/><span><strong>{title.name}</strong><small>Community member</small></span></a><button className="hubTextButton" type="button" disabled={busy} aria-label={'Leave '+title.name+' community'} onClick={()=>change(title.key)}>Leave</button></article>)}</div>:<div className="hubEmpty"><strong>No joined communities yet</strong><p>Tap Playing or Watching on a game or show to join its community.</p><a className="hubSecondary" href="/discover">Discover titles →</a></div>}
    {joined.length>4&&<button type="button" className="hubTextButton myCommunityMore" onClick={()=>setExpanded(v=>!v)}>{expanded?'Show fewer communities':'Show all '+joined.length+' communities'}</button>}
    <details className="myCommunityPrivacy"><summary>Community invitations &amp; privacy</summary><p>Joined title communities appear on your profile. Leaving a community removes it from your profile, without leaving your parties. Private activity from earlier versions stays private.</p><label><input type="checkbox" checked={data.invites} disabled={busy||!joined.length} onChange={e=>change(null,e.target.checked)}/> Allow party invitations</label><small>Only from community owners or moderators. Off by default.</small></details>
  </>)}
 </section>
}
