;(()=>{
 const current=window.AEMPY_AUDIENCE
 if(!current)return
 const key='sb-fyiygeejsylbthfcddgi-auth-token'
 const identity=()=>{try{return JSON.parse(localStorage.getItem(key)||'null')?.user?.id||null}catch{return null}}
 const initialUser=identity()
 function token(){try{const s=JSON.parse(localStorage.getItem(key)||'null');return s?.expires_at>Date.now()/1000?s.access_token:null}catch{return null}}
 let pending,again=false,reloading=false
 function reload(){
  if(reloading)return
  reloading=true
  // Do not leave an adult-only page visible during navigation after sign-out.
  if(current==='adult')document.documentElement.style.visibility='hidden'
  location.reload()
 }
 async function check(){
  await window.aempyRestoreMember?.()
  const active=token()
  if(!active){
   if(current!=='guest'||initialUser&&initialUser!==identity()){await fetch('/age',{method:'DELETE',keepalive:true,signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(5000):undefined}).catch(()=>{});reload()}
   return
  }
  try{
   const response=await fetch('/age',{headers:{Authorization:'Bearer '+active},cache:'no-store',signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(7000):undefined})
   const data=await response.json()
   if(active!==token()){again=true;return}
   const next=response.ok&&['adult','teen'].includes(data.status)?data.status:'guest'
   // Only reload to reflect an actual server-issued audience. No age prompt
   // or repetitive birthday dialog is shown during ordinary browsing.
   if(initialUser&&initialUser!==identity()){reload();return}
   if(current!==next){
    if(next==='guest'&&current==='adult'){reload();return}
    if(response.ok){
     const guard='aempy-age-refresh:'+location.pathname+':'+next
     const previous=Number(sessionStorage.getItem(guard)||0)
     if(Date.now()-previous>15000){sessionStorage.setItem(guard,String(Date.now()));reload()}
    }
   }
  }catch{/* Network interruption does not log the member out. */}
 }
 function refresh(){
  if(reloading)return Promise.resolve()
  if(pending){again=true;return pending}
  pending=check().finally(()=>{pending=null;if(again&&!reloading){again=false;refresh()}})
  window.aempyAgeReady=pending
  return pending
 }
 window.aempyAgeReady=refresh()
 setInterval(refresh,10*60*1000)
 addEventListener('storage',e=>{if(e.key===key||e.key===null){if(current==='adult'&&!token()){try{if(!JSON.parse(localStorage.getItem(key)||'null')?.refresh_token)document.documentElement.style.visibility='hidden'}catch{}}refresh()}})
 addEventListener('pageshow',e=>{if(e.persisted)refresh()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
})()
