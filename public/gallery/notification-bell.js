;(()=>{
 const token=()=>{try{const s=JSON.parse(localStorage.getItem('sb-fyiygeejsylbthfcddgi-auth-token')||'null');if(s?.expires_at&&s.expires_at<=Date.now()/1000)return null;return window.memberToken?.()||s?.access_token||null}catch{return null}}
 const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>'
 function init(){
  const header=document.querySelector('header')
  if(!header||header.querySelector('.noticeBell'))return
  const bell=document.createElement('a');bell.className='noticeBell';bell.href='/notifications';bell.hidden=!token();bell.innerHTML=icon+'<span class="noticeBadge" hidden></span>';bell.setAttribute('aria-label','Notifications')
  if(location.pathname==='/notifications')bell.setAttribute('aria-current','page')
  header.insertBefore(bell,header.querySelector('.menu')||null)
  const badge=bell.querySelector('.noticeBadge')
  let mobileBell,mobileBadge,lastCount=0
  function mobile(){
   const next=document.querySelector('.homeBottomNav a[href="/notifications"],.postBottomNav a[href="/notifications"]')
   if(next===mobileBell)return
   mobileBell=next;mobileBadge=next?.querySelector('.mobileNoticeBadge')||null
   if(next&&!mobileBadge){mobileBadge=document.createElement('span');mobileBadge.className='mobileNoticeBadge';mobileBadge.hidden=true;mobileBadge.setAttribute('aria-hidden','true');next.append(mobileBadge)}
  }
  const update=n=>{
   mobile()
   const t=token();bell.hidden=!t;n=t&&Number.isFinite(n)?Math.max(0,n):0
   lastCount=n
   const label=n>99?'99+':String(n);badge.hidden=!n;badge.textContent=label
   bell.setAttribute('aria-label',n?'Notifications, '+n+' unread':'Notifications')
   if(mobileBell&&mobileBadge){mobileBadge.hidden=!n;mobileBadge.textContent=label;mobileBell.setAttribute('aria-label',n?'Notifications, '+n+' unread':'Notifications')}
  }
  let busy=false,last=0,previousToken=token()
  async function refresh(force=false){
   const t=token()
   if(t!==previousToken){previousToken=t;update(0);last=0}
   if(!t||document.hidden||location.pathname==='/notifications'||busy||(!force&&Date.now()-last<120000))return
   busy=true;last=Date.now()
   try{
    const r=await fetch('/notifications/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify({action:'read',summary:true}),cache:'no-store',signal:AbortSignal.timeout(15000)})
    if(r.ok&&token()===t){const d=await r.json();update(d.unread)}
    else if(r.status===401&&token()===t)update(0)
   }catch{}finally{busy=false}
  }
  window.addEventListener('aempy-mobile-nav',()=>{update(lastCount);refresh(true)})
  update(0)
  window.addEventListener('aempy-notices',e=>update(Number(e.detail?.unread)))
  if(location.pathname==='/notifications'&&Number.isFinite(window.aempyNoticeCount))update(window.aempyNoticeCount)
  window.addEventListener('storage',()=>refresh(true))
  window.addEventListener('pageshow',()=>refresh())
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
  setInterval(refresh,120000)
  Promise.resolve(window.aempyMemberReady).then(()=>refresh(true))
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init()
})()
