/* Mobile Account opens a left-side navigation drawer; the link remains a
   usable account-page fallback if modal dialogs are unavailable. */
;(()=>{
 const authKey=window.AEMPY_AUTH_CONFIG?.storageKey||'sb-fyiygeejsylbthfcddgi-auth-token',revisionKey='aempy-profile-revision',connectionRevision='aempy-connections-revision',cacheKey='aempy-drawer-counts-v1'
 window.aempyConnectionsChanged=()=>{try{localStorage.setItem(connectionRevision,String(Date.now())+':'+Math.random())}catch{}window.dispatchEvent(new Event('aempy-connections-changed'))}
 function storedSession(){
  try{return JSON.parse(localStorage.getItem(authKey)||'null')}catch{return null}
 }
 function session(){
  const s=storedSession()
  return typeof s?.access_token==='string'&&s.user?.id&&Number.isFinite(s.expires_at)&&s.expires_at>Date.now()/1000?s:null
 }
 function sessionHint(){const s=storedSession();return !!(s?.user?.id&&(session()||typeof s.refresh_token==='string'&&s.refresh_token))}
 // Only the verified private profiles response supplies identity. No account
 // identity or photo URL is cached in browser storage.
 function profileIcon(trigger,onProfile=()=>{}){
  const icon=trigger.querySelector('svg')
  if(!icon)return
  const picture=document.createElement('span');picture.className='mobileAccountAvatar';picture.setAttribute('aria-hidden','true');picture.hidden=true
  trigger.insertBefore(picture,icon)
  let token=null,userId=null,last=0,request=null,expiry,restoring=false
  function reset(pending=false){
   picture.hidden=true;picture.replaceChildren();icon.removeAttribute('hidden');trigger.dataset.avatarState=pending?'pending':'guest';onProfile(null,null,pending)
  }
  reset(sessionHint())
  function loadPhoto(src,signal){
   return new Promise(resolve=>{
    const img=new Image();img.alt='';img.decoding='async'
    let timer
    const finish=ok=>{clearTimeout(timer);signal.removeEventListener('abort',abort);img.onload=null;img.onerror=null;resolve(ok?img:null)}
    const abort=()=>finish(false)
    img.onload=()=>finish(img.naturalWidth>0);img.onerror=abort
    signal.addEventListener('abort',abort,{once:true})
    timer=setTimeout(abort,6500);img.src=src
    if(signal.aborted)abort()
    else if(img.complete)finish(img.naturalWidth>0)
   })
  }
  async function show(profile,controller,current,id){
   if(typeof profile?.displayName!=='string'||!profile.displayName.trim()){reset(true);return}
   onProfile(profile,null,false)
   const initial=document.createElement('span');initial.className='mobileAccountInitial';initial.textContent=Array.from(profile.displayName.trim())[0].toUpperCase()
   const match=typeof profile.avatarUrl==='string'?profile.avatarUrl.match(/^\/profile-avatar\/([a-f0-9]{64})\?v=\d{1,8}$/):null
   let img=null
   if(match&&match[1]===profile.publicId){
    const existing=picture.querySelector('img')
    img=existing?.getAttribute('src')===profile.avatarUrl&&existing.complete&&existing.naturalWidth>0?existing:await loadPhoto(profile.avatarUrl,controller.signal)
   }
   const active=session()
   if(request!==controller||controller.signal.aborted||active?.access_token!==current||active?.user?.id!==id)return
   // Commit the decoded photo and remove the placeholder in the same frame.
   picture.replaceChildren(initial)
   if(img){img.addEventListener('error',()=>img.remove(),{once:true});picture.append(img)}
   picture.hidden=false;icon.setAttribute('hidden','');trigger.dataset.avatarState='member'
   onProfile(profile,picture)
  }
  async function refresh(force=false){
   let s=session()
   if(!s&&sessionHint()&&!restoring){
    restoring=true;reset(true)
    try{await window.aempyRestoreMember?.()}catch{}finally{restoring=false}
    s=session()
   }
   const next=s?.access_token||null,id=s?.user?.id||null
   if(next!==token||id!==userId){
    request?.abort();request=null;last=0
    // Routine token renewal for the same account must not flash the guest
    // icon or clear an already verified photo. A different ID clears it now.
    if(id!==userId||!next)reset(!!s||sessionHint())
    token=next;userId=id
   }
   clearTimeout(expiry)
   if(!s){reset(sessionHint());return}
   expiry=setTimeout(()=>refresh(true),Math.min(2147483647,Math.max(0,s.expires_at*1000-Date.now()+50)))
   if(document.hidden||getComputedStyle(trigger).display==='none'||request||!force&&Date.now()-last<120000)return
   const controller=new AbortController();request=controller;last=Date.now()
   const timeout=setTimeout(()=>controller.abort(),15000)
   try{
    const r=await fetch('/profiles',{headers:{Authorization:'Bearer '+next},cache:'no-store',signal:controller.signal})
    if(request!==controller||session()?.access_token!==next||session()?.user?.id!==id)return
    if(!r.ok){if(r.status===401||r.status===403)reset();return}
    const data=await r.json()
    if(request===controller&&session()?.access_token===next&&session()?.user?.id===id)await show(data.profile,controller,next,id)
   }catch{/* A temporary outage must not replace a verified photo with a guest glyph. */}
   finally{clearTimeout(timeout);if(request===controller)request=null}
  }
  window.addEventListener('storage',e=>{if(e.key===revisionKey){request?.abort();request=null;last=0;refresh(true)}else if(e.key===authKey||e.key===null)refresh(true)})
  window.addEventListener('pagehide',e=>{if(e.persisted){request?.abort();request=null;last=0;reset(sessionHint())}})
  window.addEventListener('pageshow',e=>refresh(e.persisted===true))
  window.addEventListener('resize',()=>refresh())
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
  Promise.resolve(window.aempyMemberReady).then(()=>refresh(true))
  return refresh
 }
 function init(){
  const bottom=document.querySelector('.homeBottomNav,.postBottomNav'),header=document.querySelector('header')
  if(!bottom||!header||header.querySelector('.mobileProfileTrigger[data-mounted]'))return
  const existing=header.querySelector('.mobileProfileTrigger')
  const trigger=existing||document.createElement('a');trigger.className='mobileProfileTrigger';trigger.href='/account';trigger.setAttribute('aria-label','Open account menu');trigger.dataset.mounted='true'
  if(!existing)trigger.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-2a8 8 0 0 1 8-6 8 8 0 0 1 8 6v2"/></svg>'
  if(!existing)header.prepend(trigger);bottom.querySelector('a[href="/account"]')?.remove()
  if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function'){profileIcon(trigger);return}
  const drawer=document.createElement('dialog')
  drawer.id='mobileAccountDrawer';drawer.className='mobileAccountDrawer';drawer.setAttribute('aria-labelledby','mobileAccountTitle')
  const glyph=d=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'
  drawer.innerHTML='<div class="mobileAccountPanel"><div class="mobileAccountHead"><a class="drawerIdentity"><span class="drawerAvatarSlot" aria-hidden="true"></span><h2 id="mobileAccountTitle">Account</h2><p class="drawerHandle" hidden></p></a><button type="button" class="mobileAccountClose" aria-label="Close account menu" autofocus>×</button></div><div class="drawerConnections" hidden><a href="/following" aria-label="View following list"><strong>—</strong> Following</a><a href="/following?view=followers" aria-label="View followers list"><strong>—</strong> Followers</a></div><a class="drawerSignIn" href="/account">Sign in</a><nav aria-label="Account menu">'+[
   ['/account','Earnings dashboard','M4 20h16M6 16v-4m6 4V5m6 11V9'],
   ['/account?view=profile','My Profile','M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-2a8 8 0 0 1 16 0v2'],
   ['/account?settings=1','Account settings','M12 3v3m0 12v3M3 12h3m12 0h3M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0'],
   ['/save-history','Saved &amp; Collections','M5 3h14v18l-7-5-7 5z'],
   ['/communities','Communities','M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-3a5 5 0 0 1 10 0v3m0 0v-3a5 5 0 0 1 10 0v3'],
   ['/ads','Ads dashboard','M4 5h16v12H4zM8 21h8m-4-4v4M8 14v-3m4 3V8m4 6v-4'],
   ['/credits','Aempy Credits','M4 5h15a2 2 0 0 1 2 2v12H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM21 10h-6v5h6'],
   ['/help','Help &amp; safety','M12 22a10 10 0 1 1 10-10 10 10 0 0 1-10 10zM9 9a3 3 0 1 1 4 2.8L12 14m0 3h.01']
  ].map(([href,label,path])=>'<a href="'+href+'"'+((location.pathname===href||href==='/save-history'&&location.pathname==='/collections/manage')?' aria-current="page"':'')+'>'+glyph(path)+'<span>'+label+'</span><span class="mobileAccountArrow" aria-hidden="true">›</span></a>').join('')+'</nav></div>'
  document.body.append(drawer)
  const drawerIdentity=drawer.querySelector('.drawerIdentity'),drawerTitle=drawer.querySelector('#mobileAccountTitle'),drawerHandle=drawer.querySelector('.drawerHandle'),drawerAvatar=drawer.querySelector('.drawerAvatarSlot'),connections=drawer.querySelector('.drawerConnections'),signIn=drawer.querySelector('.drawerSignIn')
  const countNodes=connections.querySelectorAll('strong')
  let profile=null,profileUser=null,countOwner=null,countRequest=null,snapshot=null,lastAttempt=0
  const validCount=n=>Number.isSafeInteger(n)&&n>=0
  const validCounts=d=>validCount(d?.following)&&(validCount(d.followers)||d.followers===null)&&typeof d.followersLowerBound==='boolean'
  const fmt=n=>n.toLocaleString('en-US')
  function forgetCache(){try{sessionStorage.removeItem(cacheKey)}catch{}}
  function renderCounts(){
   const usable=profile&&profileUser===countOwner&&session()?.user?.id===countOwner&&snapshot?.owner===countOwner
   countNodes[0].textContent=usable?fmt(snapshot.following):'—'
   countNodes[1].textContent=usable&&window.AEMPY_AUDIENCE!=='teen'&&snapshot.followers!==null?(snapshot.followersLowerBound?'≥':'')+fmt(snapshot.followers):'—'
  }
  function syncCountOwner(){
   const owner=sessionHint()?storedSession()?.user?.id||null:null
   if(owner===countOwner)return
   countRequest?.abort();countRequest=null;snapshot=null;lastAttempt=0
   if(countOwner||!owner)forgetCache()
   countOwner=owner
   if(owner)try{
    const cached=JSON.parse(sessionStorage.getItem(cacheKey)||'null')
    if(cached?.owner===owner&&validCounts(cached)&&Number.isFinite(cached.at)&&cached.at<=Date.now()&&Date.now()-cached.at<=120000&&cached.revision===(localStorage.getItem(connectionRevision)||''))snapshot=cached
    else forgetCache()
   }catch{}
   renderCounts()
  }
  async function refreshCounts(force=false){
   syncCountOwner()
   const active=session(),owner=active?.user?.id
   if(!owner||owner!==countOwner||document.hidden||getComputedStyle(trigger).display==='none')return
   if(countRequest&&!force)return
   if(!force&&(snapshot&&Date.now()-snapshot.at<30000||Date.now()-lastAttempt<8000))return
   countRequest?.abort()
   const request=new AbortController();countRequest=request;lastAttempt=Date.now()
   const timer=setTimeout(()=>request.abort(),10000)
   let revision='';try{revision=localStorage.getItem(connectionRevision)||''}catch{}
   try{
    const r=await fetch('/profiles/connection-counts',{headers:{Authorization:'Bearer '+active.access_token},cache:'no-store',signal:request.signal})
    if(countRequest!==request||session()?.user?.id!==owner||countOwner!==owner)return
    if(!r.ok){if(r.status===401||r.status===403){if(session()?.access_token!==active.access_token){lastAttempt=0;setTimeout(()=>refreshCounts(),0)}else{snapshot=null;forgetCache();renderCounts()}}return}
    const data=await r.json()
    if(countRequest!==request||session()?.user?.id!==owner||countOwner!==owner||!validCounts(data))return
    snapshot={owner,following:data.following,followers:data.followers,followersLowerBound:data.followersLowerBound,at:Date.now(),revision}
    try{sessionStorage.setItem(cacheKey,JSON.stringify(snapshot))}catch{}
    renderCounts()
   }catch{/* Keep verified counts during a transient failure, never invent zero. */}
   finally{clearTimeout(timer);if(countRequest===request)countRequest=null}
  }
  const refreshProfile=profileIcon(trigger,(value,picture,pending)=>{
   const nextUser=value?session()?.user?.id||null:null,same=nextUser&&nextUser===profileUser
   profile=value;profileUser=nextUser;syncCountOwner()
   if(!same||picture)drawerAvatar.replaceChildren()
   drawerTitle.textContent=value?.displayName||'Account';drawerHandle.textContent=value?.username?'@'+value.username:'';drawerHandle.hidden=!value?.username;connections.hidden=!value;signIn.hidden=!!value||!!pending
   // Identity comes only from the verified profile response, never a handle
   // or a cached user ID. Remove the link whenever the identity resets.
   if(nextUser&&typeof value?.publicId==='string'&&/^[a-f0-9]{64}$/.test(value.publicId)){
    drawerIdentity.href='/profile/'+value.publicId
    drawerIdentity.setAttribute('aria-label','View your public profile')
   }else{
    drawerIdentity.removeAttribute('href')
    drawerIdentity.removeAttribute('aria-label')
   }

   if(value&&picture){const copy=picture.cloneNode(true);copy.querySelector('img')?.addEventListener('error',e=>e.currentTarget.remove(),{once:true});drawerAvatar.append(copy)}
   if(!value&&!pending){snapshot=null;forgetCache();countRequest?.abort();countRequest=null;lastAttempt=0}
   renderCounts();if(value)refreshCounts()
  })
  drawerIdentity.addEventListener('click',e=>{
   if(!drawerIdentity.hasAttribute('href')||!profile||profileUser!==session()?.user?.id){
    e.preventDefault();drawerIdentity.removeAttribute('href');drawerIdentity.removeAttribute('aria-label');refreshProfile?.(true);return
   }
   if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey)drawer.close()
  })
  function invalidateCounts(){forgetCache();if(snapshot)snapshot.at=0;refreshCounts(true)}
  window.addEventListener('aempy-connections-changed',invalidateCounts)
  window.addEventListener('storage',e=>{
   if(e.key===authKey||e.key===null){syncCountOwner();refreshCounts()}
   if(e.key===connectionRevision)invalidateCounts()
  })
  // Begin the lightweight read as soon as a usable session is restored,
  // independently of menu interaction and the profile-picture download.
  Promise.resolve(window.aempyMemberReady).then(()=>refreshCounts())
  window.addEventListener('resize',()=>refreshCounts())
  window.addEventListener('pageshow',()=>refreshCounts())
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshCounts()})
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
  window.addEventListener('pagehide',()=>{clearCredit();countRequest?.abort();countRequest=null;lastAttempt=0})
  document.addEventListener('visibilitychange',()=>{if(drawer.open&&!document.hidden){refreshCredit();refreshProfile?.(true)}})
  trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls',drawer.id);trigger.setAttribute('aria-expanded','false')
  trigger.addEventListener('click',e=>{
   if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
   e.preventDefault();syncCountOwner();renderCounts();drawer.showModal();drawer.querySelector('.mobileAccountClose').focus({preventScroll:true});refreshCounts();Promise.resolve(window.aempyRestoreMember?.()).then(()=>{refreshCredit();refreshProfile?.();refreshCounts()});trigger.setAttribute('aria-expanded','true');window.dispatchEvent(new Event('aempy-account-drawer'))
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
