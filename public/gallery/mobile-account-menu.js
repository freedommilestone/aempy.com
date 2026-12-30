/* Mobile Account opens a right-side navigation drawer; the link remains a
   usable account-page fallback if modal dialogs are unavailable. */
;(()=>{
 const authKey='sb-fyiygeejsylbthfcddgi-auth-token',revisionKey='aempy-profile-revision'
 function session(){
  try{
   const s=JSON.parse(localStorage.getItem(authKey)||'null')
   if(typeof s?.access_token==='string'&&s.user?.id&&Number.isFinite(s.expires_at)&&s.expires_at>Date.now()/1000)return s
  }catch{}
  return null
 }
 // Resolve only the current account using the existing private profiles API.
 // Keep no account identity or photo URL in browser storage.
 function profileIcon(trigger){
  const icon=trigger.querySelector('svg')
  if(!icon)return
  const picture=document.createElement('span');picture.className='mobileAccountAvatar';picture.setAttribute('aria-hidden','true');picture.hidden=true
  trigger.insertBefore(picture,icon)
  let token=null,last=0,request=null,expiry
  function reset(){
   picture.hidden=true;picture.replaceChildren();icon.removeAttribute('hidden')
  }
  function show(profile){
   if(typeof profile?.displayName!=='string'||!profile.displayName.trim()){reset();return}
   const initial=document.createElement('span');initial.className='mobileAccountInitial';initial.textContent=Array.from(profile.displayName.trim())[0].toUpperCase()
   picture.replaceChildren(initial);picture.hidden=false;icon.setAttribute('hidden','')
   // Only allow Aempy's own public avatar route for the verified profile.
   const match=typeof profile.avatarUrl==='string'?profile.avatarUrl.match(/^\/profile-avatar\/([a-f0-9]{64})\?v=\d{1,8}$/):null
   if(match&&match[1]===profile.publicId){
    const img=document.createElement('img');img.alt='';img.decoding='async';img.addEventListener('error',()=>img.remove(),{once:true});img.src=profile.avatarUrl;picture.append(img)
   }
  }
  async function refresh(force=false){
   const s=session(),next=s?.access_token||null
   if(next!==token){request?.abort();request=null;token=next;last=0;reset()}
   clearTimeout(expiry)
   if(!s){reset();return}
   expiry=setTimeout(()=>refresh(true),Math.min(2147483647,Math.max(0,s.expires_at*1000-Date.now()+50)))
   if(document.hidden||getComputedStyle(trigger.closest('nav')).display==='none'||request||!force&&Date.now()-last<120000)return
   const controller=new AbortController();request=controller;last=Date.now()
   const timeout=setTimeout(()=>controller.abort(),10000)
   try{
    const r=await fetch('/profiles',{headers:{Authorization:'Bearer '+next},cache:'no-store',signal:controller.signal})
    if(request!==controller||session()?.access_token!==next)return
    if(!r.ok){reset();return}
    const data=await r.json()
    if(request===controller&&session()?.access_token===next)show(data.profile)
   }catch{if(request===controller&&session()?.access_token===next)reset()}
   finally{clearTimeout(timeout);if(request===controller)request=null}
  }
  window.addEventListener('storage',e=>{if(e.key===revisionKey){request?.abort();request=null;last=0;refresh(true)}else if(e.key===authKey||e.key===null)refresh(true)})
  window.addEventListener('pagehide',e=>{if(e.persisted){request?.abort();request=null;last=0;reset()}})
  window.addEventListener('pageshow',e=>refresh(e.persisted===true))
  window.addEventListener('resize',()=>refresh())
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
  Promise.resolve(window.aempyMemberReady).then(()=>refresh(true))
 }
 function init(){
  const trigger=document.querySelector('.homeBottomNav a[href="/account"],.postBottomNav a[href="/account"]')
  if(!trigger||trigger.dataset.accountMenuReady)return
  trigger.dataset.accountMenuReady='true'
  profileIcon(trigger)
  if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return
  const drawer=document.createElement('dialog')
  drawer.id='mobileAccountDrawer';drawer.className='mobileAccountDrawer';drawer.setAttribute('aria-labelledby','mobileAccountTitle')
  const glyph=d=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'
  drawer.innerHTML='<div class="mobileAccountPanel"><div class="mobileAccountHead"><h2 id="mobileAccountTitle">Account</h2><button type="button" class="mobileAccountClose" aria-label="Close account menu">×</button></div><nav aria-label="Account menu">'+[
   ['/account','Earnings dashboard','M4 20h16M6 16v-4m6 4V5m6 11V9'],
   ['/account?view=posts','My posts','M4 5h16v14H4zM8 10h8M8 14h6'],
   ['/account?view=library','My library','M4 5h16v14H4zM4 9h16M8 5v4M16 5v4'],
   ['/account?library=following','Following','M14 21v-2a6 6 0 0 0-12 0v2M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M15 11l2 2 5-5'],
   ['/account?settings=1','Account settings','M12 3v3m0 12v3M3 12h3m12 0h3M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0'],
   ['/interests','My interests','M3 6h18v15H3zM3 6V3h7l2 3M7 11h10M7 15h7'],
   ['/save-history','Save history','M5 3h14v18l-7-5-7 5z'],
   ['/communities','Communities','M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-3a5 5 0 0 1 10 0v3m0 0v-3a5 5 0 0 1 10 0v3'],
   ['/collections/manage','My collections','M3 6h18v15H3zM3 6V3h7l2 3M7 11h10M7 15h7'],
   ['/credits','Aempy Credits','M4 5h15a2 2 0 0 1 2 2v12H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM21 10h-6v5h6'],
   ['/help','Help &amp; safety','M12 22a10 10 0 1 1 10-10 10 10 0 0 1-10 10zM9 9a3 3 0 1 1 4 2.8L12 14m0 3h.01']
  ].map(([href,label,path])=>'<a href="'+href+'"'+(location.pathname===href?' aria-current="page"':'')+'>'+glyph(path)+'<span>'+label+'</span><span class="mobileAccountArrow" aria-hidden="true">›</span></a>').join('')+'</nav></div>'
  document.body.append(drawer)
  const creditLink=drawer.querySelector('a[href="/credits"]')
  const creditBadge=document.createElement('span');creditBadge.className='accountCreditBadge';creditBadge.hidden=true;creditBadge.setAttribute('aria-live','polite')
  creditLink.insertBefore(creditBadge,creditLink.querySelector('.mobileAccountArrow'))
  let creditRequest=null,creditExpiry=null
  function clearCredit(){creditRequest?.abort();creditRequest=null;clearTimeout(creditExpiry);creditBadge.hidden=true;creditBadge.replaceChildren()}
  async function refreshCredit(){
   clearCredit()
   const currentSession=session(),current=currentSession?.access_token;if(!current||!drawer.open)return
   creditExpiry=setTimeout(refreshCredit,Math.min(2147483647,Math.max(0,currentSession.expires_at*1000-Date.now()+50)))
   const request=new AbortController();creditRequest=request
   const timer=setTimeout(()=>request.abort(),10000)
   try{
    const response=await fetch('/credits/balance',{headers:{Authorization:'Bearer '+current},cache:'no-store',signal:request.signal})
    if(!response.ok)return
    const data=await response.json()
    if(creditRequest!==request||session()?.access_token!==current||!drawer.open||data.mode!=='demo_only'||data.checkoutAvailable!==false||data.availableCredits!==0)return
    const value=document.createElement('strong');value.textContent=data.availableCredits.toLocaleString('en-US')+' credits'
    const mode=document.createElement('small');mode.textContent='Demo only'
    creditBadge.replaceChildren(value,mode);creditBadge.hidden=false
   }catch{}finally{clearTimeout(timer);if(creditRequest===request)creditRequest=null}
  }
  window.addEventListener('storage',e=>{if(e.key===authKey||e.key===null)refreshCredit()})
  window.addEventListener('pagehide',clearCredit)
  document.addEventListener('visibilitychange',()=>{if(drawer.open&&!document.hidden)refreshCredit()})
  trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls',drawer.id);trigger.setAttribute('aria-expanded','false')
  trigger.addEventListener('click',e=>{
   if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
   e.preventDefault();drawer.showModal();Promise.resolve(window.aempyRestoreMember?.()).then(refreshCredit);trigger.setAttribute('aria-expanded','true');window.dispatchEvent(new Event('aempy-account-drawer'))
  })
  drawer.querySelector('.mobileAccountClose').onclick=()=>drawer.close()
  drawer.addEventListener('click',e=>{if(e.target===drawer)drawer.close()})
  drawer.addEventListener('close',()=>{clearCredit();trigger.setAttribute('aria-expanded','false');trigger.focus({preventScroll:true});window.dispatchEvent(new Event('aempy-account-drawer'))})
  window.addEventListener('pageshow',()=>{if(drawer.open)drawer.close()})
 }
 // Post detail navigation can mount asynchronously, after DOMContentLoaded.
 window.addEventListener('aempy-mobile-nav',init)
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init()
})()
