'use client'

import { useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import type {Audience} from '../../lib/age'
import {parseIdentity,type ProfileDetails} from '../../lib/profile'
import { aggregate, byHistory, catalog, channelHref, creatorPosts, emptyHistory, postHref, postKey, readHistory, selection, type Channel, type History, type Post, type Reaction } from '../../lib/account-hub'
import './hub.css'
import NotificationBell, {useNotificationUnread} from './NotificationBell'
import '../../public/gallery/mobile-navigation.css'

type Timeline = { me:string; following:string[]; totals:Record<string,Reaction>; shares:{player:string;id:string;key:string;time:number}[] }
type Data = { posts:Post[]|null; timeline:Timeline|null; channels:Channel[]|null; views:Record<string,number>|null }
type Tab = 'viewer'|'creator'|'settings'
type LibraryTab = 'saved'|'liked'|'opened'|'watched'|'following'
const emptyData:Data={posts:null,timeline:null,channels:null,views:null}
const libraryLabels:Record<LibraryTab,string>={saved:'Saved',liked:'Liked',opened:'Recently opened',watched:'Playback history',following:'Following'}
const fmt=(n:number|null)=>n===null?'—':n.toLocaleString('en-US')
const glyphs={
 home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
 discover:'M3 9l2-3h14l2 3 1 9-3 2-4-4H9l-4 4-3-2 1-9zM7 10v4M5 12h4m5 0h1m2 0h1',
 create:'M12 5v14M5 12h14',
 bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
 communities:'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-3a5 5 0 0 1 10 0v3m0 0v-3a5 5 0 0 1 10 0v3',
 account:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-2a8 8 0 0 1 8-6 8 8 0 0 1 8 6v2',
 viewer:'M4 5h16v14H4zM4 9h16M8 5v4M16 5v4',
 creator:'M4 20h16M6 16v-4m6 4V5m6 11V9',
 settings:'M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 saved:'M5 3h14v18l-7-5-7 5z',
 collections:'M3 6h18v15H3zM3 6V3h7l2 3M7 11h10M7 15h7',
 liked:'M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5z',
 opened:'M12 21a9 9 0 1 1 9-9 9 9 0 0 1-9 9zM12 7v5l3 2',
 watched:'M4 5h16v14H4zM10 9v6l5-3z',
 following:'M14 21v-2a6 6 0 0 0-12 0v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M15 11l2 2 5-5',
 arrow:'M9 6l6 6-6 6',
 wallet:'M4 5h15a2 2 0 0 1 2 2v12H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM21 10h-6v5h6',
 help:'M12 22a10 10 0 1 1 10-10 10 10 0 0 1-10 10zM9 9a3 3 0 1 1 4 2.8L12 14m0 3h.01'
} as const
function Glyph({name}:{name:keyof typeof glyphs}){
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={glyphs[name]}/></svg>
}
const sectionLabels:Record<Tab,string>={viewer:'My library',creator:'Creator dashboard',settings:'Account settings'}

function PostCard({post,detail}:{post:Post;detail?:string}) {
 return <a className="hubPost" href={postHref(post)}>
   {post.article?<div className="hubArticle"><span>ARTICLE</span><strong>{post.description?.slice(0,120)||post.title}</strong></div>:<div className="hubThumbnail"><Glyph name="watched"/><img src={post.art||`https://i.ytimg.com/vi/${post.id}/hqdefault.jpg`} alt="" loading="lazy" onError={event=>{event.currentTarget.style.display='none'}} /></div>}
   <div className="hubPostInfo"><strong>{post.title}</strong><span>{post.channelLabel||post.channel}{detail?' · '+detail:''}</span><small>{post.article?'Article':post.short?'Short':post.category} · {post.game}</small></div>
 </a>
}
function Empty({title,description,href='/',cta='Explore Home'}:{title:string;description:string;href?:string;cta?:string}){
 return <div className="hubEmpty"><strong>{title}</strong><p>{description}</p><a className="hubSecondary" href={href}>{cta} →</a></div>
}

// The first paint is the same app workspace, not the sign-in card. No
// cached identity, private history, or account counters are rendered here.
export function AccountLoading({status,onRetry,onSignOut}:{status:string;onRetry?:()=>void;onSignOut?:()=>void}){
 return <div className="accountHub hubLoading" aria-busy={!onRetry}>
  <header className="hubHeader"><div className="hubHeaderInner">
   <a className="hubBrand" href="/" aria-label="Aempy home">aempy<span>.</span></a>
   <nav className="hubSiteNav" aria-label="Site navigation"><a href="/">Home</a><a href="/discover">Discover</a><a href="/communities">Communities</a></nav>
   <a className="hubHeaderCreate" href="/create"><Glyph name="create"/> Create</a>
   <a className="hubNoticeBell" href="/notifications" aria-label="Notifications"><Glyph name="bell"/></a><span className="hubHeaderAccount hubSkeleton" aria-hidden="true"/>
  </div></header>
  <div className="hubFrame">
   <section className="hubHero" aria-label="Loading account profile"><div className="hubIdentity"><span className="hubAvatar hubSkeleton" aria-hidden="true"/><div><p className="hubEyebrow">YOUR ACCOUNT</p><h1>Account</h1><span className="hubSkeleton hubSkeletonHandle" aria-hidden="true"/></div></div></section>
   <div className="hubWorkspace">
    <aside className="hubSidebar" aria-hidden="true"><div className="hubNav hubLoadingTabs">{(Object.keys(sectionLabels) as Tab[]).map(key=><span key={key}><Glyph name={key}/>{sectionLabels[key]}</span>)}</div></aside>
    <div className="hubContent"><section className="hubWelcome"><div><p className="hubEyebrow">YOUR COLLECTION</p><h2 aria-hidden="true">Your gaming library</h2><p role="status">{status}</p></div><a className="hubPrimary" href="/discover">Discover <Glyph name="arrow"/></a></section>
     {onRetry?<div className="hubPanel"><button type="button" className="hubPrimary" onClick={onRetry}>Try again</button>{onSignOut&&<button type="button" className="hubSecondary" onClick={onSignOut}>Sign out</button>}</div>:<>
      <div className="hubLibraryGrid hubLoadingGrid" aria-hidden="true">{(Object.keys(libraryLabels) as LibraryTab[]).map(key=><div key={key}><Glyph name={key}/><span className="hubSkeleton"/><small>{libraryLabels[key]}</small></div>)}</div>
      <div className="hubPanel hubLoadingRows" aria-hidden="true">{[1,2,3].map(n=><div key={n}><span className="hubSkeleton"/><span><i className="hubSkeleton"/><i className="hubSkeleton"/></span></div>)}</div>
     </>}
    </div>
   </div>
  </div>
  <nav className="hubBottomNav" aria-label="Main navigation"><a href="/"><Glyph name="home"/><span>Home</span></a><a href="/discover"><Glyph name="discover"/><span>Discover</span></a><a className="hubBottomCreate" href="/create"><Glyph name="create"/><span>Create</span></a><a href="/notifications"><Glyph name="bell"/><span>Notifications</span></a><a href="/account" aria-current="page"><Glyph name="account"/><span>Account</span></a></nav>
 </div>
}


function useCreditBalance(userId:string,getToken:()=>Promise<string|null>,drawerOpen:boolean){
 const [value,setValue]=useState<{userId:string;credits:number}|null>(null)
 const ref=useRef(getToken);ref.current=getToken
 useEffect(()=>{
  const controller=new AbortController();setValue(null)
  async function refresh(){
   try{
    const token=await ref.current();if(!token||controller.signal.aborted)return
    const r=await fetch('/credits/balance',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
    if(!r.ok)return
    const d=await r.json()
    if(!controller.signal.aborted&&d.mode==='demo_only'&&d.checkoutAvailable===false&&d.availableCredits===0)setValue({userId,credits:d.availableCredits})
   }catch{}
  }
  refresh()
  return()=>controller.abort()
 },[userId,drawerOpen])
 return value?.userId===userId?value.credits:null
}
function CreditBadge({balance}:{balance:number|null}){
 return balance===null?<span className="accountCreditBadge"><small>Demo only</small></span>:<span className="accountCreditBadge"><strong>{balance.toLocaleString('en-US')} credits</strong><small>Demo only</small></span>
}


type InterestBadge={key:string;name:string;kind:'game'|'show';label:string;href:string;status:string;visible:boolean;badgeHref?:string}
type ProfileSocial={following:number;followers:number;followersLowerBound?:boolean;discoverable?:boolean;enabled?:boolean;people?:{id:string;name:string;username:string;avatar?:string;channelKey?:string}[]}
function useAccountSocial(userId:string,audience:Audience,getToken:()=>Promise<string|null>){
 const ref=useRef(getToken);ref.current=getToken
 const [result,setResult]=useState<{userId:string;social:ProfileSocial|null;badges:InterestBadge[]|null}>({userId,social:null,badges:null})
 useEffect(()=>{
  let active=true,controller:AbortController|undefined
  function assign(value:Partial<typeof result>){if(active)setResult(old=>({...old,...value,userId}))}
  async function load(){
   controller?.abort();controller=new AbortController();const signal=controller.signal
   try{
    const token=await ref.current();if(!token||signal.aborted)return
    async function request(url:string){const r=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal});if(!r.ok)throw Error('Unavailable');return r.json()}
    await Promise.allSettled([
     request('/interests/api?summary=1').then(v=>{if(!signal.aborted&&Array.isArray(v.entries))assign({badges:v.entries})}),
     ...(audience==='adult'?[request('/profiles/social').then(v=>{if(!signal.aborted&&Number.isSafeInteger(v.following)&&Number.isSafeInteger(v.followers))assign({social:v})})]:[])
    ])
   }catch{}
  }
  setResult({userId,social:null,badges:null});load()
  const visible=()=>{if(!document.hidden)load()}
  window.addEventListener('pageshow',visible);document.addEventListener('visibilitychange',visible)
  return()=>{active=false;controller?.abort();window.removeEventListener('pageshow',visible);document.removeEventListener('visibilitychange',visible)}
 },[userId,audience])
 return result.userId===userId?result:{social:null,badges:null}
}

