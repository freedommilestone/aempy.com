'use client'
import {useEffect,useRef,useState} from 'react'
export function useNotificationUnread({userId,getToken}:{userId:string;getToken:()=>Promise<string|null>}){
 const [unread,setUnread]=useState(0)
 const tokenRef=useRef(getToken);tokenRef.current=getToken
 useEffect(()=>{
  let active=true,busy=false,last=0,controller:AbortController|undefined
  setUnread(0)
  async function refresh(force=false){
   if(!active||busy||document.hidden||(!force&&Date.now()-last<120000))return
   busy=true;last=Date.now();controller=new AbortController()
   try{
    const t=await tokenRef.current();if(!t||!active)return
    const r=await fetch('/notifications/api',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({action:'read',summary:true}),cache:'no-store',signal:controller.signal})
    if(r.ok){const data=await r.json();if(active&&Number.isFinite(data.unread))setUnread(Math.max(0,data.unread))}
   }catch{/* Do not interrupt the account interface on temporary outage */}
   finally{busy=false}
  }
  function onVisible(){refresh()}
  refresh(true);const timer=setInterval(onVisible,120000)
  document.addEventListener('visibilitychange',onVisible);window.addEventListener('pageshow',onVisible)
  return()=>{active=false;controller?.abort();clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);window.removeEventListener('pageshow',onVisible)}
 },[userId])
 return unread
}
export default function NotificationBell({unread}:{unread:number}){
 return <a className="hubNoticeBell" href="/notifications" aria-label={unread?'Notifications, '+unread+' unread':'Notifications'}><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>{unread>0&&<span className="hubNoticeBadge">{unread>99?'99+':unread}</span>}</a>
}
