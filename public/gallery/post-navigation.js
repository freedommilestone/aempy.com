/* Shared navigation for individual video, short, and article pages. */
window.setupPostNavigation=(searchPosts)=>{
 const header=document.querySelector('header'),nav=header.querySelector('nav')
 document.body.classList.add('cleanPost')
 const glyph=(d)=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'
 const home=glyph('M3 10 12 3l9 7v11h-6v-7H9v7H3z')
 const discover=glyph('M3 9l2-3h14l2 3 1 9-3 2-4-4H9l-4 4-3-2 1-9zM7 10v4M5 12h4m5 0h1m2 0h1')
 const create=glyph('M12 5v14M5 12h14')
 nav.innerHTML='<a href="/">Home</a><a href="/discover">Discover</a><a href="/communities">Communities</a><a href="/creator-spotlight" class="secondaryNav">Creator Spotlight</a><a href="/newsletter" class="secondaryNav">Newsletter</a>'
 const createLink=document.createElement('a')
 createLink.className='postCreate';createLink.href='/create'
 createLink.innerHTML=create+'<span>Post</span>'
 header.insertBefore(createLink,header.querySelector('.memberLink'))
 const search=header.querySelector('.search')
 search.removeAttribute('onclick')
 search.onclick=searchPosts||(()=>location.assign('/?search=1'))
 const menu=header.querySelector('.menu')
 menu.setAttribute('aria-expanded','false')
 menu.onclick=()=>menu.setAttribute('aria-expanded',String(nav.classList.toggle('open')))
 document.addEventListener('click',e=>{if(!header.contains(e.target)){nav.classList.remove('open');menu.setAttribute('aria-expanded','false')}})
 const mobile=document.createElement('nav')
 mobile.className='postBottomNav';mobile.setAttribute('aria-label','Main navigation')
 mobile.innerHTML='<a href="/">'+home+'<span>Home</span></a><a href="/discover">'+discover+'<span>Discover</span></a><a class="postMobileCreate" href="/create">'+create+'<span>Post</span></a><a href="/communities"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-3a5 5 0 0 1 10 0v3m0 0v-3a5 5 0 0 1 10 0v3"/></svg><span>Communities</span></a><a href="/notifications"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span>Notifications</span></a>'
 const active=location.pathname==='/notifications'?'/notifications':location.pathname==='/communities'||location.pathname.startsWith('/communities/')?'/communities':null
 if(active)mobile.querySelector('a[href="'+active+'"]')?.setAttribute('aria-current','page')
 document.body.append(mobile)
 window.dispatchEvent(new Event('aempy-mobile-nav'))
}

/* Search lives directly under the sticky header, not in the content/related feed.
   Existing page-specific filtering still works; quick links let people navigate
   without scrolling past a video or losing their place. */
window.mountPostSearch=(lookup,{label,emptyHint,resultPath})=>{
 const header=document.querySelector('header'),search=header.querySelector('.search'),menu=header.querySelector('.menu')
 const input=lookup.querySelector('input')
 lookup.className='postSearchPanel'
 lookup.id='postSearchPanel'
 lookup.hidden=true
 lookup.setAttribute('role','search')
 lookup.setAttribute('aria-label',label)
 const heading=document.createElement('div')
 heading.className='postSearchHead'
 const title=document.createElement('label')
 title.htmlFor=input.id;title.textContent=label
 const close=document.createElement('button')
 close.type='button';close.className='postSearchClose';close.setAttribute('aria-label','Close search');close.textContent='×'
 heading.append(title,close)
 const results=document.createElement('div')
 results.className='postSearchResults'
 const notice=document.createElement('p')
 notice.className='postSearchHint';notice.setAttribute('role','status')
 const list=document.createElement('div')
 list.className='postSearchLinks'
 const more=document.createElement('button')
 more.type='button';more.className='postSearchMore';more.textContent='Show more matches';more.hidden=true
 results.append(notice,list,more)
 lookup.prepend(heading);lookup.append(results)
 header.append(lookup)
 search.setAttribute('aria-controls',lookup.id)
 search.setAttribute('aria-expanded','false')
 input.placeholder=label
 input.setAttribute('aria-label',label)
 input.setAttribute('autocomplete','off')
 let matches=[],limit=20,lastQuery=''
 function update(items=matches){
  matches=items
  if(lookup.hidden)return
  const q=input.value.trim()
  if(q!==lastQuery){limit=20;lastQuery=q}
  list.replaceChildren();more.hidden=true
  if(!q){notice.textContent=emptyHint;return}
  notice.textContent=matches.length?matches.length+' matching '+(matches.length===1?'post':'posts')+(matches.length>limit?' · '+limit+' shown':''):'No matching posts.'
  more.hidden=matches.length<=limit
  for(const item of matches.slice(0,limit)){
   const link=document.createElement('a');link.href=resultPath(item)
   const name=document.createElement('strong');name.textContent=item.title
   const detail=document.createElement('small');detail.textContent=[item.channel,item.externalUrl?'Link':item.article?'Article':item.short?'Short':'Video'].filter(Boolean).join(' · ')
   link.append(name,detail);list.append(link)
  }
 }
 const surface=window.mountContextSearch?.({panel:lookup,input,label,onOpen:()=>{header.querySelector('nav').classList.remove('open');menu.setAttribute('aria-expanded','false');lookup.hidden=false;update()},onClose:()=>{if(input.value){input.value='';input.dispatchEvent(new Event('input'))}}})
 function hide(restoreFocus=false){surface?.close(restoreFocus)}
 more.onclick=()=>{limit+=20;update()}
 search.onclick=()=>surface?.toggle(search)
 close.onclick=()=>surface?.close()
 surface?.openFromUrl()

 return {update,hide}
}

