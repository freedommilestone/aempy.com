// The title action saves an authenticated private badge in place. The normal
// link remains available without JavaScript and for sign-in/age confirmation.
;(()=>{
 const link=document.querySelector('.gameLogActivity[data-activity-key]')
 if(!link)return
 const key=link.dataset.activityKey
 if(!/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(key))return
 const caption=link.querySelector('.gameSocialText small'),arrow=link.querySelector('.gameSocialArrow'),notice=link.parentElement.querySelector('.gameActivityNotice')
 if(!caption||!arrow||!notice)return
 const storageKey=window.AEMPY_AUTH_CONFIG?.storageKey||'sb-fyiygeejsylbthfcddgi-auth-token'
 const session=()=>window.aempyMemberSession?.()||null
 let generation=0,read,making=null,saved=false,timer
 const same=(at,active)=>at===generation&&session()?.user?.id===active.user.id&&session()?.access_token===active.access_token
 function status(message,error=false){notice.textContent=message;notice.classList.toggle('activityError',error)}
 function reset(){
  generation++;read?.abort();making?.abort();read=null;making=null;saved=false;clearTimeout(timer)
  link.classList.remove('activityAdded','activityCelebration');link.removeAttribute('aria-busy')
  caption.textContent='Add to your badges';arrow.textContent='›';status('')
 }
 function render(entry,celebrate){
  saved=true
  link.classList.add('activityAdded')
  caption.textContent='Added · '+entry.status
  arrow.textContent='✓'
  if(celebrate){
   link.classList.add('activityCelebration');status('Badge added!')
   clearTimeout(timer);timer=setTimeout(()=>{link.classList.remove('activityCelebration');status('')},2400)
  }
 }
 const matching=data=>Array.isArray(data.entries)?data.entries.find(e=>e.key===key&&['Playing','Played','Watching','Watched','Completed'].includes(e.status)):null
 async function load(){
  const at=generation
  await window.aempyMemberReady
  const active=session()
  if(at!==generation||!active||making)return
  const controller=new AbortController();read=controller
  try{
   const response=await fetch('/interests/api?summary=1',{cache:'no-store',headers:{Authorization:'Bearer '+active.access_token},signal:controller.signal})
   if(!response.ok)return
   const result=await response.json()
   if(!controller.signal.aborted&&same(at,active)&&!making){const entry=matching(result);if(entry)render(entry,false)}
  }catch{}finally{if(read===controller)read=null}
 }
 link.addEventListener('click',async event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return
  if(saved){
   event.preventDefault()
   // Repeated taps, even after a reload, stay on the current title. A
   // previously saved badge is not a request to open signup or settings.
   if(!link.classList.contains('activityCelebration')){
    status('Already added to My Activity.')
    clearTimeout(timer);timer=setTimeout(()=>status(''),2400)
   }
   return
  }
  event.preventDefault()
  if(making)return
  const controller=new AbortController(),at=generation;making=controller;read?.abort()
  link.setAttribute('aria-busy','true');caption.textContent='Adding…';status('')
  let timeout
  try{
   await window.aempyMemberReady
   if(at!==generation||controller.signal.aborted)return
   const active=session()
   if(!active){location.assign(link.href);return}
   timeout=setTimeout(()=>controller.abort(),12000)
   const response=await fetch('/interests/api',{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+active.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:'add',key}),signal:controller.signal})
   if(!same(at,active))return
   if(response.status===401||response.status===403){location.assign(link.href);return}
   const result=await response.json()
   const entry=matching(result)
   if(!response.ok||!entry)throw Error(result.error||'Could not add badge. Try again.')
   render(entry,result.addedKey===key)
  }catch(e){if(at===generation){caption.textContent='Add to your badges';status(e?.message==='Library temporarily unavailable. Try again.'?'Badge storage unavailable. Try again later.':'Could not add badge. Tap to retry.',true)}}
  finally{clearTimeout(timeout);if(making===controller){making=null;link.removeAttribute('aria-busy')}}
 })
 addEventListener('storage',event=>{if(event.key===storageKey||event.key===null){reset();load()}})
 addEventListener('pagehide',reset)
 addEventListener('pageshow',event=>{if(event.persisted){reset();load()}})
 load()
})()
