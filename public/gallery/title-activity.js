// The public title community is the membership. This one-tap control never
// creates a collectible badge or a new paid badge discussion.
;(()=>{
 const link=document.querySelector('.gameLogActivity[data-activity-key]')
 if(!link)return
 const key=link.dataset.activityKey
 if(!/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(key))return
 const caption=link.querySelector('.gameSocialText small'),arrow=link.querySelector('.gameSocialArrow'),notice=link.parentElement.querySelector('.gameActivityNotice')
 if(!caption||!arrow||!notice)return
 const storageKey=window.AEMPY_AUTH_CONFIG?.storageKey||'sb-fyiygeejsylbthfcddgi-auth-token'
 const session=()=>window.aempyMemberSession?.()||null
 const label=key.startsWith('game:')?'Playing':'Watching'
 let generation=0,reading=null,making=null,joined=false,loaded=false,allowed=true,privateMembership=window.AEMPY_AUDIENCE==='teen'
 const same=(at,s)=>at===generation&&session()?.user?.id===s.user.id&&session()?.access_token===s.access_token
 function status(message,error=false){notice.textContent=message;notice.classList.toggle('activityError',error)}
 function render(member){joined=member===true;link.classList.toggle('activityAdded',joined);link.setAttribute('aria-pressed',String(joined));link.setAttribute('aria-label',label+(joined?' · Community member, tap to leave':privateMembership?' · Join community privately':' · Join public community'));link.title=joined?'Leave the title community':privateMembership?'Join this community privately':'Join this public community';caption.textContent=joined?'Community member':allowed?privateMembership?'Join community · Private':'Join community · Public':'Confirm age to join';arrow.textContent=joined?'✓':'›'}
 function reset(){generation++;reading?.abort();making?.abort();reading=making=null;loaded=false;allowed=true;link.removeAttribute('aria-busy');render(false);status('')}
 async function api(action,s,signal){
  const r=await fetch('/communities/api',{method:'POST',headers:{Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},cache:'no-store',signal,body:JSON.stringify({action,titleKey:key,summary:true,...(action==='title'?{}:{confirm:true})})})
  const data=await r.json().catch(()=>null)
  if(!r.ok){const e=Error(data?.error||'Community service unavailable.');e.status=r.status;throw e}
  if(typeof data?.joined!=='boolean'||data.title?.key!==key)throw Error('Community service unavailable.')
  return data
 }
 async function load(){
  const at=generation
  await window.aempyMemberReady
  const s=session();if(at!==generation||!s||making)return
  reading?.abort();const controller=new AbortController();reading=controller
  const timeout=setTimeout(()=>controller.abort(),12000)
  try{const result=await api('title',s,controller.signal);if(!controller.signal.aborted&&same(at,s)&&!making){loaded=true;allowed=true;privateMembership=result.privateMembership===true;render(result.joined)}}
  catch(e){if(same(at,s)&&e.status===403){allowed=false;render(false)}}
  finally{clearTimeout(timeout);if(reading===controller)reading=null}
 }
 link.setAttribute('role','button');render(false)
 link.addEventListener('keydown',event=>{if(event.key===' '){event.preventDefault();link.click()}})
 async function change(){
  if(making)return
  const controller=new AbortController(),at=generation,displayed=joined
  making=controller;reading?.abort();link.setAttribute('aria-busy','true');status('')
  let timeout,previous=joined
  try{
   await window.aempyMemberReady
   if(at!==generation||controller.signal.aborted)return
   const s=session();if(!s){location.assign('/account?returnTo='+encodeURIComponent(location.pathname+location.search));return}
   timeout=setTimeout(()=>controller.abort(),15000)
   if(!loaded){
    caption.textContent='Loading…';const state=await api('title',s,controller.signal)
    if(!same(at,s))return
    previous=state.joined;loaded=true;allowed=true;privateMembership=state.privateMembership===true;render(previous)
    // If the first read discovered a different membership, do not turn
    // a tap that looked like Join into an unintended Leave.
    if(displayed!==previous)return
   }
   caption.textContent=previous?'Leaving…':'Joining…'
   const result=await api(previous?'leaveTitle':'joinTitle',s,controller.signal)
   if(!same(at,s))return
   if(result.joined===previous)throw Error('Membership was not updated.')
   render(result.joined)
   window.dispatchEvent(new CustomEvent('aempy:membership-changed',{detail:{key,joined:result.joined}}))
   try{localStorage.setItem('aempy-membership-refresh',String(Date.now())+':'+Math.random())}catch{}
  }catch(e){
   if(at===generation){
    if(e.status===401){location.assign('/account?returnTo='+encodeURIComponent(location.pathname+location.search));return}
    if(e.status===403){allowed=false;render(previous);status(e.message,true)}
    else{render(previous);status(previous?'Could not leave community. Try again.':'Could not join community. Try again.',true)}
   }
  }finally{clearTimeout(timeout);if(making===controller){making=null;link.removeAttribute('aria-busy')}}
 }
 link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;event.preventDefault();change()})
 addEventListener('storage',event=>{if(event.key===storageKey||event.key===null){reset();load()}else if(['aempy-membership-refresh','aempy-badge-refresh'].includes(event.key)&&!making){loaded=false;load()}})
 addEventListener('aempy:membership-changed',event=>{
  if(event.detail?.key!==key||typeof event.detail.joined!=='boolean'||making)return
  // Another confirmed action (such as an accepted invitation) may update
  // this same title without a click on the membership control.
  generation++;reading?.abort();reading=null;loaded=true;allowed=true;render(event.detail.joined)
 })
 addEventListener('pagehide',reset)
 addEventListener('pageshow',event=>{if(event.persisted){reset();load()}})
 load()
})()
