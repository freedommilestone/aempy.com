;(()=>{
 const config=window.AEMPY_AUTH_CONFIG
 const key=config?.storageKey||'sb-fyiygeejsylbthfcddgi-auth-token'
 const stored=()=>{try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}}
 const valid=()=>{const s=stored();return s?.user?.id&&typeof s.access_token==='string'&&s.expires_at>Date.now()/1000?s:null}
 window.aempyMemberSession=valid
 let client,loading,pending,clearing=Promise.resolve(),last=stored()?.access_token||null,lastUser=stored()?.user?.id||null
 async function changed(){
  const s=stored(),current=s?.access_token||null,user=s?.user?.id||null
  if(current===last&&user===lastUser)return clearing
  const previousUser=lastUser
  last=current;lastUser=user
  if(previousUser&&previousUser!==user)clearing=fetch('/age',{method:'DELETE',keepalive:true,signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(5000):undefined}).catch(()=>{})
  await clearing
  try{if(current)localStorage.setItem('aempy-member','1');else localStorage.removeItem('aempy-member')}catch{}
  // Storage events are not sent to the tab that writes localStorage. Existing
  // private surfaces listen to this event to refresh, or clear on sign-out.
  window.dispatchEvent(new StorageEvent('storage',{key}))
 }
 function getClient(){
  if(client)return Promise.resolve(client)
  if(loading)return loading
  if(!config?.url||!config?.key||!stored()?.refresh_token)return Promise.resolve(null)
  loading=new Promise((resolve,reject)=>{
   const initialize=()=>{
    try{
     client=window.supabase.createClient(config.url,config.key,{auth:{storageKey:key,flowType:'pkce',detectSessionInUrl:false,persistSession:true,autoRefreshToken:true}})
     client.auth.onAuthStateChange(()=>{setTimeout(changed,0)})
     resolve(client)
    }catch(e){reject(e)}
   }
   if(window.supabase?.createClient){initialize();return}
   const script=document.createElement('script');script.src='/member-session/sdk';script.onload=initialize;script.onerror=reject;document.head.append(script)
  }).catch(()=>null).finally(()=>{loading=null})
  return loading
 }
 async function restore(){
  if(!stored()?.refresh_token)return valid()
  if(pending)return pending
  pending=(async()=>{
   try{
    const c=await getClient()
    if(c)await c.auth.getSession() // SDK serializes refreshes across tabs.
   }catch{/* Transient errors must not erase a saved session. */}
   await changed()
   return valid()
  })().finally(()=>{pending=null})
  return pending
 }
 function foregroundRestore(){
  const task=restore(),s=valid()
  if(s&&s.expires_at-Date.now()/1000>60)return Promise.resolve(s)
  let timer;return Promise.race([task,new Promise(resolve=>{timer=setTimeout(()=>resolve(valid()),7000)})]).finally(()=>clearTimeout(timer))
 }
 window.aempyRestoreMember=foregroundRestore
 // Restore immediately on arrival and again when the browser wakes. Refresh
 // tokens stay in the SDK's existing browser session, never sent to Aempy.
 window.aempyMemberReady=foregroundRestore()
 addEventListener('pageshow',e=>{if(e.persisted)restore()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)restore()})
 addEventListener('storage',e=>{if((e.key===key||e.key===null)&&stored()?.refresh_token&&!client)restore()})
})()