/* Browsing pages keep their content visible by default. Open a local search
   panel from the existing header icon; do not add another persistent toolbar. */
window.mountBrowseSearch=(panel,{label='Search this page',heading='Search & filter',input=panel?.querySelector('input[type=search]'),beforeOpen,autoOpen=false,extraTrigger}={})=>{
 if(!panel)return null
 const trigger=document.querySelector('header .search')
 if(!trigger)return null
 const setExpanded=open=>{for(const b of [trigger,extraTrigger])if(b){b.setAttribute('aria-expanded',String(open));b.setAttribute('aria-controls',panel.id)}}
 if(!panel.id)panel.id='browseSearchPanel'
 panel.classList.add('browseSearchPanel');panel.setAttribute('role','region');panel.setAttribute('aria-label',heading)
 const head=document.createElement('div');head.className='browseSearchHead'
 const title=document.createElement('strong');title.textContent=heading
 const dismiss=document.createElement('button');dismiss.type='button';dismiss.className='browseSearchClose';dismiss.setAttribute('aria-label','Close search');dismiss.textContent='×'
 head.append(title,dismiss);panel.prepend(head)
 const scopeResults={
  communitySearchPanel:['#communitySearchResults'],
  gameControls:['.gamePostsHeading','#status','#videos','#gameShowMore'],
  profilePostsSearchPanel:['#profilePosts .memberPostGrid','#profilePosts .memberPaging','#profilePosts .profileEmpty'],
  historySearchPanel:['.saveHistoryListHeading','#historyRefine','#historyStatus','#historyGate','#historySkeleton','#historyList','#historyEmpty','#historyMore'],
  publicCollectionSearchPanel:['#savedCollectionNoMatches','#savedCollectionGrid'],
  aiSearchPanel:['#entertainmentSeries','#entertainmentPosts','#entertainmentSeriesEmpty','#entertainmentNoResults']
 }
 const surface=window.mountContextSearch?.({panel,input,label,results:scopeResults[panel.id]||[],extraTrigger,onOpen:()=>{beforeOpen?.();panel.hidden=false;setExpanded(true)},onClose:()=>{setExpanded(false);for(const details of panel.querySelectorAll('details[open]'))details.open=false},restore:{capture:()=>input.value,apply:q=>{if(q!=null&&input.value!==q){input.value=q;input.dispatchEvent(new Event('input'))}}}})
 const close=(focus=true)=>surface?.close(focus)
 const open=(focus=true,source=trigger)=>surface?.open(focus,source)
 const toggle=source=>surface?.toggle(source||trigger)
 trigger.setAttribute('aria-label',label);trigger.onclick=()=>toggle(trigger)
 if(extraTrigger)extraTrigger.onclick=()=>toggle(extraTrigger)
 dismiss.onclick=()=>close()
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.defaultPrevented||panel.hidden)return
  const expanded=panel.querySelector('details[open]')
  if(expanded){expanded.open=false;expanded.querySelector('summary')?.focus({preventScroll:true})}else close()
  e.preventDefault()
 })
 panel.hidden=true;setExpanded(false)
 if(autoOpen||window.aempyContextSearchRequested?.())surface?.openFromUrl()
 return {open,close,toggle,isOpen:()=>surface?.isOpen()||false}
}