export default function AccountHub({user,identity,audience,onProfile,getToken,onSignOut,onPassword,sponsoring}:{user:User;identity:ProfileDetails;audience:Audience;onProfile:(fields:Record<string,string|null>)=>Promise<void>;getToken:()=>Promise<string|null>;onSignOut:()=>void;onPassword:()=>void;sponsoring:boolean}){
 const [tab,setTab]=useState<Tab>('viewer')
 const unread=useNotificationUnread({userId:user.id,getToken})
 const accountDrawer=useRef<HTMLDialogElement>(null)
 const accountTrigger=useRef<HTMLAnchorElement>(null)
 const [drawerOpen,setDrawerOpen]=useState(false)
 const creditBalance=useCreditBalance(user.id,getToken,drawerOpen)
 const {social:profileSocial,badges:interestBadges}=useAccountSocial(user.id,audience,getToken)
 const profilePeople=profileSocial?.people||[]
 function openAccountDrawer(e:React.MouseEvent<HTMLAnchorElement>){
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!accountDrawer.current?.showModal)return
  e.preventDefault();accountDrawer.current.showModal();setDrawerOpen(true)
 }
 function closeAccountDrawer(){accountDrawer.current?.close()}

 const [draftName,setDraftName]=useState(identity.displayName)
 const [draftHandle,setDraftHandle]=useState(identity.username)
 const [avatar,setAvatar]=useState<string|null|undefined>(undefined)
 const [nameBusy,setNameBusy]=useState(false)
 const [nameStatus,setNameStatus]=useState('')
 const [bioStatus,setBioStatus]=useState('')
 const [pictureBusy,setPictureBusy]=useState(false)
 async function choosePicture(file:File|undefined){
  if(!file)return
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8000000){setNameStatus('Choose a JPG, PNG or WebP image under 8 MB.');return}
  setPictureBusy(true);setNameStatus('')
  try{
   const bitmap=await createImageBitmap(file)
   const canvas=document.createElement('canvas');canvas.width=192;canvas.height=192
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Could not open image.')
   const side=Math.min(bitmap.width,bitmap.height);ctx.fillStyle='#e5ede8';ctx.fillRect(0,0,192,192);ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,192,192);bitmap.close()
   const raw=canvas.toDataURL('image/jpeg',.84).split(',')[1]
   if(!raw||raw.length>80000)throw Error('Image is too large.')
   setAvatar(raw)
  }catch{setNameStatus('Could not read that picture. Choose a different image.')}
  finally{setPictureBusy(false)}
 }
 async function saveName(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  const labels=parseIdentity({username:draftHandle,displayName:draftName})
  if(!labels){setNameStatus('Enter a valid username and optional display name.');return}
  setNameBusy(true);setNameStatus('')
  try{await onProfile({...labels,...(avatar!==undefined?{avatar}:{})});setAvatar(undefined);setNameStatus('Profile saved. Change history is updated automatically.')}
  catch(error){setNameStatus(error instanceof Error?error.message:'Could not save profile.')}
  finally{setNameBusy(false)}
 }
 const avatarSrc=avatar===undefined?identity.avatarUrl:avatar?'data:image/jpeg;base64,'+avatar:undefined
 const avatarNode=(src:string|undefined,label:string)=>src?<img src={src} alt="" className="hubProfileImage"/>:label.charAt(0).toUpperCase()
 useEffect(()=>{setDraftName(identity.displayName);setDraftHandle(identity.username)},[identity.displayName,identity.username])

 const [library,setLibrary]=useState<LibraryTab>('saved')
 const [data,setData]=useState<Data>(emptyData)
 const [history,setHistory]=useState<History>(emptyHistory)
 const [player,setPlayer]=useState('')
 const [loading,setLoading]=useState(true)
 const [status,setStatus]=useState('')
 const [version,refresh]=useState(0)
 const [limit,setLimit]=useState(8)
 const [creatorLimit,setCreatorLimit]=useState(12)
 const [browserLimit,setBrowserLimit]=useState(12)
 const tokenRef=useRef(getToken)
 tokenRef.current=getToken

 useEffect(()=>{
  const directSaved=new URLSearchParams(location.search).get('library')==='saved'
  if(directSaved){setTab('viewer');setLibrary('saved');setLimit(8)}
  const directSettings=new URLSearchParams(location.search).get('settings')==='1'
  if(directSettings)setTab('settings')
  try {const saved=localStorage.getItem('aempy-'+user.id+'-hub-mode');if(!directSaved&&!directSettings&&(saved==='viewer'||saved==='creator'))setTab(saved);setHistory(readHistory(localStorage,user.id))}catch{}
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
   // Let the library and individual metrics appear as soon as their
   // responses are available; slow creator statistics no longer block saves.
   const assign=<K extends keyof Data>(key:K,value:Data[K])=>{if(!controller.signal.aborted)setData(old=>({...old,[key]:value}))}
   const results=await Promise.allSettled([
    request('/videos?catalog=1',token).then(value=>assign('posts',Array.isArray(value)?value:null)),
    request('/timeline',token,{action:'read'}).then(value=>assign('timeline',value)),
    request('/subscriptions',token,{action:'read',accountOverview:true,profileChannel:name}).then(value=>assign('channels',Array.isArray(value?.channels)?value.channels:null)),
    request('/viewers',token).then(value=>assign('views',value)),
   ])
   if(controller.signal.aborted)return
   if(results.some(r=>r.status==='rejected'))setStatus('Some data could not be loaded. Missing counters are shown as unavailable.')
  }
  load().catch(e=>{if(!controller.signal.aborted)setStatus(e.message||'Account data unavailable.')}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
  return()=>controller.abort()
 },[user.id,version])

 function chooseTab(next:Tab){
  setTab(next)
  if(next!==tab)window.scrollTo({top:0,behavior:'auto'})
  if(next!=='settings')try{localStorage.setItem('aempy-'+user.id+'-hub-mode',next)}catch{}
 }
 function chooseLibrary(next:LibraryTab){setLibrary(next);setLimit(8)}
 const posts=catalog(data.posts||[],[])
 const likes=selection(posts,data.timeline?.totals??null,history,'liked')
 const saved=selection(posts,data.timeline?.totals??null,history,'videos')
 const opened=byHistory(posts,history.opened)
 const watched=byHistory(posts,history.watched)
 const followed=(data.channels||[]).filter(c=>c.following)
 const distinctChannels=followed.filter(c=>!profilePeople.some(p=>p.channelKey===c.channel))
 const channelLabels=new Map(posts.filter(p=>p.channelLabel).map(p=>[p.channel,p.channelLabel!]))
 const managed=(data.channels||[]).filter(c=>c.managedByMe)
 const creator=creatorPosts(posts,managed,player).sort((a,b)=>b.created-a.created)
 const browserPosts=posts.filter(p=>p.mine&&!p.profileId&&!p.article&&!p.ai&&p.channel!==player).sort((a,b)=>b.created-a.created)
 const metrics=aggregate(creator,data.timeline?.totals??null,data.views)
 const currentShares=data.timeline?.shares||[]
 const repostsFor=(p:Post)=>new Set(currentShares.filter(s=>s.key===postKey(p)&&s.id===p.id).map(s=>s.player)).size
 const creatorReady=!!data.posts&&!!data.channels
 const repostsReceived=data.timeline&&creatorReady?creator.reduce((n,p)=>n+repostsFor(p),0):null
 const ownReposts=data.timeline?posts.filter(p=>currentShares.some(s=>s.player===data.timeline?.me&&s.key===postKey(p)&&s.id===p.id)):[]
 const publicCollectionHref=data.timeline&&/^[a-f0-9]{20}$/.test(data.timeline.me)&&ownReposts.length?'/collections/player/'+data.timeline.me:'/collections'
 const primary=managed.find(c=>c.channel===player)
 const profileHref=identity.publicId?'/profile/'+identity.publicId:undefined
 const profileCount=profileSocial?.following??profilePeople.length
 const totalFollowing=data.channels&&data.timeline?fmt(distinctChannels.length+data.timeline.following.length+profileCount):'—'
 const followerCount=profileSocial?(profileSocial.followersLowerBound?'≥':'')+fmt(profileSocial.followers):'—'
 const list=library==='saved'?saved:library==='liked'?likes:library==='opened'?opened:watched
 const allCount=library==='saved'?(data.timeline&&data.posts?fmt(saved.length):'—'):library==='liked'?(data.timeline&&data.posts?fmt(likes.length):'—'):library==='opened'?(data.posts?fmt(opened.length):'—'):library==='watched'?(data.posts?fmt(watched.length):'—'):data.channels&&data.timeline?totalFollowing:'—'
 const complete=[{title:'Create your Aempy account',done:true},{title:'Publish your first account-owned post',done:creator.some(p=>p.mine&&(p.profileId||p.article||p.ai)),href:'/create?type=article'},{title:'Set up your profile bio and links',done:!!(primary?.profile?.bio||primary?.profile?.links?.length),href:'/account?settings=1'},{title:'Review paid-comment settings',done:false,href:creator[0]?postHref(creator[0]):undefined}]
 async function linkBrowserPost(p:Post){
  if(!window.confirm('Link this older post to @'+identity.username+'? Its original video source and payout destination stay unchanged.'))return
  try{const token=await getToken();if(!token)throw Error('Sign in first.')
   const r=await fetch('/videos',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'linkProfile',id:p.id,confirm:true})})
   const d=await r.json();if(!r.ok)throw Error(d.message||'Could not link this post.')
   refresh(n=>n+1)
  }catch(e){setStatus(e instanceof Error?e.message:'Could not link this post.')}
 }
 async function saveBio(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(!primary||!player)return
  const form=new FormData(e.currentTarget)
  const value={bio:String(form.get('bio')||''),location:String(form.get('location')||''),links:String(form.get('links')||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean),showBio:form.has('showBio'),showLocation:form.has('showLocation'),showLinks:form.has('showLinks')}
  setBioStatus('Saving…')
  try{const token=await getToken();if(!token)throw Error('Sign in first.')
   const r=await fetch('/subscriptions',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'profile',name:player,value,profileChannel:player})})
   if(!r.ok)throw Error('Could not save your profile details.')
   const d=await r.json();setData(old=>({...old,channels:d.channels}));setBioStatus('Profile details saved.')
  }catch(e){setBioStatus(e instanceof Error?e.message:'Could not save.')}
 }
 function clearHistory(){
  if(!window.confirm('Clear your recently opened posts and playback history on this device? Likes and saves will be kept.'))return
  try{localStorage.removeItem('aempy-'+user.id+'-opened');localStorage.removeItem('aempy-'+user.id+'-watched')}catch{}
  setHistory(old=>({...old,opened:[],watched:[]}));setStatus('Viewing history cleared on this device.')
 }
 const libraryCounts:Record<LibraryTab,string>={saved:data.timeline&&data.posts?fmt(saved.length):'—',liked:data.timeline&&data.posts?fmt(likes.length):'—',opened:data.posts?fmt(opened.length):'—',watched:data.posts?fmt(watched.length):'—',following:data.channels&&data.timeline?totalFollowing:'—'}
 const recent=opened.length?opened:watched
 const completed=complete.filter(step=>step.done).length
 return <div className="accountHub" id="hubTop">
  <header className="hubHeader">
   <div className="hubHeaderInner">
    <a className="hubBrand" href="/" aria-label="Aempy home">aempy<span>.</span></a>
    <nav className="hubSiteNav" aria-label="Site navigation"><a href="/">Home</a><a href="/discover">Discover</a><a href="/communities">Communities</a></nav>
    <a className="hubHeaderCreate" href="/create"><Glyph name="create"/> Create</a>
    <NotificationBell unread={unread}/><button className="hubHeaderAccount" type="button" aria-label="Profile options" onClick={()=>chooseTab('settings')}>{avatarNode(identity.avatarUrl,identity.displayName)}</button>
   </div>
  </header>
  <div className="hubFrame">
   <section className="hubHero" aria-label="Your account profile">
    <div className="hubIdentity"><span className="hubAvatar" aria-hidden="true">{avatarNode(identity.avatarUrl,identity.displayName)}</span><div><p className="hubEyebrow">YOUR ACCOUNT</p><h1>{identity.displayName}</h1><p className="hubHandle">@{identity.username}</p>{identity.publicId&&<a className="hubTextButton" href={"/profile/"+identity.publicId}>View public profile →</a>}</div></div>
    <div className="hubSocialStats" aria-label="Profile relationships">
     <button type="button" aria-label="View following list" onClick={()=>{chooseTab('viewer');chooseLibrary('following');requestAnimationFrame(()=>document.getElementById('hubSavedPosts')?.scrollIntoView({block:'start'}))}}><strong>{totalFollowing}</strong><span>Following</span></button>
     <div><strong>{followerCount}</strong><span>Followers</span></div>
    </div>
    <div className="hubHeroLinks"><a className="hubSecondary" href="/communities?view=mine"><Glyph name="following"/> My communities</a><a className="hubSecondary" href="/?feed=following"><Glyph name="following"/> Following feed</a><button className="hubSecondary" type="button" onClick={()=>chooseTab('creator')}><Glyph name="creator"/> Creator tools</button></div>
   </section>
   <div className="hubWorkspace">
    <aside className="hubSidebar">
     <nav className="hubNav" aria-label="Account sections">
      {(Object.keys(sectionLabels) as Tab[]).map(key=><button key={key} type="button" onClick={()=>chooseTab(key)} aria-pressed={tab===key}><Glyph name={key}/><span>{sectionLabels[key]}</span><span className="hubNavArrow"><Glyph name="arrow"/></span></button>)}
     </nav>
     <div className="hubSidebarExtras">
      <small>MORE FROM AEMPY</small><a href="/interests"><Glyph name="collections"/> My interests <Glyph name="arrow"/></a><a href="/collections/manage"><Glyph name="collections"/> My collections <Glyph name="arrow"/></a>
      <a href="/notifications"><Glyph name="following"/> Notifications <Glyph name="arrow"/></a>
      <a href="/communities/create"><Glyph name="creator"/> Create community <Glyph name="arrow"/></a><a href="/why-aempy"><Glyph name="creator"/> Why Aempy <Glyph name="arrow"/></a>
      <a href="/credits"><Glyph name="wallet"/> Aempy Credits <CreditBadge balance={creditBalance}/></a>
      <a href="/help"><Glyph name="help"/> Help &amp; safety <Glyph name="arrow"/></a>
     </div>
    </aside>
    <div className="hubMainArea" aria-label={sectionLabels[tab]}>
     {status&&<div className="hubStatus" role="status">{status} <button type="button" onClick={()=>refresh(n=>n+1)}>Refresh</button></div>}
     {loading&&tab==='creator'&&!creatorReady&&<p className="hubMuted" role="status">Loading creator activity…</p>}
     {tab==='viewer'&&<div className="hubContent">
      <section className="hubWelcome"><div><p className="hubEyebrow">YOUR COLLECTION</p><h2>Your gaming library</h2><p>Return to your favorites, pick up where you left off, and find creators you follow.</p></div><a className="hubPrimary" href="/discover">Discover <Glyph name="arrow"/></a></section>
      <section className="hubPanel hubInterestPanel" id="hubSocial">
       <div className="hubTitle"><div><h2>My interests</h2><p>Showcase your experience. Open a shared badge to manage its paid discussion.</p></div><a className="hubTextButton" href="/interests">Manage →</a></div>
       {interestBadges===null?<p className="hubMuted">Loading your badges…</p>:interestBadges.length===0?<div className="hubNote"><span>No games or shows added yet.</span><a href="/interests" className="hubTextButton">Add interests →</a></div>:<div className="hubInterestBadges">{interestBadges.slice(0,8).map(b=><a className="hubInterestBadge" key={b.key} href={b.visible&&b.badgeHref?b.badgeHref:'/interests?add='+encodeURIComponent(b.key)}><span className="hubInterestIcon"><Glyph name={b.kind==='game'?'discover':'watched'}/></span><span><strong>{b.name}</strong><small>{b.status} · {b.visible?'Shared':'Private'}</small>{b.visible&&<small className="hubBadgeAction">Discussion →</small>}</span></a>)}</div>}
       {interestBadges&&interestBadges.length>8&&<a className="hubTextButton" href="/interests">View all {interestBadges.length} interests →</a>}
      </section>
      <nav className="hubLibraryGrid" aria-label="Library filters">
       {(Object.keys(libraryLabels) as LibraryTab[]).map(key=><button key={key} type="button" aria-pressed={library===key} onClick={()=>chooseLibrary(key)} aria-label={libraryLabels[key]}><Glyph name={key}/><strong>{libraryCounts[key]}</strong><span>{libraryLabels[key]}</span></button>)}
      </nav>
      <section id="hubSavedPosts" className="hubPanel hubCollection">
       <div className="hubTitle"><div><h2>{libraryLabels[library]}</h2><p>{library==='saved'?'Your watchlist of posts to return to.':library==='liked'?'Posts you have liked.':library==='opened'?'Posts you opened directly on this device.':library==='watched'?'Videos that started playing on this device, including feed previews.':'Creators, profiles and sources you follow.'}</p></div><span className="hubCount">{allCount}</span></div>
       {library==='saved'&&<div className="hubLibraryLinks hubFollowingLink"><a className="hubSecondary" href="/save-history"><Glyph name="saved"/> Open Save history</a><a className="hubSecondary" href="/collections/manage"><Glyph name="collections"/> My collections</a></div>}
       {library==='following'&&<a className="hubSecondary hubFollowingLink" href="/?feed=following"><Glyph name="following"/> Open following feed</a>}
       {(library==='opened'||library==='watched')&&<div className="hubNote"><span>{library==='opened'?'History is stored on this device.':'Playback starts are not watch time or completion.'}</span><button type="button" className="hubTextButton" onClick={clearHistory}>Clear history</button></div>}
       {library==='following'?<div className="hubFollowing">{profilePeople.length||followed.length||data.timeline?.following.length?<>{profilePeople.slice(0,limit).map(p=><a className="hubFollow" key={p.id} href={'/profile/'+p.id}><span className="hubMiniAvatar">{p.name.slice(0,1).toUpperCase()}</span><strong>{p.name} @{p.username}</strong><span>View profile <Glyph name="arrow"/></span></a>)}{distinctChannels.slice(0,limit).map(c=><a className="hubFollow" key={c.channel} href={channelHref(c.channel)}><span className="hubMiniAvatar">{c.channel.charAt(0).toUpperCase()}</span><strong>{channelLabels.get(c.channel)||c.channel}</strong><span>View source <Glyph name="arrow"/></span></a>)}{(data.timeline?.following||[]).slice(0,limit).map(id=><a className="hubFollow" key={id} href={'/collections/player/'+encodeURIComponent(id)}><span className="hubMiniAvatar">P</span><strong>Player {id.slice(0,7)}</strong><span>View timeline <Glyph name="arrow"/></span></a>)}</>:<Empty title={data.channels?'Not following anyone yet':'Following data unavailable'} description="Find creators and sources you enjoy. Follow them to build your personal feed."/>}{profilePeople.length>limit||followed.length>limit||(data.timeline?.following.length||0)>limit?<button className="hubSecondary" onClick={()=>setLimit(n=>n+8)}>Show more</button>:null}</div>:
        list.length?<><div className="hubCards">{list.slice(0,limit).map(p=><PostCard key={p.id} post={p}/>)}</div>{list.length>limit&&<button className="hubSecondary" onClick={()=>setLimit(n=>n+8)}>Show more</button>}</>:<Empty title={loading?'Loading your collection…':!data.timeline&&(library==='saved'||library==='liked')?'Activity unavailable':'Nothing here yet'} description={library==='saved'?'Save posts you want to return to.':library==='liked'?'Like posts to build a collection of favorites.':'Open or play gaming posts to start a history.'}/>}
       <p className="hubMuted hubCollectionNote">Likes and saves sync when signed in. Viewing history stays on this device.</p>
       <div className="hubNote"><span>Public reposts: {data.timeline&&data.posts?fmt(ownReposts.length):'—'}. Your private saves are not shared.</span><a className="hubTextButton" href={publicCollectionHref}>{ownReposts.length?'View public collection':'Explore collections'} →</a></div>
      </section>
      {library==='saved'&&!saved.length&&recent.length>0&&<section className="hubPanel"><div className="hubTitle"><div><h2>Recently viewed</h2><p>Find your way back to a post.</p></div><button className="hubTextButton" onClick={()=>chooseLibrary(opened.length?'opened':'watched')}>See history →</button></div><div className="hubCards">{recent.slice(0,4).map(p=><PostCard key={p.id} post={p}/>)}</div></section>}
     </div>}
     {tab==='creator'&&<div className="hubContent">
      <section className="hubWelcome"><div><p className="hubEyebrow">CREATOR DASHBOARD</p><h2>Build your profile</h2><p>Manage your posts, understand your audience and prepare to earn from supporters.</p></div><a className="hubPrimary" href="/create"><Glyph name="create"/> Create a post</a></section>
      <nav className="hubJumpLinks" aria-label="Creator sections"><a href="#hubPerformance">Performance</a><a href="#hubMonetization">Monetization</a><a href="#hubChannelContent">Your content</a></nav>
      <section className="hubPanel hubChannel">
       <span className="hubAvatar hubChannelAvatar">{avatarNode(identity.avatarUrl,identity.displayName)}</span>
       <div className="hubChannelInfo"><p className="hubEyebrow">YOUR PUBLIC PROFILE</p><h2>@{identity.username}</h2><p>{primary?.profile?.bio||'Your videos, articles, interests and public collections all belong to this one profile.'}</p><small>{followerCount} followers</small></div>
       <div className="hubChannelActions">{profileHref&&<a className="hubSecondary" href={profileHref}>View profile <Glyph name="arrow"/></a>}<button className="hubTextButton" onClick={()=>chooseTab('settings')}>Edit profile</button></div>
      </section>
      {managed.some(c=>c.channel!==player)&&<details className="hubPanel"><summary>Previously managed sources</summary><div className="hubFollowing">{managed.filter(c=>c.channel!==player).map(c=><a className="hubFollow" key={c.channel} href={channelHref(c.channel)}><strong>{channelLabels.get(c.channel)||c.channel}</strong><span>Source tools →</span></a>)}</div></details>}
      <section className="hubPanel hubPerformance" id="hubPerformance">
       <div className="hubTitle"><div><h2>Creator performance</h2><p>Totals for your account-owned and verified managed content.</p></div></div>
       <div className="hubStats">{([['Posts',creatorReady?fmt(metrics.posts):'—','viewer'],['Video playbacks',creatorReady?fmt(metrics.views):'—','watched'],['Likes received',creatorReady?fmt(metrics.likes):'—','liked'],['Saves received',creatorReady?fmt(metrics.saves):'—','saved'],['Reposts received',creatorReady?fmt(repostsReceived):'—','following']] as [string,string,keyof typeof glyphs][]).map(([label,count,glyph])=><div className="hubStat" key={label}><Glyph name={glyph}/><strong>{count}</strong><span>{label}</span></div>)}</div>
       <p className="hubMuted">Playbacks count distinct browsers per post, including automatic previews. Public reposts connect viewers to your original posts and help them discover your content. Article views, watch time and earnings are not available here.</p>
      </section>
      <div className="hubCreatorGrid" id="hubMonetization">
       <section className="hubPanel hubEarnPanel">
        <p className="hubEyebrow">EARN FROM SUPPORTERS</p><h2>Monetization</h2><p>{audience==='adult'?'No minimum followers, views or watch hours. Paid comments require an eligible payout account and active checkout.':'Paid comments, creator payouts and advertising are available to eligible adult accounts.'}</p>
        <div className="hubEarnStatus"><Glyph name="wallet"/><div><strong>Paid earnings &amp; payouts</strong><small>Not available in this dashboard yet</small></div></div>
        {creator[0]?<a className="hubPrimary" href={postHref(creator[0])}>Manage paid comments <Glyph name="arrow"/></a>:<a className="hubPrimary" href="/create?type=article">Publish your first post <Glyph name="arrow"/></a>}
        <a className="hubTextButton" href="/why-aempy">See how Aempy compares →</a>
       </section>
       <section className="hubPanel hubProgressPanel">
        <div className="hubTitle"><div><h2>Creator checklist</h2><p>Your next steps toward a professional creator profile.</p></div><span className="hubCount">{completed}/{complete.length}</span></div>
        <div className="hubProgress" role="progressbar" aria-label="Creator checklist progress" aria-valuemin={0} aria-valuemax={complete.length} aria-valuenow={completed}><span style={{width:completed/complete.length*100+'%'}}/></div>
        {complete.map(step=><div className="hubStep" key={step.title}><span className={step.done?'done':''}>{step.done?'✓':'○'}</span><span>{step.title}</span>{!step.done&&step.href&&<a href={step.href}>Open →</a>}</div>)}
       </section>
      </div>
      <section className="hubPanel" id="hubChannelContent"><div className="hubTitle"><div><h2>Your posts</h2><p>Open posts to manage content and comment settings.</p></div><a className="hubTextButton" href="/create?type=article">New article →</a></div>{creator.length?<><div className="hubCards">{creator.slice(0,creatorLimit).map(p=><PostCard key={p.id} post={p} detail={data.timeline?fmt(data.timeline.totals?.[postKey(p)]?.liked??0)+' likes · '+fmt(repostsFor(p))+' reposts':undefined}/>)}</div>{creator.length>creatorLimit&&<button type="button" className="hubSecondary" onClick={()=>setCreatorLimit(n=>n+12)}>Show more posts</button>}</>:<Empty title={data.posts?'No posts yet':'Your posts unavailable'} description="Publish a video or article. Your profile posts will appear here." href="/create?type=article" cta="Write an article"/>}</section>
      {browserPosts.length>0&&<section className="hubPanel"><h2>Shared from this browser</h2><p>These older videos are owned by this browser. You can link them to your profile without changing their original source credit or payout destination.</p><div className="hubCards">{browserPosts.slice(0,browserLimit).map(p=><div key={p.id}><PostCard post={p} detail={data.timeline?fmt(repostsFor(p))+' reposts':undefined}/>{audience==='adult'&&profileHref&&<button type="button" className="hubSecondary" onClick={()=>linkBrowserPost(p)}>Link to my profile</button>}</div>)}</div>{browserPosts.length>browserLimit&&<button type="button" className="hubSecondary" onClick={()=>setBrowserLimit(n=>n+12)}>Show more browser posts</button>}</section>}
     </div>}
     {tab==='settings'&&<div className="hubContent">
      <section className="hubWelcome"><div><p className="hubEyebrow">ACCOUNT CONTROL</p><h2>Account settings</h2><p>Manage your identity, security, preferences and privacy.</p></div></section>
      <section className="hubPanel"><h2>Public profile</h2><p>Update your public identity. Changes are recorded automatically. Existing content, followers and earnings stay attached to your account.</p>
       <form className="hubProfileForm" onSubmit={saveName}>
        <div className="hubPictureEditor"><span className="hubAvatar">{avatarNode(avatarSrc,draftName||identity.displayName)}</span><div><label htmlFor="profilePicture">Profile picture</label><input id="profilePicture" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>choosePicture(e.target.files?.[0])}/><button type="button" className="hubTextButton" onClick={()=>setAvatar(null)}>Remove picture</button></div></div>
        <label>Username <input aria-label="Username" required maxLength={20} value={draftHandle} onChange={e=>setDraftHandle(e.target.value)} autoCapitalize="none" spellCheck={false}/><small>Unique, 3–20 letters, numbers or underscores. Past handles remain reserved to you.</small></label>
        <label>Display name (optional) <input aria-label="Display name" maxLength={40} value={draftName} onChange={e=>setDraftName(e.target.value)}/></label>
        <button className="hubPrimary" type="submit" disabled={nameBusy||pictureBusy}>{pictureBusy?'Preparing image…':nameBusy?'Saving…':'Save profile'}</button>
        {nameStatus&&<p role="status">{nameStatus}</p>}
       </form>
       {primary&&<details className="hubAdvanced"><summary>Profile bio &amp; links</summary><form className="hubProfileForm" onSubmit={saveBio} key={primary.channel}>
        <label>Bio<textarea name="bio" maxLength={500} defaultValue={primary.draft?.bio||primary.profile?.bio||''}/></label><label><input type="checkbox" name="showBio" defaultChecked={primary.draft?.showBio??!!primary.profile?.bio}/> Show bio publicly</label>
        <label>Location <input name="location" maxLength={100} defaultValue={primary.draft?.location||primary.profile?.location||''}/></label><label><input type="checkbox" name="showLocation" defaultChecked={primary.draft?.showLocation??!!primary.profile?.location}/> Show location publicly</label>
        <label>Website links (one per line)<textarea name="links" defaultValue={(primary.draft?.links||primary.profile?.links||[]).join('\n')}/></label><label><input type="checkbox" name="showLinks" defaultChecked={primary.draft?.showLinks??!!primary.profile?.links?.length}/> Show links publicly</label>
        <button type="submit" className="hubPrimary">Save bio &amp; links</button>{bioStatus&&<p role="status">{bioStatus}</p>}
       </form></details>}
       <div className="hubProfileHistory"><h3>Public change history</h3><p>{identity.trackingSince?'Recorded since '+new Date(identity.trackingSince).toLocaleDateString('en-US',{timeZone:'UTC'}):'Change history will appear once tracking is available.'}</p>{identity.history&&Object.entries({username:'Username',displayName:'Display name',avatar:'Profile picture'}).map(([key,label])=>{const dates=identity.history![key as keyof NonNullable<ProfileDetails['history']>];return <div className="hubSetting" key={key}><span>{label}</span><strong>{dates.length} {dates.length===1?'change':'changes'}{dates.length?' · '+new Date(dates.at(-1)!).toLocaleDateString('en-US',{timeZone:'UTC'}):''}</strong></div>})}{identity.publicId&&<a className="hubSecondary" href={"/profile/"+identity.publicId}>View public profile →</a>}</div>
      </section>
      <section className="hubPanel"><h2>Sign-in &amp; security</h2><p>These details are private.</p><div className="hubSetting"><span>Content preferences</span><strong>{audience==='adult'?'Standard content':'Teen-appropriate content'}</strong></div><div className="hubSetting"><span>Date of birth</span><strong>Confirmed privately</strong></div><div className="hubSetting"><span>Email</span><strong>{user.email}</strong></div><div className="hubSetting"><span>Password</span><button className="hubSecondary" type="button" onClick={onPassword}>Change password</button></div><details className="hubAdvanced"><summary>Account ID &amp; legacy source access</summary><div className="hubSetting"><span>Account ID</span><code>{user.id}</code></div><p>Share your account ID with Aempy Studio only if requesting management of an external source.</p></details></section>
      <section className="hubPanel"><h2>Activity &amp; preferences</h2><div className="hubSetting"><span>Interests and creator follows</span><a className="hubSecondary" href="/account?interests=1">Edit preferences →</a></div><div className="hubSetting"><span>Viewing history on this device</span><button type="button" className="hubSecondary" onClick={clearHistory}>Clear history</button></div></section>
      <section className="hubPanel"><h2>Creator &amp; business tools</h2><div className="hubSetting"><span>Game ads</span><a className="hubSecondary" href="/games/sponsor">{sponsoring?'Continue to your ad':'Manage game ads'} →</a></div><div className="hubSetting"><span>Aempy Credits</span><a className="hubSecondary" href="/credits"><CreditBadge balance={creditBalance}/> Open →</a></div><div className="hubSetting"><span>Creator monetization</span><a className="hubTextButton" href="/why-aempy">Why Aempy →</a></div></section>
      <section className="hubPanel hubSupport"><h2>Support &amp; privacy</h2><div className="hubSetting"><span>Need help?</span><a className="hubTextButton" href="/help">Help &amp; safety →</a></div><div className="hubSetting"><span>Your privacy</span><a className="hubTextButton" href="/privacy">Privacy policy →</a></div><button type="button" className="hubSignOut" onClick={onSignOut}>Sign out</button></section>
     </div>}
    </div>
   </div>
   <footer className="hubFooter"><a href="/why-aempy">Why Aempy</a><a href="/how-it-works">How it works</a><a href="/help">Help &amp; safety</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></footer>
  </div>
  <nav className="hubBottomNav" aria-label="Main navigation"><a href="/"><Glyph name="home"/><span>Home</span></a><a href="/discover"><Glyph name="discover"/><span>Discover</span></a><a className="hubBottomCreate" href="/create"><Glyph name="create"/><span>Create</span></a><a href="/notifications" aria-label={unread?'Notifications, '+unread+' unread':'Notifications'}><Glyph name="bell"/><span>Notifications</span>{unread>0&&<span className="mobileNoticeBadge" aria-hidden="true">{unread>99?'99+':unread}</span>}</a><a href="/account" aria-current="page" ref={accountTrigger} aria-haspopup="dialog" aria-controls="mobileAccountDrawer" aria-expanded={drawerOpen} onClick={openAccountDrawer}><span className="mobileAccountAvatar" aria-hidden="true"><span className="mobileAccountInitial">{Array.from(identity.displayName.trim())[0]?.toUpperCase()||'A'}</span>{identity.avatarUrl&&<img key={identity.avatarUrl} src={identity.avatarUrl} alt="" onError={event=>{event.currentTarget.hidden=true}}/>}</span><span>Account</span></a></nav>
  <dialog ref={accountDrawer} id="mobileAccountDrawer" className="mobileAccountDrawer" aria-labelledby="mobileAccountTitle" onClose={()=>{setDrawerOpen(false);accountTrigger.current?.focus({preventScroll:true})}} onClick={e=>{if(e.target===e.currentTarget)closeAccountDrawer()}}>
   <div className="mobileAccountPanel">
    <div className="mobileAccountHead"><h2 id="mobileAccountTitle">Account</h2><button type="button" className="mobileAccountClose" aria-label="Close account menu" onClick={closeAccountDrawer}>×</button></div>
    <nav aria-label="Account menu">
     <a href="/account" aria-current="page" onClick={e=>{e.preventDefault();closeAccountDrawer()}}><Glyph name="account"/><span>My account</span><span className="mobileAccountArrow" aria-hidden="true">›</span></a>
     <a href="/interests"><Glyph name="collections"/><span>My interests</span><span className="mobileAccountArrow" aria-hidden="true">›</span></a>
     <a href="/save-history"><Glyph name="saved"/><span>Save history</span><span className="mobileAccountArrow" aria-hidden="true">›</span></a>
     <a href="/communities"><Glyph name="communities"/><span>Communities</span><span className="mobileAccountArrow" aria-hidden="true">›</span></a>
     <a href="/collections/manage"><Glyph name="collections"/><span>My collections</span><span className="mobileAccountArrow" aria-hidden="true">›</span></a>
     <a href="/credits"><Glyph name="wallet"/><span>Aempy Credits</span><CreditBadge balance={creditBalance}/><span className="mobileAccountArrow" aria-hidden="true">›</span></a>
     <a href="/help"><Glyph name="help"/><span>Help &amp; safety</span><span className="mobileAccountArrow" aria-hidden="true">›</span></a>
    </nav>
   </div>
  </dialog>
 </div>
}
