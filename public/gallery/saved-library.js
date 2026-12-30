/* One private library; old collection URLs open the same shell. */
;(()=>{
 const root=document.querySelector('.savedLibraryMain'),tabs=[...root.querySelectorAll('[data-library-tab]')]
 const panels={history:document.getElementById('libraryHistoryPanel'),collections:document.getElementById('libraryCollectionsPanel')}
 const fromUrl=()=>location.pathname==='/collections/manage'||new URLSearchParams(location.search).get('tab')==='collections'?'collections':'history'
 let active=fromUrl(),searchPanel
 function show(tab,reference,write=true){
  const prev=active;active=tab
  if(prev!==tab&&tab!=='history')searchPanel?.close(false)
  if(write){
   const q=new URLSearchParams();if(tab==='collections')q.set('tab','collections')
   if(reference?.postId&&reference?.key){q.set('post',reference.postId);q.set('key',reference.key)}
   const dest='/save-history'+(q.size?'?'+q.toString():'')
   if(location.pathname+location.search!==dest)history.pushState(null,'',dest)
  }
  for(const b of tabs){const selected=b.dataset.libraryTab===tab;b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1}
  for(const [name,panel] of Object.entries(panels))panel.hidden=name!==tab
  if(prev!==tab||reference)window.dispatchEvent(new CustomEvent('aempy:librarytab',{detail:{tab,reference}}))
 }
 window.aempySavedHub={active:()=>active,show,reference:()=>{const q=new URLSearchParams(location.search);return {postId:q.get('post'),key:q.get('key')}}}
 for(const b of tabs){b.onclick=()=>{if(active!==b.dataset.libraryTab)show(b.dataset.libraryTab)};b.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?'history':e.key==='End'?'collections':active==='history'?'collections':'history';show(next);tabs.find(t=>t.dataset.libraryTab===next).focus()}}
 addEventListener('popstate',()=>show(fromUrl(),window.aempySavedHub.reference(),false))
 show(active,null,false)
 window.setupPostNavigation?.()
 searchPanel=window.mountBrowseSearch?.(document.getElementById('historySearchPanel'),{label:'Search saved posts',beforeOpen:()=>{if(active!=='history')show('history')}})

 document.querySelector('.postBottomNav a[href="/account"]')?.setAttribute('aria-current','page')
})()
