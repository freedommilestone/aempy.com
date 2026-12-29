/* Mobile Account opens a right-side navigation drawer; the link remains a
   usable account-page fallback if modal dialogs are unavailable. */
;(()=>{
 function init(){
  const trigger=document.querySelector('.homeBottomNav a[href="/account"],.postBottomNav a[href="/account"]')
  if(!trigger||typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return
  const drawer=document.createElement('dialog')
  drawer.id='mobileAccountDrawer';drawer.className='mobileAccountDrawer';drawer.setAttribute('aria-labelledby','mobileAccountTitle')
  const glyph=d=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'
  drawer.innerHTML='<div class="mobileAccountPanel"><div class="mobileAccountHead"><h2 id="mobileAccountTitle">Account</h2><button type="button" class="mobileAccountClose" aria-label="Close account menu">×</button></div><nav aria-label="Account menu">'+[
   ['/account','My account','M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-2a8 8 0 0 1 8-6 8 8 0 0 1 8 6v2'],
   ['/account?library=saved','Saved posts','M5 3h14v18l-7-5-7 5z'],
   ['/communities','Communities','M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-3a5 5 0 0 1 10 0v3m0 0v-3a5 5 0 0 1 10 0v3'],
   ['/collections','Collections','M3 6h18v15H3zM3 6V3h7l2 3M7 11h10M7 15h7'],
   ['/credits','Aempy Credits','M4 5h15a2 2 0 0 1 2 2v12H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM21 10h-6v5h6'],
   ['/help','Help &amp; safety','M12 22a10 10 0 1 1 10-10 10 10 0 0 1-10 10zM9 9a3 3 0 1 1 4 2.8L12 14m0 3h.01']
  ].map(([href,label,path])=>'<a href="'+href+'"'+(location.pathname===href?' aria-current="page"':'')+'>'+glyph(path)+'<span>'+label+'</span><span class="mobileAccountArrow" aria-hidden="true">›</span></a>').join('')+'</nav></div>'
  document.body.append(drawer)
  trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls',drawer.id);trigger.setAttribute('aria-expanded','false')
  trigger.addEventListener('click',e=>{
   if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
   e.preventDefault();drawer.showModal();trigger.setAttribute('aria-expanded','true');window.dispatchEvent(new Event('aempy-account-drawer'))
  })
  drawer.querySelector('.mobileAccountClose').onclick=()=>drawer.close()
  drawer.addEventListener('click',e=>{if(e.target===drawer)drawer.close()})
  drawer.addEventListener('close',()=>{trigger.setAttribute('aria-expanded','false');trigger.focus({preventScroll:true});window.dispatchEvent(new Event('aempy-account-drawer'))})
  window.addEventListener('pageshow',()=>{if(drawer.open)drawer.close()})
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init()
})()
