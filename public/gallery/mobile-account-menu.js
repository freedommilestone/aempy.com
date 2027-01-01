/* Mobile Account opens a left-side navigation drawer; the link remains a
   usable account-page fallback if modal dialogs are unavailable. */
;(()=>{
 const authKey=window.AEMPY_AUTH_CONFIG?.storageKey||'sb-fyiygeejsylbthfcddgi-auth-token',revisionKey='aempy-profile-revision'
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
  drawer.innerHTML='<div class="mobileAccountPanel"><div class="mobileAccountHead"><div class="drawerIdentity"><span class="drawerAvatarSlot" aria-hidden="true"></span><h2 id="mobileAccountTitle">Account</h2><p class="drawerHandle" hidden></p></div><button type="button" class="mobileAccountClose" aria-label="Close account menu">×</button></div><div class="drawerConnections" hidden><a href="/following" aria-label="View following list"><strong>—</strong> Following</a><a href="/following?view=followers" aria-label="View followers list"><strong>—</strong> Followers</a></div><a class="drawerSignIn" href="/account">Sign in</a><nav aria-label="Account menu">'+[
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
  const drawerTitle=drawer.querySelector('#mobileAccountTitle'),drawerHandle=drawer.querySelector('.drawerHandle'),drawerAvatar=drawer.querySelector('.drawerAvatarSlot'),connections=drawer.querySelector('.drawerConnections'),signIn=drawer.querySelector('.drawerSignIn')
  const countNodes=connections.querySelectorAll('strong')
  let profile=null,countRequest=null
  function clearCounts(){countRequest?.abort();countRequest=null;for(const node of countNodes)node.textContent='—'}
  const validCount=n=>Number.isSafeInteger(n)&&n>=0
  async function refreshCounts(){
   clearCounts()
   const current=session()?.access_token
   if(!current||!drawer.open||!profile)return
   const request=new AbortController();countRequest=request
   const timer=setTimeout(()=>request.abort(),10000)
   const read=async(path,body)=>{
    const headers={Authorization:'Bearer '+current};if(body)headers['Content-Type']='application/json'
    const r=await fetch(path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,cache:'no-store',signal:request.signal})
    if(path==='/profiles/social'&&r.status===403)return {restricted:true}
    if(!r.ok)throw Error('Unavailable');return r.json()
   }
   try{
    const [social,channels,timeline]=await Promise.allSettled([read('/profiles/social'),read('/subscriptions',{action:'read',accountOverview:true}),read('/timeline',{action:'read'})])
    if(countRequest!==request||session()?.access_token!==current||!drawer.open)return
    const data=social.status==='fulfilled'?social.value:null
    if(validCount(data?.followers))countNodes[1].textContent=(data.followersLowerBound?'≥':'')+data.followers.toLocaleString('en-US')
    const list=channels.status==='fulfilled'?channels.value?.channels:null,following=timeline.status==='fulfilled'?timeline.value?.following:null
    if((validCount(data?.following)||data?.restricted)&&Array.isArray(list)&&Array.isArray(following)){
     const keys=new Set((Array.isArray(data.people)?data.people:[]).map(p=>p.channelKey))
     countNodes[0].textContent=(list.filter(c=>c.following&&!keys.has(c.channel)).length+following.length+(data.following||0)).toLocaleString('en-US')
    }
   }catch{}finally{clearTimeout(timer);if(countRequest===request)countRequest=null}
  }
  const refreshProfile=profileIcon(trigger,(value,picture,pending)=>{
   profile=value;clearCounts();drawerAvatar.replaceChildren();drawerTitle.textContent=value?.displayName||'Account';drawerHandle.textContent=value?.username?'@'+value.username:'';drawerHandle.hidden=!value?.username;connections.hidden=!value;signIn.hidden=!!value||!!pending
   if(value&&picture){const copy=picture.cloneNode(true);copy.querySelector('img')?.addEventListener('error',e=>e.currentTarget.remove(),{once:true});drawerAvatar.append(copy)}
   if(drawer.open&&value)refreshCounts()
  })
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
  window.addEventListener('pagehide',()=>{clearCredit();clearCounts()})
  document.addEventListener('visibilitychange',()=>{if(drawer.open&&!document.hidden){refreshCredit();refreshProfile?.(true)}})
  trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls',drawer.id);trigger.setAttribute('aria-expanded','false')
  trigger.addEventListener('click',e=>{
   if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
   e.preventDefault();drawer.showModal();Promise.resolve(window.aempyRestoreMember?.()).then(()=>{refreshCredit();refreshProfile?.(true)});trigger.setAttribute('aria-expanded','true');window.dispatchEvent(new Event('aempy-account-drawer'))
  })
  drawer.querySelector('.mobileAccountClose').onclick=()=>drawer.close()
  drawer.addEventListener('click',e=>{if(e.target===drawer)drawer.close()})
  drawer.addEventListener('close',()=>{clearCredit();clearCounts();trigger.setAttribute('aria-expanded','false');trigger.focus({preventScroll:true});window.dispatchEvent(new Event('aempy-account-drawer'))})
  window.addEventListener('pageshow',()=>{if(drawer.open)drawer.close()})
 }
 // Post detail navigation can mount asynchronously, after DOMContentLoaded.
 window.addEventListener('aempy-mobile-nav',init)
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init()
})()
