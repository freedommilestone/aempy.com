(()=>{ 
 const current=window.AEMPY_AUDIENCE
 async function refresh(){
  try{
   const token=JSON.parse(localStorage.getItem('sb-fyiygeejsylbthfcddgi-auth-token')||'null')?.access_token
   if(!token){
    if(current&&current!=='guest'){await fetch('/age',{method:'DELETE',keepalive:true});location.reload()}
    return
   }
   const response=await fetch('/age',{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   const data=await response.json()
   const next=['adult','teen'].includes(data.status)?data.status:'guest'
   // A cookie was updated by the endpoint. Reload once when the server-rendered
   // audience differs, so embedded players and initial data match the policy.
   if(current&&current!==next&&(response.ok||current==='adult')){const key='aempy-age-refresh:'+location.pathname+':'+next;const previous=Number(sessionStorage.getItem(key)||0);if(Date.now()-previous>30000){sessionStorage.setItem(key,String(Date.now()));location.reload()}}
  }catch{}
 }
 window.aempyAgeReady=refresh()
 setInterval(refresh,10*60*1000)
 addEventListener('pageshow',e=>{if(e.persisted)refresh()})
})()
