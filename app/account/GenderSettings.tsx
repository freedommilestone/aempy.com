'use client'

import {useEffect,useRef,useState,type FormEvent} from 'react'
import {genderOptions,validGender,type Gender} from '../../lib/gender'

type Status='idle'|'loading'|'ready'|'error'
export default function GenderSettings({userId,getToken}:{userId:string;getToken:()=>Promise<string|null>}){
 const [open,setOpen]=useState(false)
 const [state,setState]=useState<Status>('idle')
 const [gender,setGender]=useState<Gender|''>('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 const tokenRef=useRef(getToken);tokenRef.current=getToken
 const saveRef=useRef<AbortController|null>(null)
 useEffect(()=>()=>saveRef.current?.abort(),[])
 useEffect(()=>{
  if(!open)return
  const controller=new AbortController()
  setState('loading');setMessage('')
  async function load(){
   const token=await tokenRef.current()
   if(!token||controller.signal.aborted)throw Error()
   const r=await fetch('/account/gender',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
   const data=await r.json()
   if(!r.ok||!data||(data.gender!==null&&!validGender(data.gender)))throw Error()
   if(!controller.signal.aborted){setGender(data.gender||'');setState('ready')}
  }
  load().catch(()=>{if(!controller.signal.aborted){setState('error');setMessage('Could not load your private details. Close and reopen to retry.')}})
  return()=>controller.abort()
 // Load only when opened, not on the earnings dashboard or profile.
 },[open,userId])
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(state!=='ready'||busy)return
  const controller=new AbortController();saveRef.current=controller;setBusy(true);setMessage('')
  try{
   const token=await tokenRef.current()
   if(!token||controller.signal.aborted)throw Error('Sign in again.')
   const r=await fetch('/account/gender',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({accountId:userId,gender:gender||null}),cache:'no-store',signal:controller.signal})
   const data=await r.json()
   if(!r.ok||data.gender!==(gender||null))throw Error(data.error||'Could not save your answer.')
   if(!controller.signal.aborted)setMessage(gender?'Private details saved.':'Gender answer cleared.')
  }catch(e){if(!controller.signal.aborted)setMessage(e instanceof Error?e.message:'Could not save your answer.')}
  finally{if(!controller.signal.aborted)setBusy(false)}
 }
 return <details className="hubAdvanced privateGenderSettings" onToggle={e=>setOpen(e.currentTarget.open)}><summary>Gender (optional)</summary>
  <p className="hubMuted">This answer is private. It will not appear on your profile or be shared with advertisers.</p>
  {state==='loading'&&<p role="status">Loading private details…</p>}
  {state==='ready'&&<form className="hubProfileForm" onSubmit={save}><label>Gender<select aria-label="Gender (optional)" value={gender} disabled={busy} onChange={e=>setGender(validGender(e.target.value)?e.target.value:'')}><option value="">Prefer not to say</option>{genderOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label><button className="hubPrimary" type="submit" disabled={busy}>{busy?'Saving…':'Save gender'}</button></form>}
  {message&&<p role="status">{message}</p>}
 </details>
}
