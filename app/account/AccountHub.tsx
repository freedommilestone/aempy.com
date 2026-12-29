'use client'

import { useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import {validDisplayName,type PublicIdentity} from '../../lib/profile'
import picks from '../../public/gallery/picks.json'
import { aggregate, byHistory, catalog, channelHref, creatorPosts, emptyHistory, postHref, postKey, readHistory, selection, type Channel, type History, type Post, type Reaction } from '../../lib/account-hub'
import './hub.css'

type Timeline = { me:string; following:string[]; totals:Record<string,Reaction>; shares:{player:string;id:string;key:string;time:number}[] }
type Data = { posts:Post[]|null; timeline:Timeline|null; channels:Channel[]|null; views:Record<string,number>|null }
type Tab = 'viewer'|'creator'|'settings'
type LibraryTab = 'saved'|'liked'|'opened'|'watched'|'following'
const emptyData:Data={posts:null,timeline:null,channels:null,views:null}
const libraryLabels:Record<LibraryTab,string>={saved:'Saved',liked:'Liked',opened:'Recently opened',watched:'Playback history',following:'Following'}
const fmt=(n:number|null)=>n===null?'—':n.toLocaleString('en-US')
function PostCard({post,detail}:{post:Post;detail?:string}) {
 return <a className="hubPost" href={postHref(post)}>
   {post.article?<div className="hubArticle"><span>ARTICLE</span><strong>{post.description?.slice(0,120)||post.title}</strong></div>:<div className="hubThumbnail"><span>VIDEO PREVIEW</span><img src={post.art||`https://i.ytimg.com/vi/${post.id}/hqdefault.jpg`} alt="" loading="lazy" onError={event=>{event.currentTarget.style.display='none'}} /></div>}
   <div className="hubPostInfo"><small>{post.article?'Article':post.short?'Short':post.category} · {post.game}</small><strong>{post.title}</strong><span>{post.channel}{detail?' · '+detail:''}</span></div>
 </a>
}
function Empty({title,description,href='/',cta='Explore Home'}:{title:string;description:string;href?:string;cta?:string}){
 return <div className="hubEmpty"><strong>{title}</strong><p>{description}</p><a className="hubSecondary" href={href}>{cta} →</a></div>
}

export default function AccountHub({user,identity,onDisplayName,getToken,onSignOut,onPassword,sponsoring}:{user:User;identity:PublicIdentity;onDisplayName:(name:string)=>Promise<void>;getToken:()=>Promise<string|null>;onSignOut:()=>void;onPassword:()=>void;sponsoring:boolean}){
 const [tab,setTab]=useState<Tab>('viewer')
 const [editingName,setEditingName]=useState(false)
 const [draftName,setDraftName]=useState(identity.displayName)
 const [nameBusy,setNameBusy]=useState(false)
 const [nameStatus,setNameStatus]=useState('')
 async function saveName(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault()
    const value=validDisplayName(draftName)
    if(!value){setNameStatus('Enter a display name of 1–40 characters.');return}
    setNameBusy(true);setNameStatus('')
    try{await onDisplayName(value);setEditingName(false);setNameStatus('Display name updated.')}
    catch(error){setNameStatus(error instanceof Error?error.message:'Could not save display name.')}
    finally{setNameBusy(false)}
 }

 const [library,setLibrary]=useState<LibraryTab>('saved')
 const [data,setData]=useState<Data>(emptyData)
 const [history,setHistory]=useState<History>(emptyHistory)
 const [player,setPlayer]=useState('')
 const [loading,setLoading]=useState(true)
 const [status,setStatus]=useState('')
 const [version,refresh]=useState(0)
 const [limit,setLimit]=useState(8)
 const tokenRef=useRef(getToken)
 tokenRef.current=getToken

 useEffect(()=>{
  try {const saved=localStorage.getItem('aempy-'+user.id+'-hub-mode');if(saved==='viewer'||saved==='creator')setTab(saved);setHistory(readHistory(localStorage,user.id))}catch{}
 },[user.id])
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setStatus('');setData(emptyData)
  async function request(path:string,token:string,body?:unknown){
    const headers:Record<string,string>={Authorization:'Bearer '+token}
    if(body)headers['Content-Type']='application/json'
    const r=await fetch(path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,signal:controller.signal,cache:'no-store'})
    if(!r.ok)throw Error('Data unavailable')
    return r.json()
  }
  async function load(){
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('aempy-player:user:'+user.id))
   const name='Player '+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('').slice(0,7)
   if(controller.signal.aborted)return
   setPlayer(name)
   const token=await tokenRef.current()
   if(!token)throw Error('Refresh your sign-in to load account activity.')
   const results=await Promise.allSettled([
    request('/videos',token),
    request('/timeline',token,{action:'read'}),
    request('/subscriptions',token,{action:'read',accountOverview:true,profileChannel:name}),
    request('/viewers',token),
   ])
   if(controller.signal.aborted)return
   const value=(index:number)=>{const r=results[index];return r.status==='fulfilled'?r.value:null}
   setData({posts:Array.isArray(value(0))?value(0):null,timeline:value(1),channels:Array.isArray(value(2)?.channels)?value(2).channels:null,views:value(3)})
   if(results.some(r=>r.status==='rejected'))setStatus('Some data could not be loaded. Missing counters are shown as unavailable.')
  }
  load().catch(e=>{if(!controller.signal.aborted)setStatus(e.message||'Account data unavailable.')}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
  return()=>controller.abort()
 },[user.id,version])

 function chooseTab(next:Tab){
  setTab(next)
  if(next!=='settings')try{localStorage.setItem('aempy-'+user.id+'-hub-mode',next)}catch{}
 }
 function chooseLibrary(next:LibraryTab){setLibrary(next);setLimit(8)}
 const posts=catalog(data.posts||[],picks)
 const likes=selection(posts,data.timeline?.totals??null,history,'liked')
 const saved=selection(posts,data.timeline?.totals??null,history,'videos')
 const opened=byHistory(posts,history.opened)
 const watched=byHistory(posts,history.watched)
 const followed=(data.channels||[]).filter(c=>c.following)
 const managed=(data.channels||[]).filter(c=>c.managedByMe)
 const creator=creatorPosts(posts,managed,player).sort((a,b)=>b.created-a.created)
 const browserPosts=posts.filter(p=>p.mine&&!p.article&&!managed.some(c=>c.channel===p.channel)).sort((a,b)=>b.created-a.created)
 const metrics=aggregate(creator,data.timeline?.totals??null,data.views)
 const primary=managed.find(c=>c.channel===player)||managed[0]
 const channelExists=!!primary||creator.some(p=>p.article&&p.channel===player)
 const list=library==='saved'?saved:library==='liked'?likes:library==='opened'?opened:watched
 const allCount=library==='saved'?(data.timeline?fmt(saved.length):'—'):library==='liked'?(data.timeline?fmt(likes.length):'—'):library==='opened'?fmt(opened.length):library==='watched'?fmt(watched.length):data.channels?fmt(followed.length+(data.timeline?.following.length||0)):'—'
 const name=player||'Your Aempy account'
 const complete=[{title:'Create your Aempy account',done:true},{title:'Publish your first account-owned article',done:creator.some(p=>p.mine&&p.article),href:'/?write=article'},{title:'Set up your channel bio and links',done:!!(primary?.profile?.bio||primary?.profile?.links?.length),href:primary?channelHref(primary.channel):undefined},{title:'Review paid-comment settings',done:false,href:creator[0]?postHref(creator[0]):undefined}]
 function clearHistory(){
  if(!window.confirm('Clear your recently opened posts and playback history on this device? Likes and saves will be kept.'))return
  try{localStorage.removeItem('aempy-'+user.id+'-opened');localStorage.removeItem('aempy-'+user.id+'-watched')}catch{}
  setHistory(old=>({...old,opened:[],watched:[]}));setStatus('Viewing history cleared on this device.')
 }
 return <div className="accountHub">
  <section className="hubHero"><div className="hubIdentity"><span className="hubAvatar" aria-hidden="true">{identity.displayName.charAt(0).toUpperCase()}</span><div><p className="hubEyebrow">YOUR AEMPY</p><h1>{identity.displayName}</h1><p>@{identity.username}</p></div></div><div className="hubHeroLinks"><a className="hubSecondary" href="/">Browse feed →</a><a className="hubSecondary" href="/credits">Try credits · Demo →</a></div></section>
  <nav className="hubNav" aria-label="Account sections">{([['viewer','My library'],['creator','Creator dashboard'],['settings','Account settings']] as [Tab,string][]).map(([key,label])=><button key={key} type="button" onClick={()=>chooseTab(key)} aria-pressed={tab===key}>{label}</button>)}</nav>
  {status&&<div className="hubStatus" role="status">{status} <button type="button" onClick={()=>refresh(n=>n+1)}>Refresh</button></div>}
  {loading&&<p className="hubMuted" role="status">Loading account activity…</p>}
  {tab==='viewer'&&<div className="hubContent">
   <section className="hubWelcome"><div><p className="hubEyebrow">FOR YOU</p><h2>Your gaming library</h2><p>Pick up where you left off, revisit favorites, or discover your next game.</p></div><a className="hubPrimary" href="/?feed=following">Following feed →</a></section>
   <div className="hubStats">{([['Saved posts',data.timeline?fmt(saved.length):'—','saved'],['Liked posts',data.timeline?fmt(likes.length):'—','liked'],['Recently opened',fmt(opened.length),'opened'],['Following channels',data.channels?fmt(followed.length):'—','following']] as [string,string,LibraryTab][]).map(([label,count,key])=><button type="button" className="hubStat" key={key} onClick={()=>chooseLibrary(key)}><span>{label}</span><strong>{count}</strong></button>)}</div>
   <section className="hubPanel"><div className="hubTitle"><div><h2>Your collection</h2><p>Likes and saves sync when you're signed in. History stays on this device.</p></div><span className="hubCount">{allCount}</span></div>
    <div className="hubTabs" aria-label="Library filters">{(Object.keys(libraryLabels) as LibraryTab[]).map(key=><button key={key} type="button" aria-pressed={library===key} onClick={()=>chooseLibrary(key)}>{libraryLabels[key]}</button>)}</div>
    {(library==='opened'||library==='watched')&&<div className="hubNote"><span>{library==='opened'?'Posts you opened directly, including articles.':'Playback started on this device, including automatic feed previews. Not watch time or completion.'}</span><button type="button" className="hubTextButton" onClick={clearHistory}>Clear history</button></div>}
    {library==='following'?<div className="hubFollowing">{followed.length||data.timeline?.following.length?<>{followed.slice(0,limit).map(c=><a className="hubFollow" key={c.channel} href={channelHref(c.channel)}><span className="hubMiniAvatar">{c.channel.charAt(0).toUpperCase()}</span><strong>{c.channel}</strong><span>View channel →</span></a>)}{(data.timeline?.following||[]).slice(0,limit).map(id=><a className="hubFollow" key={id} href={'/?player='+encodeURIComponent(id)}><span className="hubMiniAvatar">P</span><strong>Player {id.slice(0,7)}</strong><span>View timeline →</span></a>)}</>:<Empty title={data.channels?'No followed channels yet':'Following data unavailable'} description="Find creators and players you enjoy. Follow them to build your personal feed."/>}{followed.length>limit||(data.timeline?.following.length||0)>limit?<button className="hubSecondary" onClick={()=>setLimit(n=>n+8)}>Show more</button>:null}</div>:
      list.length?<><div className="hubCards">{list.slice(0,limit).map(p=><PostCard key={p.id} post={p}/>)}</div>{list.length>limit&&<button className="hubSecondary" onClick={()=>setLimit(n=>n+8)}>Show more</button>}</>:<Empty title={loading?'Loading your collection…':!data.timeline&&(library==='saved'||library==='liked')?'Activity unavailable':'Nothing here yet'} description={library==='saved'?'Save posts you want to return to.':library==='liked'?'Like posts to build a collection of favorites.':'Open or play gaming posts to start a history.'}/>}
   </section></div>}
   {tab==='creator'&&<div className="hubContent">
   <section className="hubWelcome"><div><p className="hubEyebrow">CREATOR DASHBOARD</p><h2>Build your channel</h2><p>See real performance, manage your profile, and take your next step toward creator income.</p></div><a className="hubPrimary" href="/?write=article">＋ Publish article</a></section>
   <section className="hubPanel hubChannel"><span className="hubAvatar">{(primary?.channel||'A').charAt(0).toUpperCase()}</span><div><p className="hubEyebrow">CHANNEL PROFILE</p><h2>{primary?.channel||name}</h2><p>{primary?.profile?.bio||(!channelExists?'Publish your first article to establish your account-owned channel.':'Add a compelling bio to tell viewers why they should subscribe.')}</p><small>{primary?fmt(primary.count)+' Aempy subscribers':channelExists?'Channel exists · subscriber data unavailable':'Not published yet'}</small></div><div className="hubChannelActions">{channelExists?<a className="hubSecondary" href={channelHref(primary?.channel||player)}>View / edit channel →</a>:<a className="hubSecondary" href="/?write=article">Create your channel post →</a>}<a className="hubTextButton" href="/?share=video">Share a video</a></div></section>
   {managed.length>1&&<section className="hubPanel"><h2>Managed channels</h2><div className="hubFollowing">{managed.map(c=><a className="hubFollow" key={c.channel} href={channelHref(c.channel)}><span className="hubMiniAvatar">{c.channel.charAt(0).toUpperCase()}</span><strong>{c.channel}</strong><span>{fmt(c.count)} subscribers →</span></a>)}</div></section>}
   <div className="hubStats">{[['Channel posts',data.posts?fmt(metrics.posts):'—'],['Video playbacks',data.posts?fmt(metrics.views):'—'],['Likes received',data.posts?fmt(metrics.likes):'—'],['Saves received',data.posts?fmt(metrics.saves):'—']].map(([label,count])=><div className="hubStat" key={label}><span>{label}</span><strong>{count}</strong></div>)}</div>
   <p className="hubMuted">Stats cover account-owned articles and verified managed channel posts available on Aempy. Video playbacks count distinct browsers per post, including automatic previews; article views, watch time, and paid earnings are not yet available here.</p>
   <div className="hubCreatorGrid"><section className="hubPanel"><h2>Creator checklist</h2><p>Focus on the basics that help real fans find and support you.</p>{complete.map(step=><div className="hubStep" key={step.title}><span className={step.done?'done':''}>{step.done?'✓':'○'}</span><span>{step.title}</span>{!step.done&&step.href&&<a href={step.href}>Open →</a>}</div>)}</section><section className="hubPanel"><h2>Monetization</h2><p>Paid earnings and payout status aren't available in this dashboard yet.</p><div className="hubNote">Open a published post to manage paid comments and payout setup if eligible.</div>{creator[0]&&<a className="hubSecondary" href={postHref(creator[0])}>Open your latest post →</a>}<a className="hubTextButton" href="/credits">Explore credits pricing (no-money demo) →</a><a className="hubTextButton" href="/games/sponsor">Manage game ads →</a></section></div>
   <section className="hubPanel"><div className="hubTitle"><div><h2>Channel content</h2><p>See your posts and what audiences react to.</p></div><a className="hubTextButton" href="/?write=article">New article</a></div>{creator.length?<div className="hubCards">{creator.slice(0,12).map(p=><PostCard key={p.id} post={p} detail={data.timeline?fmt(data.timeline.totals?.[postKey(p)]?.liked??0)+' likes':undefined}/>)}</div>:<Empty title={data.posts?'No channel posts yet':'Channel content unavailable'} description="Start with a gaming guide, review, or story. Your account-owned posts will appear here." href="/?write=article" cta="Write an article"/>}</section>
   {browserPosts.length>0&&<section className="hubPanel"><h2>Shared from this browser</h2><p>These videos belong to this browser's publishing session, not your verified account channel. They aren't included in your channel totals.</p><div className="hubCards">{browserPosts.slice(0,12).map(p=><PostCard key={p.id} post={p}/>)}</div></section>}
   </div>}
   {tab==='settings'&&<div className="hubContent"><section className="hubPanel"><h2>Account settings</h2><p>Your email and account identifier are private. Only opt-in details appear on a managed public channel.</p><div className="hubSetting"><span>Public username</span><strong>@{identity.username}</strong></div><div className="hubSetting"><span>Public display name</span>{editingName?<form className="hubNameForm" onSubmit={saveName}><input aria-label="New display name" maxLength={40} required value={draftName} onChange={e=>setDraftName(e.target.value)}/><button className="hubSecondary" type="submit" disabled={nameBusy}>Save</button><button className="hubTextButton" type="button" onClick={()=>setEditingName(false)}>Cancel</button></form>:<><strong>{identity.displayName}</strong><button type="button" className="hubTextButton" onClick={()=>{setDraftName(identity.displayName);setEditingName(true);setNameStatus('')}}>Edit</button></>}</div>{nameStatus&&<p role="status">{nameStatus}</p>}<div className="hubSetting"><span>Email</span><strong>{user.email}</strong></div><div className="hubSetting"><span>Account ID</span><code>{user.id}</code></div><div className="hubSetting"><span>Password</span><button className="hubSecondary" type="button" onClick={onPassword}>Change password</button></div><div className="hubSetting"><span>Channel access</span><small>Share your account ID with Aempy Studio only if requesting management of an external channel.</small></div><div className="hubSetting"><span>Game ads</span><a className="hubSecondary" href="/games/sponsor">{sponsoring?'Continue to your ad':'Manage game ads'} →</a></div><div className="hubSetting"><span>Aempy Credits</span><a className="hubSecondary" href="/credits">No-money demo →</a></div><div className="hubSetting"><span>Viewing history on this device</span><button type="button" className="hubSecondary" onClick={clearHistory}>Clear history</button></div><button type="button" className="hubSignOut" onClick={onSignOut}>Sign out</button></section></div>}
 </div>
}
