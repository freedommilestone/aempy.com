'use client'
import {useEffect,useRef,useState} from 'react'
import type {Audience} from '../../lib/age'
import './earnings.css'

type Summary={
 currency:'usd';periodDays:30;from:number;to:number;gross:number;estimated:number;comments:number;earningItems:number;partial:boolean;
 daily:{day:string;gross:number;estimated:number;comments:number}[];
 top:{title:string;href?:string;kind:'post'|'badge';gross:number;estimated:number;comments:number}[]
}
const amount=(value:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value/100)
const dateShort=(value:string)=>new Date(value+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const moneyValid=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0
const valid=(d:any):d is Summary=>d?.currency==='usd'&&d.periodDays===30&&[d.gross,d.estimated,d.comments,d.earningItems].every(moneyValid)&&d.estimated<=d.gross&&Array.isArray(d.daily)&&d.daily.length===30&&d.daily.every((x:any)=>/^\d{4}-\d{2}-\d{2}$/.test(x.day)&&[x.gross,x.estimated,x.comments].every(moneyValid))&&Array.isArray(d.top)&&d.top.length<=5&&d.top.every((x:any)=>typeof x.title==='string'&&['post','badge'].includes(x.kind)&&[x.gross,x.estimated,x.comments].every(moneyValid))
function safeHref(href?:string){return href&&(/^\/(watch|articles)\/[\w-]{11}$/.test(href)||/^\/profile\/[a-f0-9]{64}\/badge\/(game|show)%3A[a-z0-9-]+\/(legacy|[a-f0-9]{32})$/.test(href))?href:null}
export default function EarningsPanel({userId,audience,getToken,firstPost,publicProfile}:{userId:string;audience:Audience;getToken:()=>Promise<string|null>;firstPost?:string;publicProfile?:string}){
 const [state,setState]=useState<{userId:string;summary:Summary|null;failed:boolean}>({userId,summary:null,failed:false})
 const [attempt,retry]=useState(0)
 const ref=useRef(getToken);ref.current=getToken
 useEffect(()=>{
  if(audience!=='adult')return
  const controller=new AbortController()
  let active=true,loading=false,lastChecked=0
  async function load(){
   if(loading||!active||Date.now()-lastChecked<30000)return
   loading=true
   try{
    const token=await ref.current();if(!token)throw Error('Sign in first.')
    const r=await fetch('/account/earnings',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
    if(!r.ok)throw Error('Earnings unavailable.')
    const d=await r.json()
    if(!valid(d))throw Error('Unexpected earnings data.')
    lastChecked=Date.now();if(active)setState({userId,summary:d,failed:false})
   }catch{if(active)setState(old=>({userId,summary:old.userId===userId?old.summary:null,failed:true}))}
   finally{loading=false}
  }
  load();const visible=()=>{if(!document.hidden)load()}
  document.addEventListener('visibilitychange',visible);window.addEventListener('pageshow',visible)
  return()=>{active=false;controller.abort();document.removeEventListener('visibilitychange',visible);window.removeEventListener('pageshow',visible)}
 },[userId,audience,attempt])
 const d=state.userId===userId?state.summary:null,failed=state.userId===userId&&state.failed
 const chart=d?.daily||[]
 const max=Math.max(1,...chart.map(x=>x.estimated))
 const ready=!!d&&!failed
 const money=(n:number|undefined)=>!ready||n===undefined||d!.partial&&n===0?'—':(d!.partial?'≥ ':'')+amount(n)
 const count=(n:number|undefined)=>!ready||n===undefined||d!.partial&&n===0?'—':(d!.partial?'≥ ':'')+n.toLocaleString()
 const goal=d?Math.min(100,d.estimated/100):0 // A motivational milestone, not a payout threshold.
 if(audience!=='adult')return <section className="earningsHero earningsTeen"><p className="earningsEyebrow">CREATOR EARNINGS</p><h2>Your potential starts here</h2><p>Earnings, paid comments and payout setup are available to eligible adult accounts. You can still explore games, shows and build your interests.</p><a className="hubSecondary" href="/discover">Explore Aempy →</a></section>
 return <div className="earningsDashboard" aria-label="Creator earnings dashboard">
  <section className="earningsHero">
   <div className="earningsTop"><div><p className="earningsEyebrow">YOUR EARNINGS</p><h2>Estimated creator earnings</h2></div><span className="earningsPeriod">Last 30 days · USD</span></div>
   <div className="earningsAmount" aria-live="polite">{money(d?.estimated)}</div>
   <p className="earningsCaption">Your recorded creator share of confirmed live paid comments.</p>
   <div className="earningsMetrics"><div><small>Gross support</small><strong>{money(d?.gross)}</strong></div><div><small>Paid comments</small><strong>{count(d?.comments)}</strong></div><div><small>Earning posts &amp; badges</small><strong>{count(d?.earningItems)}</strong></div></div>
   {!d&&!failed?<p role="status" className="earningsNotice">Checking your confirmed payments…</p>:failed?<p role="status" className="earningsNotice">Could not refresh earnings. <button type="button" onClick={()=>retry(n=>n+1)}>Try again</button></p>:d?.partial?<p className="earningsNotice">Some records are unavailable. Amounts shown exclude missing records and are not complete totals.</p>:null}
   <p className="earningsDisclosure">Before refunds, reversals, payout fees and taxes. Not an available payout balance; demo credits and known self-payments are excluded. Older removed or unlinked content may be missing.</p>
  </section>
  <section className="hubPanel earningsChartPanel"><div className="earningsSectionHead"><div><h2>Earnings activity</h2><p>Recorded creator share by day (UTC)</p></div><span>30 days</span></div>
   {ready?<><div className="earningsPlot" role="img" aria-label={d!.partial&&!d!.estimated?'Earnings records are incomplete.':d!.estimated?'Daily earnings over 30 days, estimated total '+amount(d!.estimated)+'.':'No confirmed creator earnings recorded for this period.'}>{chart.map(x=><div className="earningsBar" key={x.day} title={dateShort(x.day)+' · '+amount(x.estimated)}><span style={{height:x.estimated?Math.max(5,100*x.estimated/max)+'%':'2px'}} data-positive={x.estimated>0}/></div>)}</div><div className="earningsDates"><span>{dateShort(chart[0].day)}</span><span>{dateShort(chart[chart.length-1].day)}</span></div></>:<div className="earningsPlot earningsPlotUnavailable" aria-hidden="true"/>}
   {ready&&!d!.estimated&&!d!.partial&&<p className="earningsFlat">Your first paid comment will start this chart.</p>}
  </section>
  <section className="hubPanel earningsGoal"><div className="earningsGoalIcon" aria-hidden="true">↗</div><div><p className="earningsEyebrow">YOUR FIRST MILESTONE</p><h2>Earn $100 in a month</h2><p>You don't need a minimum audience. Start with one post or a badge discussion.</p>{ready&&<><div className="earningsGoalTrack" role="progressbar" aria-label="100 dollar monthly earnings milestone" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,Math.floor(d!.estimated/100))}><span style={{width:goal+'%'}}/></div><small>{money(d!.estimated)} of $100 · personal goal, not a payout minimum</small></>}</div><a className="hubPrimary" href={firstPost||'/create'}>{firstPost?'Manage paid comments':'Create your first post'} →</a></section>
  <section className="hubPanel earningsTopPanel"><div className="earningsSectionHead"><div><h2>What's earning</h2><p>Top posts and paid badge discussions this period</p></div><a href="/account?view=profile" className="hubTextButton">My Profile →</a></div>
   {ready&&d!.top.length?<div className="earningsTopList">{d!.top.map((row,i)=><div key={i+'-'+row.title} className="earningsTopRow"><span className="earningsRank">{i+1}</span><div><strong>{safeHref(row.href)?<a href={safeHref(row.href)!}>{row.title}</a>:row.title}</strong><small>{row.kind==='badge'?'Badge discussion':'Post'} · {row.comments} paid {row.comments===1?'comment':'comments'}</small></div><strong>{amount(row.estimated)}</strong></div>)}</div>:<div className="earningsEmpty"><p>{ready&&!d!.partial?'No earning content yet.':ready?'No additional confirmed records available.':'Earnings details will appear here when available.'}</p>{publicProfile&&<a className="hubTextButton" href={publicProfile+'#profileInterests'}>Showcase a badge →</a>}</div>}
   <div className="earningsBottomActions"><a className="hubSecondary" href="/account?view=profile&section=interests">Interest badges →</a><a className="hubTextButton" href="/why-aempy">How Aempy monetization works →</a></div>
  </section>
 </div>
}
