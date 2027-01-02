/* Dedicated search view, scoped to the current page. It uses the existing
   search controls/results, not a second index or a global search fallback.
   The search route is a distinct history entry (?search=1), including on
   reload; Back restores the original browse screen and scroll position. */
;(()=>{
 const wanted=()=>new URLSearchParams(location.search).get('search')==='1'
 const stateKey='aempyContextSearch'
 const urlWithoutSearch=()=>{const u=new URL(location.href);u.searchParams.delete('search');return u.pathname+u.search+u.hash}
 const arrow='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13 5-7 7 7 7M6 12h14"/></svg>'
 const collect=(list)=>[...new Set((list||[]).flatMap(v=>typeof v==='string'?[...document.querySelectorAll(v)]:v?[v]:[]))]
 function commonParent(nodes){
  let root=nodes[0]?.parentElement||document.body
  while(root&&nodes.some(n=>!root.contains(n)))root=root.parentElement
  return !root||root.closest('header')?document.body:root
 }
 // Match Communities: a plain search field, a short suggestion list, then
 // explicit full results. Keep the existing contextual matching engines.
 window.setupSimpleDirectorySearch=({panel,input,list,count,prompt,showAll})=>{
  panel.classList.add('simpleDirectorySearch');list.classList.add('simpleSearchList')
  const hint=document.createElement('p');hint.className='simpleSearchPrompt';hint.textContent=prompt;list.before(hint)
  const all=document.createElement('button');all.type='button';all.className='simpleSearchSeeAll';all.hidden=true;list.after(all)
  function sync(){const q=input.value.trim(),n=Number((count.textContent.match(/^[\d,]+/)||['0'])[0].replaceAll(',',''));hint.hidden=!!q;all.hidden=!q||list.hidden||n<=6;all.textContent='See all '+n+' results'}
  all.onclick=()=>{showAll();sync()}
  input.addEventListener('input',sync)
  new MutationObserver(sync).observe(list,{attributes:true,attributeFilter:['hidden']})
  new MutationObserver(sync).observe(count,{childList:true,characterData:true,subtree:true})
  new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['hidden']})
  sync()
  return sync
 }
 window.aempyContextSearchRequested=wanted
 window.mountContextSearch=({panel,input,label='Search',results=[],onOpen,onClose,restore,onReturn,extraTrigger,compactField})=>{
  if(!panel||!input)return null
  const trigger=document.querySelector('header .search')
  let screen=null,back=null,moved=[],hrefs=[],hiddenFields=[],backOriginal=null,fieldOriginal=null,returnFocus=null,scroll=0,snapshot=null,pushed=false,closing=false,returning=false
  const nodes=()=>[panel,...collect(results).filter(n=>n!==panel&&!panel.contains(n))]
  function mount(focus=true,source=trigger,makeHistory=true){
   if(screen||closing)return
   returnFocus=source;scroll=scrollY;pushed=false
   snapshot=restore?.capture?.()
   onOpen?.()
   if(makeHistory&&!wanted()){
    const u=new URL(location.href);u.searchParams.set('search','1')
    history.pushState({...history.state,[stateKey]:true},'',u.pathname+u.search+u.hash);pushed=true
   }
   const parts=nodes(),root=commonParent(parts)
   // Never move the header, main, or a parent of an already selected panel.
   const items=parts.filter(n=>!parts.some(p=>p!==n&&p.contains(n)))
   screen=document.createElement('dialog');screen.className='contextSearchPage';screen.id='contextSearchPage';screen.setAttribute('aria-label',label)
   const body=document.createElement('div');body.className='contextSearchBody'
   const nav=document.createElement('div');nav.className='contextSearchNav'
   back=panel.querySelector('#closeDiscoverFilters,#mediaFilterDone,#aiFilterDone')||panel.querySelector('.browseSearchClose,.postSearchClose')||document.createElement('button')
   if(back.parentElement){const marker=document.createComment('search-back-return');back.before(marker);backOriginal={marker,html:back.innerHTML,className:back.className,label:back.getAttribute('aria-label'),onclick:back.onclick}}
   back.type='button';back.className='contextSearchBack';back.setAttribute('aria-label','Back from search');back.innerHTML=arrow
   const heading=document.createElement('div');heading.className='contextSearchTitle';heading.textContent=label
   nav.append(back,heading)
   body.append(nav);screen.append(body);root.append(screen)
   for(const n of items){const marker=document.createComment('search-return');n.before(marker);moved.push({n,marker});if(n!==panel)n.dataset.contextSearchResult='true';body.append(n)}
   panel.hidden=false
   // The three primary search screens use a single sticky row: back and input.
   // Keep the actual input and its handlers; restore it before the panel closes.
   const field=compactField&&panel.querySelector(compactField)
   if(field){const marker=document.createComment('search-field-return');field.before(marker);fieldOriginal={field,marker};nav.append(field);screen.classList.add('contextSearchCompact')}
   // Server-rendered search forms and scoped paging/filter links stay on
   // the dedicated search route after submission or navigation.
   for(const form of panel.querySelectorAll('form[method="get"]')){
    if(form.querySelector('input[name="search"]'))continue
    const field=document.createElement('input');field.type='hidden';field.name='search';field.value='1';form.append(field);hiddenFields.push(field)
   }
   for(const a of [...panel.querySelectorAll('a[href]'),...body.querySelectorAll('.memberPaging a[href]')]){
    try{const u=new URL(a.href,location.origin);if(u.origin!==location.origin||u.pathname!==location.pathname)continue
     hrefs.push({a,href:a.getAttribute('href')});u.searchParams.set('search','1');a.href=u.pathname+u.search+u.hash
    }catch{}
   }
   // Existing panel close controls are redundant with the dedicated back action.
   document.documentElement.classList.add('contextSearchActive')
   trigger?.setAttribute('aria-expanded','true');extraTrigger?.setAttribute('aria-expanded','true')
   back.onclick=()=>close()
   // Escape should first dismiss context-specific suggestions/filters; other
   // Escape presses use the same history-aware Back action.
   screen.addEventListener('cancel',e=>{e.preventDefault();close()})
   screen.showModal();dispatchEvent(new Event('aempy-search-screen'))
   if(focus)input.focus({preventScroll:true})
   else back.focus({preventScroll:true})
  }
  function unmount(focus=true){
   if(!screen)return
   const previous=screen;screen=null
   if(fieldOriginal){fieldOriginal.marker.replaceWith(fieldOriginal.field);fieldOriginal=null}
   for(const {n,marker} of moved){delete n.dataset.contextSearchResult;marker.replaceWith(n)}
   moved=[];if(backOriginal){const o=backOriginal;back.innerHTML=o.html;back.className=o.className;back.onclick=o.onclick;if(o.label===null)back.removeAttribute('aria-label');else back.setAttribute('aria-label',o.label);o.marker.replaceWith(back);backOriginal=null}for(const {a,href} of hrefs)a.setAttribute('href',href);hrefs=[];hiddenFields.forEach(f=>f.remove());hiddenFields=[];previous.close();previous.remove();panel.hidden=true
   document.documentElement.classList.remove('contextSearchActive');dispatchEvent(new Event('aempy-search-screen'))
   trigger?.setAttribute('aria-expanded','false');extraTrigger?.setAttribute('aria-expanded','false')
   onClose?.()
   restore?.apply?.(snapshot)
   window.scrollTo(0,scroll)
   if(focus)returnFocus?.focus({preventScroll:true})
   onReturn?.()
  }
  function close(focus=true,moveHistory=true){
   if(!screen)return
   closing=true
   const goBack=moveHistory&&(pushed||history.state?.[stateKey])&&wanted()
   unmount(focus)
   if(goBack){returning=true;history.back();setTimeout(()=>{if(returning){returning=false;closing=false;if(wanted())history.replaceState(null,'',urlWithoutSearch())}},500)}
   else{if(moveHistory&&wanted())history.replaceState(null,'',urlWithoutSearch());closing=false}
  }
  addEventListener('popstate',()=>{
   if(returning){returning=false;closing=false;return}
   if(wanted()&&!screen){closing=false;mount(false,trigger,false)}
   else if(!wanted()&&screen)close(false,false)
  })
  addEventListener('pageshow',e=>{if(e.persisted){if(wanted()&&!screen)mount(false,trigger,false);else if(!wanted()&&screen)close(false,false)}})
  return {open:mount,close,toggle:source=>screen?close():mount(true,source),isOpen:()=>!!screen,openFromUrl:()=>{if(wanted()&&!screen)mount(false,trigger,false)}}
 }
})()
