/* One contextual back affordance for Aempy's mobile detail pages. The
   previous same-site history entry wins; a direct/external link uses its
   known parent instead. No tracking of URLs or scroll positions in storage. */
;(()=>{
 if(typeof window==='undefined'||window.aempyContextNavigation)return
 const mobile=()=>matchMedia('(max-width:760px)').matches
 const arrow='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>'
 function parentFor(path){
  const badge=path.match(/^\/profile\/([a-f0-9]{64})\/badge\//)
  if(badge)return '/profile/'+badge[1]
  if(/^\/(?:watch|articles|channel|series|profile)\//.test(path))return '/'
  if(/^\/game\//.test(path))return '/discover'
  if(/^\/entertainment\/title\//.test(path))return '/discover/watch'
  if(/^\/communities\//.test(path))return '/communities'
  if(/^\/games\/(?:mobile|console|crypto|gameboy|tcg|board-games|submit)(?:\/)?$/.test(path))return '/discover'
  if(/^\/collections\/(?:saved|player|profile|channel)\//.test(path))return '/collections'
  if(path==='/ads/auctions')return '/ads'
  if(path==='/agent-access')return '/account?settings=1'
  if(path==='/agents')return '/developers'
  if(path==='/create'||['/about','/why-aempy','/how-it-works','/advertise','/help','/privacy','/terms','/developers','/community-guidelines','/creator-spotlight','/newsletter'].includes(path))return '/'
  return null
 }
 // Only navigate to a previous entry from this origin. Authentication,
 // payment callbacks, API and staff-only URLs are not navigation parents.
 function safePrevious(value){
  if(!value)return false
  try{
   const url=new URL(value,location.origin)
   if(url.origin!==location.origin||(url.pathname===location.pathname&&url.search===location.search)||url.username||url.password)return false
   if(/^\/(?:api|admin|studio|login|dashboard|member-session|game-ads)(?:\/|$)/.test(url.pathname))return false
   if(['code','access_token','refresh_token','error','reset','checkout_session_id'].some(k=>url.searchParams.has(k)))return false
   return true
  }catch{return false}
 }
 function internalPrevious(){
  if(history.length<=1)return false
  // The Navigation API can inspect the actual previous entry when available.
  // Entries outside the same-origin segment cannot be safely traversed.
  try{
   const nav=window.navigation
   if(nav?.currentEntry&&typeof nav.entries==='function'){
    const previous=nav.entries().find(e=>e.index===nav.currentEntry.index-1)
    return safePrevious(previous?.url)
   }
  }catch{}
  // Safari/older browsers: same-document account navigation marks its entry;
  // an ordinary same-origin link has a matching document referrer. New tabs
  // and direct/external landings deliberately fall back to the known parent.
  if(history.state?.aempyInternalBack===true)return true
  return safePrevious(document.referrer)
 }
 function goBack(event){
  if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return
  if(!internalPrevious())return // native anchor fallback, including no JS
  event.preventDefault();history.back()
 }
 function mountScroll(header){
  if(!header)return()=>{}
  const mq=matchMedia('(max-width:760px)')
  let last=Math.max(0,scrollY),travel=0,dir=0,frame=0,collapsed=false
  const root=document.documentElement
  function setHidden(value){
   if(collapsed===value)return
   collapsed=value;header.classList.toggle('aempyHeaderHidden',value);root.classList.toggle('aempyHeaderCollapsed',value)
  }
  function show(){setHidden(false);last=Math.max(0,scrollY);travel=0;dir=0}
  function engaged(){
   return header.querySelector('[aria-expanded="true"],nav.open,:focus-visible')||document.querySelector('dialog[open]')||
    document.activeElement?.matches('input,textarea,select,[contenteditable=true]')||document.fullscreenElement
  }
  function update(){
   frame=0
   const y=Math.max(0,scrollY),delta=y-last;last=y
   if(!mq.matches||y<Math.max(80,header.offsetHeight+12)||engaged()){show();return}
   if(Math.abs(delta)<1)return
   const next=delta>0?1:-1
   if(next!==dir){dir=next;travel=0}
   travel+=Math.abs(delta)
   if(next>0&&travel>=16)setHidden(true)
   else if(next<0&&travel>=10)setHidden(false)
  }
  function scroll(){if(!frame)frame=requestAnimationFrame(update)}
  // Focus always reveals a header before a keyboard user interacts with it.
  // A menu, local search or modal never slides off screen while open.
  header.dataset.scrollHeader='true'
  window.addEventListener('scroll',scroll,{passive:true})
  window.addEventListener('resize',show,{passive:true})
  window.addEventListener('pageshow',show)
  window.addEventListener('popstate',show)
  window.addEventListener('aempy-account-drawer',show)
  header.addEventListener('focusin',show)
  document.addEventListener('fullscreenchange',show)
  mq.addEventListener?.('change',show)
  const observer=new MutationObserver(()=>{if(engaged())show()})
  observer.observe(header,{subtree:true,attributes:true,attributeFilter:['aria-expanded']})
  show()
  return ()=>{
   if(frame)cancelAnimationFrame(frame)
   window.removeEventListener('scroll',scroll);window.removeEventListener('resize',show)
   window.removeEventListener('pageshow',show);window.removeEventListener('popstate',show)
   window.removeEventListener('aempy-account-drawer',show);header.removeEventListener('focusin',show)
   document.removeEventListener('fullscreenchange',show);mq.removeEventListener?.('change',show);observer.disconnect()
   show();delete header.dataset.scrollHeader
  }
 }
 window.aempyContextNavigation={goBack,mountScroll,parentFor,internalPrevious}
 function initGallery(){
  // React's account shell owns its own contextual controls.
  const header=document.querySelector('body.cleanPost header'),bottom=document.querySelector('.postBottomNav')
  const parent=parentFor(location.pathname)
  if(!header||!bottom||!parent||header.querySelector('.mobileContextBack'))return
  const crumb=document.querySelector('main .backHome, main .directoryBack, .communityMain > a.communityBack:first-child, .auctionMain .adsBack')
  const link=document.createElement('a')
  // Preserve semantically correct deep-link fallback from the existing
  // breadcrumb where there is one, without allowing an external redirect.
  let fallback=parent
  if(crumb?.href){try{const u=new URL(crumb.href);if(u.origin===location.origin)fallback=u.pathname+u.search+u.hash}catch{}}
  link.className='mobileContextBack'
  link.href=fallback;link.setAttribute('aria-label','Go back');link.title='Back to previous page';link.innerHTML=arrow
  link.addEventListener('click',event=>goBack(event))
  header.prepend(link);header.dataset.contextNavigation='true';document.body.classList.add('aempyContextPage')
  if(crumb){crumb.dataset.contextBreadcrumb='true';crumb.addEventListener('click',event=>goBack(event))}
  mountScroll(header)
 }
 window.addEventListener('aempy-mobile-nav',initGallery)
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initGallery,{once:true});else initGallery()
})()
