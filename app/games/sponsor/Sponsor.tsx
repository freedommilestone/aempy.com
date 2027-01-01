'use client'
import {useEffect,useRef,useState} from 'react'
import {createClient} from '@supabase/supabase-js'
import type {Creative} from '../../../lib/boosts'
import {memberStorageKey} from '../../../lib/member-session-config'

const initial={title:'',sponsor:'',pitch:'',url:'',theme:'forest'}
type Delivery={title:string,total:number,remaining:number}
const url=process.env.NEXT_PUBLIC_SUPABASE_URL
const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const auth=typeof window!=='undefined'&&url&&key?createClient(url,key,{auth:{storageKey:memberStorageKey,flowType:"pkce",detectSessionInUrl:false,persistSession:true,autoRefreshToken:true}}).auth:null
export default function Sponsor(){
 const [state,setState]=useState('loading')
 const [ad,setAd]=useState<Creative>(initial)
 const [plans,setPlans]=useState<Record<string,number>>({})
 const [quantity,choose]=useState('250')
 const [enabled,enable]=useState(false)
 const [approved,setApproved]=useState<{ad:Creative;quantity:string}|null>(null)
 const [busy,setBusy]=useState(false)
 const [message,tell]=useState('')
 const [campaigns,list]=useState<Delivery[]>([])
 const [returnTo,setReturnTo]=useState('/games/sponsor')
 const owner=useRef<string|null>(null),generation=useRef(0)
 async function request(action:string){
  const version=++generation.current
  setBusy(true)
  tell('')
  try{
   const session=(await auth?.getSession())?.data.session,token=session?.access_token
   if(version!==generation.current)return
   if(!session||!token){owner.current=null;setState('signin');return}
   if(action!=='read'&&owner.current!==session.user.id){setAd(initial);setState('loading');void request('read');return}
   owner.current=session.user.id
   const response=await fetch('/game-ads',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action,ad,quantity,amount:plans[quantity]})})
   if(version!==generation.current)return
   if(response.status===401){setState('signin');return}
   const data=await response.json()
   if(version!==generation.current)return
   if(!response.ok)throw Error(data?.error||'Could not save ad.')
   if(action==='read'){
    setApproved(null)
    const id=new URLSearchParams(location.search).get('draft')
    if(id){
     const selected=await fetch('/ads/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action:'read'}),cache:'no-store'})
     if(!selected.ok)throw Error('Could not load the selected campaign draft.')
     const snapshot=await selected.json()
     if(version!==generation.current)return
     const row=snapshot.drafts?.find((r:{id:string;kind:string;archived:boolean})=>r.id===id&&r.kind==='game'&&!r.archived)
     if(!row)throw Error('This campaign draft is not available.')
     const selectedAd={title:row.title,sponsor:row.sponsor,pitch:row.pitch,url:row.url,theme:row.theme};setAd(selectedAd);choose(row.quantity)
     if(snapshot.reviews?.some((r:{draftId:string;draftVersion:number;status:string})=>r.draftId===row.id&&r.draftVersion===row.version&&r.status==='approved'))setApproved({ad:selectedAd,quantity:row.quantity})
    }else if(data.draft){setAd(data.draft.ad);choose(data.draft.quantity)}
    setPlans(data.plans)
    enable(data.enabled)
    list(data.campaigns)
    setState('ready')
    if(location.search.includes('return=1'))tell('Payment confirmation may take a moment. Refresh to check delivery below.')
   }else if(data.url)location.assign(data.url)
   else tell('Draft saved to your account.')
  }catch(e){
   if(version!==generation.current)return
   if(action==='read')setState('error')
   tell(e instanceof Error?e.message:'Please try again.')
  }finally{if(version===generation.current)setBusy(false)}
 }
 useEffect(()=>{
  setReturnTo(location.pathname+location.search);void request('read')
  const listener=auth?.onAuthStateChange((event,session)=>{
   if(event==='INITIAL_SESSION'||session?.user.id===owner.current)return
   generation.current++;owner.current=null;setAd(initial);list([]);enable(false);tell('');setState('loading')
   // Don't await another Supabase auth request inside the auth callback.
   setTimeout(()=>{void request('read')},0)
  })
  return()=>{generation.current++;listener?.data.subscription.unsubscribe()}
 },[])
 const approvedExact=!!approved&&approved.quantity===quantity&&Object.keys(ad).every(k=>ad[k as keyof Creative]===approved.ad[k as keyof Creative])
 if(state==='loading')return <p>Loading your ads…</p>
 if(state==='error')return <div role="status"><p>{message||'Unable to load your ads.'}</p><button onClick={()=>request('read')}>Retry loading ads</button></div>
 if(state==='signin')return <div className="adLogin"><h2>Sign in to create an ad</h2><p>Eligible adult Aempy accounts can sponsor a game. Save a draft, preview your creative and track qualified impressions here.</p><a className="adPrimary" href={"/account?returnTo="+encodeURIComponent(returnTo)}>Sign in</a> <a href={"/account?signup=1&returnTo="+encodeURIComponent(returnTo)}>Create account</a></div>
 function field(name:keyof Creative){
  return {value:ad[name],required:true,onChange:(e:{target:{value:string}})=>setAd({...ad,[name]:e.target.value})}
 }
 return <div className="adColumns">
  <form onSubmit={e=>{e.preventDefault();void request('save')}}>
   <label>Game title<input {...field('title')} maxLength={60}/></label>
   <label>Public sponsor name<input {...field('sponsor')} maxLength={48}/></label>
   <label>Store link<input {...field('url')} type="url" maxLength={300} placeholder="https://store.steampowered.com/app/…"/></label>
   <small>Use a direct Steam or itch.io game link without tracking parameters.</small>
   <label>Ad text<textarea {...field('pitch')} rows={3} maxLength={150}/></label>
   <label>Background<select {...field('theme')}><option value="forest">Forest</option><option value="night">Night</option><option value="sunset">Sunset</option></select></label>
   <label>Impression package<select value={quantity} onChange={e=>choose(e.target.value)}>{Object.entries(plans).map(([n,c])=><option value={n} key={n}>{Number(n).toLocaleString('en-US')} impressions · US${c/100}</option>)}</select></label>
   <button disabled={busy}>Save draft</button>
   <button type="button" className="adPrimary" disabled={!enabled||!approvedExact||busy} onClick={e=>{if(e.currentTarget.form?.reportValidity())void request('checkout')}}>Continue to Stripe · US${plans[quantity]/100}</button>
   {!approvedExact&&<small>Submit the exact campaign for review in your <a href="/ads">Ads dashboard</a> before checkout.</small>}{!enabled&&<small>Payments are unavailable. You can still save a private draft.</small>}
   <div role="status">{message}</div>
  </form>
  <div><h2>Ad preview</h2>
   <div className={'gameAd '+ad.theme}><small>Ad · {ad.sponsor||'Your name'}</small><strong>{ad.title||'Game title'}</strong><div>{ad.pitch||'Tell players what makes this game worth trying.'}</div><b>View on {ad.url.includes('.itch.io/')?'itch.io':'Steam'} ↗</b></div>
   <p>Up to three distinct paid games rotate across Discover’s Featured Games shelves and reach eligible adult viewers. A qualified impression counts once per browser per campaign per UTC day when at least half the ad is visible for two seconds.</p>
   <p>Unused impressions never expire. Delivery depends on eligible traffic. Clicks and sales are not guaranteed.</p>
   <h2>Your campaigns</h2>
   {campaigns.length?campaigns.map((c,i)=><p key={i}>{c.title} · {c.total-c.remaining} of {c.total} impressions delivered</p>):<p>No paid campaigns yet.</p>}
  </div>
 </div>
}
