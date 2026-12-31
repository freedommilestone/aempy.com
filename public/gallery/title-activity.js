// One authenticated toggle per title. A real server acknowledgement changes
// the badge state; the normal link remains for sign-in and no-JavaScript use.
;(()=>{
 const link=document.querySelector('.gameLogActivity[data-activity-key]')
 if(!link)return
 const key=link.dataset.activityKey
 if(!/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(key))return
 const caption=link.querySelector('.gameSocialText small'),arrow=link.querySelector('.gameSocialArrow'),icon=link.querySelector('.gameSocialIcon'),notice=link.parentElement.querySelector('.gameActivityNotice')
 if(!caption||!arrow||!icon||!notice)return
 const storageKey=window.AEMPY_AUTH_CONFIG?.storageKey||'sb-fyiygeejsylbthfcddgi-auth-token'
 const session=()=>window.aempyMemberSession?.()||null
 const actionLabel=key.startsWith('game:')?'Played':'Watched'
 let generation=0,read,making=null,saved=null,timer,burst
 const same=(at,active)=>at===generation&&session()?.user?.id===active.user.id&&session()?.access_token===active.access_token
 function status(message,error=false){notice.textContent=message;notice.classList.toggle('activityError',error)}
 function clearCelebration(){clearTimeout(timer);link.classList.remove('activityCelebration');burst?.remove();burst=null}
 function starBurst(){
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
  burst=document.createElement('span');burst.className='activityStarBurst';burst.setAttribute('aria-hidden','true')
  const center=document.createElement('span');center.className='activityStarCenter';burst.append(center)
  const points=[[-20,-21,-40],[0,-27,18],[23,-20,58],[30,3,90],[19,22,140],[-17,23,-112],[-23,2,-76]]
  points.forEach(([x,y,r],i)=>{const particle=document.createElement('span');particle.className='activityStarParticle';particle.style.setProperty('--star-x',x+'px');particle.style.setProperty('--star-y',y+'px');particle.style.setProperty('--star-r',r+'deg');particle.style.setProperty('--star-delay',(i%3*.055)+'s');burst.append(particle)})
  icon.append(burst)
 }
 function render(entry,celebrate=false){
  saved=entry||null
  clearCelebration()
  link.classList.toggle('activityAdded',!!saved)
  link.setAttribute('aria-pressed',String(!!saved))
  link.setAttribute('aria-label',saved?actionLabel+', added to My Activity. Tap to remove.':actionLabel+', add to My Activity')
  link.title=saved?'Tap to remove from My Activity':'Add to My Activity'
  caption.textContent=saved?'Added · '+entry.status:'Add to your badges'
  arrow.textContent=saved?'✓':'›'
  if(celebrate){
   link.classList.add('activityCelebration');starBurst();status('Badge unlocked!')
   timer=setTimeout(()=>{clearCelebration();status('')},2400)
  }
 }
 function reset(){
  generation++;read?.abort();making?.abort();read=null;making=null
  link.removeAttribute('aria-busy');render(null);status('')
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
   if(Array.isArray(result.entries)&&!controller.signal.aborted&&same(at,active)&&!making)render(matching(result))
  }catch{}finally{if(read===controller)read=null}
 }
 link.setAttribute('role','button');link.setAttribute('aria-pressed','false')
 link.addEventListener('keydown',event=>{if(event.key===' '){event.preventDefault();link.click()}})
 link.addEventListener('click',async event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return
  event.preventDefault()
  if(making)return
  const previous=saved,remove=!!previous
  const controller=new AbortController(),at=generation;making=controller;read?.abort()
  clearCelebration();link.setAttribute('aria-busy','true');caption.textContent=remove?'Removing…':'Adding…';status('')
  let timeout
  try{
   await window.aempyMemberReady
   if(at!==generation||controller.signal.aborted)return
   const active=session()
   if(!active){location.assign(link.href);return}
   timeout=setTimeout(()=>controller.abort(),12000)
   const response=await fetch('/interests/api',{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+active.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:remove?'delete':'add',key}),signal:controller.signal})
   if(!same(at,active))return
   if(response.status===401||response.status===403){location.assign(link.href);return}
   const result=await response.json(),entry=matching(result)
   if(!response.ok||!Array.isArray(result.entries)||(remove?!!entry:!entry))throw Error(result.error||'Could not update badge. Try again.')
   render(entry,!remove&&result.addedKey===key)
   if(remove){status('Badge removed.');timer=setTimeout(()=>status(''),2000)}
  }catch(e){if(at===generation){render(previous);status(e?.message==='Library temporarily unavailable. Try again.'?'Badge storage unavailable. Try again later.':remove?'Could not remove badge. Tap to retry.':'Could not add badge. Tap to retry.',true)}}
  finally{clearTimeout(timeout);if(making===controller){making=null;link.removeAttribute('aria-busy')}}
 })
 addEventListener('storage',event=>{if(event.key===storageKey||event.key===null){reset();load()}})
 addEventListener('pagehide',reset)
 addEventListener('pageshow',event=>{if(event.persisted){reset();load()}})
 load()
})()
