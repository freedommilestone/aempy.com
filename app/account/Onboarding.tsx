'use client'
import {useEffect,useState} from 'react'
import type {Preferences} from '../../lib/preferences'
import './onboarding.css'

type Topic={id:string;label:string;icon:string}
type Game={id:string;name:string;genre:string;art:string|null;top:boolean}
type Creator={channel:string;label:string;avatar?:string;posts:number;game:string;aiTypes?:string[]}
type Options={preferences:Preferences;topics:Topic[];games:Game[];creators:Creator[]}
const listToggle=(values:string[],id:string,max:number)=>values.includes(id)?values.filter(x=>x!==id):values.length<max?[...values,id]:values
export default function Onboarding({getToken,onComplete,editing=false}:{getToken:()=>Promise<string|null>;onComplete:(value:Preferences)=>void;editing?:boolean}){
 const [options,setOptions]=useState<Options|null>(null),[topics,setTopics]=useState<string[]>([]),[games,setGames]=useState<string[]>([]),[following,setFollowing]=useState<string[]>([]),[selected,setSelected]=useState<string[]>([])
 const [stage,setStage]=useState(1),[query,setQuery]=useState(''),[creatorQuery,setCreatorQuery]=useState(''),[more,setMore]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[attempt,retry]=useState(0)
 async function request(url:string,body?:unknown,signal?:AbortSignal){
  const token=await getToken();if(!token)throw Error('Sign in again.')
  const response=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal,cache:'no-store'})
  const result=await response.json()
  if(!response.ok)throw Error(result?.error||'Could not load preferences.')
  return result
 }
 useEffect(()=>{
  const controller=new AbortController();setError('');setOptions(null)
  Promise.all([request('/preferences?options=1',undefined,controller.signal),request('/subscriptions',{action:'read'},controller.signal),request('/profiles/social',undefined,controller.signal).catch(()=>null)]).then(([data,subs,social])=>{
   if(controller.signal.aborted)return
   setOptions(data);setTopics(data.preferences.topics);setGames(data.preferences.games.filter((id:string)=>data.games.some((g:Game)=>g.id===id)));setFollowing([...new Set<string>([...(subs.channels||[]).filter((c:{following:boolean})=>c.following).map((c:{channel:string})=>c.channel),...(social?.people||[]).flatMap((p:{channelKey?:string})=>p.channelKey?[p.channelKey]:[])])])
  }).catch(e=>{if(!controller.signal.aborted)setError(e.message||'Suggestions unavailable.')})
  return ()=>controller.abort()
 },[attempt])
 async function complete(skip=false){
  if(busy)return
  setBusy(true);setError('')
  try{
   if(!skip&&selected.length){await request('/subscriptions',{action:'followMany',names:selected});try{localStorage.setItem('aempy-connections-revision',String(Date.now())+':'+Math.random())}catch{}window.dispatchEvent(new Event('aempy-connections-changed'))}
   const response=await request('/preferences',skip?{skip:true}:{topics,games,completed:true})
   if(response.signals){try{const s=JSON.parse(localStorage.getItem('sb-fyiygeejsylbthfcddgi-auth-token')||'null');if(s?.user?.id)localStorage.setItem('aempy-'+s.user.id+'-preferences',JSON.stringify(response.signals))}catch{}}
   onComplete(response.preferences)
  }catch(e){setError(e instanceof Error?e.message:'Could not save your choices. Try again.')}
  finally{setBusy(false)}
 }
 const q=query.trim().toLowerCase(),cq=creatorQuery.trim().toLowerCase()
 const ordered=[...(options?.games||[])].sort((a,b)=>Number(games.includes(b.id))-Number(games.includes(a.id))||Number(b.top)-Number(a.top)||a.name.localeCompare(b.name))
 const filtered=ordered.filter(g=>!q||(g.name+' '+g.genre).toLowerCase().includes(q))
 const shown=filtered.slice(0,more||q?60:12)
 const favNames=new Set(options?.games.filter(g=>games.includes(g.id)).map(g=>g.name)||[])
 const aiChoices=new Set(topics.filter(t=>t.startsWith('ai-')).map(t=>({'ai-anime':'anime','ai-shows':'show','ai-films':'film','ai-clips':'clip'}[t]||'')))
 const creatorScore=(c:Creator)=>Number(favNames.has(c.game))*2+Number(c.aiTypes?.some(type=>aiChoices.has(type))||false)
 const creators=(options?.creators||[]).filter(c=>!cq||(c.label+' '+c.game).toLowerCase().includes(cq))
 return <main className="onboardPage">
  <header className="onboardTop"><a href="/" className="onboardBrand" aria-label="Aempy home">aempy<span>.</span></a><button type="button" className="onboardSkip" disabled={busy} onClick={()=>editing?onComplete(options?.preferences||{topics:[],games:[],completed:true}):complete(true)}>{editing?'Cancel':'Skip for now'}</button></header>
  <div className="onboardWrap">
   <div className="onboardProgress" role="progressbar" aria-label="Onboarding progress" aria-valuemin={1} aria-valuemax={2} aria-valuenow={stage}><span className="onboardStep on"/><span className={'onboardStep '+(stage===2?'on':'')}/></div>
   <div className="onboardIntro"><p className="onboardEyebrow">STEP {stage} OF 2 · {editing?'YOUR PREFERENCES':'MAKE AEMPY YOURS'}</p><h1>{stage===1?'What do you enjoy?':'Find creators to follow'}</h1><p>{stage===1?'Pick the kinds of games and entertainment you want to see. Your Home feed will still include all eligible content.':'Follow creators and sources that match the content available to your account. You can always follow or unfollow more later.'}</p></div>
   {error&&<div className="onboardAlert" role="alert">{error} {!options&&<button type="button" onClick={()=>retry(n=>n+1)}>Try again</button>}<button type="button" onClick={()=>onComplete({...(options?.preferences||{topics:[],games:[]}),completed:true})}>Continue without saving</button></div>}
   {!options&&!error&&<p className="onboardLoading" role="status">Finding suggestions…</p>}
   {options&&stage===1&&<>
    <section className="onboardSection"><div className="onboardSectionHead"><div><h2>Interests</h2><p>Choose up to 8.</p></div><span>{topics.length}/8</span></div><div className="onboardTopics">{options.topics.map(t=><button type="button" key={t.id} aria-pressed={topics.includes(t.id)} onClick={()=>setTopics(old=>listToggle(old,t.id,8))} disabled={!topics.includes(t.id)&&topics.length===8}><span aria-hidden="true">{t.icon}</span>{t.label}<b aria-hidden="true">{topics.includes(t.id)?'✓':'+'}</b></button>)}</div></section>
    <section className="onboardSection"><div className="onboardSectionHead"><div><h2>Favorite games</h2><p>Choose up to 12, or search the directory.</p></div><span>{games.length}/12</span></div><input className="onboardSearch" type="search" aria-label="Search available games" placeholder="Search games or genres" value={query} onChange={e=>setQuery(e.target.value)}/><div className="onboardGames">{shown.map(g=><button key={g.id} type="button" aria-pressed={games.includes(g.id)} disabled={!games.includes(g.id)&&games.length===12} onClick={()=>setGames(old=>listToggle(old,g.id,12))}>{g.art?<img src={g.art} alt="" loading="lazy" onError={e=>e.currentTarget.hidden=true}/>:<span className="onboardGameFallback" aria-hidden="true">◇</span>}<div><strong>{g.name}</strong><small>{g.genre}</small></div><b aria-hidden="true">{games.includes(g.id)?'✓':'+'}</b></button>)}</div>{!shown.length&&<p>No matching eligible games.</p>}{!q&&filtered.length>12&&<button type="button" className="onboardMore" onClick={()=>setMore(v=>!v)}>{more?'Show fewer games':'Show more games'}</button>}</section>
   </>}
   {options&&stage===2&&<section className="onboardSection"><div className="onboardSectionHead"><div><h2>Available creators</h2><p>Choose up to 12 new follows.</p></div><span>{selected.length}/12</span></div><input className="onboardSearch" type="search" aria-label="Search creators" placeholder="Search creators or games" value={creatorQuery} onChange={e=>setCreatorQuery(e.target.value)}/><div className="onboardCreators">{[...creators].sort((a,b)=>creatorScore(b)-creatorScore(a)).map(c=><button type="button" key={c.channel} aria-pressed={following.includes(c.channel)||selected.includes(c.channel)} disabled={following.includes(c.channel)||(!selected.includes(c.channel)&&selected.length>=12)} onClick={()=>setSelected(old=>listToggle(old,c.channel,12))}>{c.avatar?<img src={c.avatar} alt=""/>:<span className="onboardCreatorFallback">{c.label.slice(0,1).toUpperCase()}</span>}<span><strong>{c.label}</strong><small>{c.game} · {c.posts} {c.posts===1?'post':'posts'}</small></span><b>{following.includes(c.channel)?'Following':selected.includes(c.channel)?'✓ Selected':'+ Follow'}</b></button>)}</div>{!creators.length&&<p>No eligible creators match your search yet. You can follow creators from Home later.</p>}</section>}
   <div className="onboardActions">{stage===2?<button type="button" className="onboardBack" disabled={busy} onClick={()=>setStage(1)}>← Back</button>:<span>{topics.length+games.length} selected</span>}{stage===1?<button type="button" className="onboardPrimary" disabled={!options||busy} onClick={()=>{setStage(2);window.scrollTo(0,0)}}>Continue →</button>:<button type="button" className="onboardPrimary" disabled={!options||busy} onClick={()=>complete()}>{busy?'Saving…':'Finish & explore →'}</button>}</div>
  </div>
 </main>
}
