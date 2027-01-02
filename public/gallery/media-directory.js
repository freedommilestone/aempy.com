;(()=>{
 const $=id=>document.getElementById(id),search=$('mediaSearch')
 window.setupPostNavigation?.(()=>location.href='/discover/watch?search=1')
 document.querySelector('.postBottomNav a[href="/discover"]')?.setAttribute('aria-current','page')
 document.querySelector('header nav a[href="/discover"]')?.setAttribute('aria-current','page')
 const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
 const saved=()=>{try{return new Set(JSON.parse(localStorage.getItem('aempy-media-watchlist')||'[]'))}catch{return new Set()}}
 function updateStars(){const list=saved();document.querySelectorAll('[data-media-save]').forEach(b=>{const on=list.has(b.dataset.mediaSave);b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',(on?'Remove ':'Save ')+b.closest('[data-media-card]').dataset.name+(on?' from watchlist':''))})}
 document.addEventListener('click',e=>{const b=e.target.closest('[data-media-save]');if(!b)return;const list=saved(),id=b.dataset.mediaSave;list.has(id)?list.delete(id):list.add(id);try{localStorage.setItem('aempy-media-watchlist',JSON.stringify([...list]))}catch{return}updateStars();if(search)render()})
 // Broken or removed third-party artwork must never suppress the original
 // neutral title card. The directory remains useful without the image host.
 for(const img of document.querySelectorAll('.mediaCoverImage')){
  const fail=()=>img.hidden=true
  img.addEventListener('error',fail,{once:true})
  if(img.complete&&!img.naturalWidth)fail()
 }
 updateStars()
 const shelves=[...document.querySelectorAll('[data-media-feature-shelf]')]
 for(const shelf of shelves){
  const rail=shelf.querySelector('.mediaFeatureRail'),nav=shelf.querySelector('.mediaFeatureNav'),buttons=[...nav.querySelectorAll('button')]
  const update=()=>{const max=Math.max(0,rail.scrollWidth-rail.clientWidth);nav.hidden=max<4||shelf.hidden;buttons[0].disabled=rail.scrollLeft<4;buttons[1].disabled=rail.scrollLeft>=max-4}
  for(const button of buttons)button.onclick=()=>{const card=rail.firstElementChild;const gap=parseFloat(getComputedStyle(rail).columnGap)||0;if(card)rail.scrollBy({left:Number(button.dataset.mediaFeatureDir)*(card.getBoundingClientRect().width+gap),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
  rail.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update)
  if(typeof ResizeObserver==='function')new ResizeObserver(update).observe(rail)
  requestAnimationFrame(update)
 }
 if(!search)return
 const box=$('mediaCards'),genre=$('mediaGenre'),sort=$('mediaSort'),cards=[...box.querySelectorAll('[data-media-card]')],params=new URLSearchParams(location.search)
 let limit=24,watchlist=params.get('saved')==='1'
 const panel=$('mediaSearchPanel'),picker=$('entertainmentCategoryPicker'),filters=$('mediaFilters'),toggle=$('toggleMediaFilters'),trigger=document.querySelector('header .search'),suggestionList=$('mediaSuggestions'),status=$('mediaSuggestionStatus')
 function advanced(open){filters.hidden=!open;toggle.setAttribute('aria-expanded',String(open));if(open){picker.open=false;hideSuggestions()}}
 const surface=window.mountContextSearch?.({panel,input:search,label:'Search entertainment titles',results:['.discoverListHeading','#gameRatingNotice','.discoverPostNotice','#mediaCards','#mediaEmpty','#mediaMore'],onOpen:()=>{picker.open=false;advanced(false);hideSuggestions();watchlist=false;genre.value='';sort.value='featured';limit=24;render(false);shelves.forEach(shelf=>shelf.hidden=true)},onClose:()=>{picker.open=false;advanced(false);hideSuggestions()},restore:{capture:()=>({limit,watchlist,q:search.value,genre:genre.value,sort:sort.value}),apply:s=>{if(!s)return;limit=s.limit;watchlist=s.watchlist;search.value=s.q;genre.value=s.genre;sort.value=s.sort;render(false)}}})
 function setSearch(open,focus=true){if(open)surface?.open(focus);else surface?.close(focus)}
 trigger.setAttribute('aria-label','Search entertainment titles');trigger.setAttribute('aria-controls',panel.id);trigger.setAttribute('aria-expanded','false');trigger.onclick=()=>setSearch(panel.hidden)
 $('mediaFilterDone').onclick=()=>setSearch(false)
 toggle.onclick=()=>advanced(filters.hidden)
 picker.addEventListener('toggle',()=>{if(picker.open){advanced(false);hideSuggestions()}})
 document.addEventListener('click',event=>{if(picker.open&&!picker.contains(event.target))picker.open=false;if(!suggestionList.hidden&&!suggestionList.contains(event.target)&&!event.target.closest('.discoverSearch'))hideSuggestions()})
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.defaultPrevented&&!panel.hidden){if(!suggestionList.hidden)hideSuggestions();else if(picker.open){picker.open=false;picker.querySelector('summary').focus({preventScroll:true})}else if(!filters.hidden){advanced(false);toggle.focus({preventScroll:true})}else setSearch(false);event.preventDefault()}})
 $('mediaTitle').dataset.defaultTitle=$('mediaTitle').textContent
 search.value=(params.get('q')||'').slice(0,160);genre.value=params.get('genre')||'';if(!genre.value)genre.value='';sort.value=params.get('sort')||'featured';if(!sort.value)sort.value='featured'
 function matches(c,q){const fields=c.dataset.search.split(' | ').map(norm);return !q||fields.some(f=>f.includes(q))||q.split(/\s+/).every(t=>fields.some(f=>f.includes(t)))}
 function relevance(c,q){const title=norm(c.dataset.name),fields=c.dataset.search.split(' | ').map(norm);return title===q?5:fields.includes(q)?4:title.startsWith(q)?3:title.includes(q)?2:1}
 function render(update=true){
  const q=norm(search.value),list=saved()
  for(const shelf of shelves)shelf.hidden=!panel.hidden||!!q||!!genre.value||sort.value!=='featured'||watchlist
  const results=cards.filter(c=>matches(c,q)&&(!genre.value||c.dataset.genre.split('|').includes(genre.value))&&(!watchlist||list.has(c.dataset.id)))
  if(sort.value==='featured'&&q)results.sort((a,b)=>relevance(b,q)-relevance(a,q))
  if(sort.value==='name')results.sort((a,b)=>a.dataset.name.localeCompare(b.dataset.name))
  if(sort.value==='newest')results.sort((a,b)=>Number(b.dataset.year||0)-Number(a.dataset.year||0)||a.dataset.name.localeCompare(b.dataset.name))
  const shown=new Set(results.slice(0,limit));for(const c of cards)c.hidden=!shown.has(c);for(const c of results)box.append(c)
  $('mediaCount').textContent=results.length+' '+(results.length===1?'title':'titles')
  $('mediaEmpty').hidden=!!results.length;$('mediaMore').hidden=results.length<=limit;$('mediaMore').textContent='Show more titles · '+Math.min(limit,results.length)+' of '+results.length
  const n=cards.filter(c=>list.has(c.dataset.id)).length
  $('mediaSaved').hidden=!n&&!watchlist;$('mediaSaved').setAttribute('aria-pressed',String(watchlist));$('mediaWatchlistCount').textContent=n?String(n):''
  $('mediaTitle').textContent=watchlist?'Saved titles':search.value.trim()?'Search results':$('mediaTitle').dataset.defaultTitle
  const refine=$('mediaRefine');refine.textContent=[search.value.trim(),genre.value,sort.value!=='featured'?sort.selectedOptions[0]?.textContent:''].filter(Boolean).join(' · ');refine.hidden=!refine.textContent
  $('clearMediaSearch').hidden=!search.value.trim()
  const count=Number(!!genre.value)+Number(sort.value!=='featured')+Number(watchlist)
  $('mediaFilterCount').textContent=String(count);$('mediaFilterCount').hidden=!count;$('mediaFilterClear').hidden=!count&&!search.value.trim()
  if(update){const url=new URL(location.href);for(const [key,value] of [['q',search.value.trim()],['genre',genre.value],['sort',sort.value==='featured'?'':sort.value],['saved',watchlist?'1':'']])value?url.searchParams.set(key,value):url.searchParams.delete(key);history.replaceState(history.state,'',url.pathname+url.search)}
 }
 let suggestions=[],active=-1
 function hideSuggestions(){suggestions=[];active=-1;suggestionList.hidden=true;suggestionList.replaceChildren();search.setAttribute('aria-expanded','false');search.removeAttribute('aria-activedescendant');status.textContent=''}
 function showSuggestions(){
  const q=norm(search.value);if(!q)return hideSuggestions();active=-1
  const shortcut=location.pathname==='/discover/watch'?['ai','ai originals','ai entertainment','ai shows','ai clips','ai anime','ai films'].includes(q)?{href:'/entertainment/ai',dataset:{name:'AI originals',year:'',genre:'Original shows and clips'}}:['anime','anime series','anime movies'].includes(q)?{href:'/entertainment/anime',dataset:{name:'Anime',year:'',genre:'Title directory'}}:['movie','movies','films'].includes(q)?{href:'/entertainment/movies',dataset:{name:'Movies',year:'',genre:'Title directory'}}:null:null
  suggestions=[...(shortcut?[shortcut]:[]),...cards.filter(c=>matches(c,q)&&(!genre.value||c.dataset.genre.split('|').includes(genre.value))&&(!watchlist||saved().has(c.dataset.id))).sort((a,b)=>relevance(b,q)-relevance(a,q))].slice(0,6)
  if(!suggestions.length)return hideSuggestions();suggestionList.replaceChildren()
  suggestions.forEach((c,i)=>{const row=document.createElement('div');row.className='discoverSuggestion';row.id='mediaSuggestion-'+i;row.setAttribute('role','option');row.setAttribute('aria-selected','false');row.dataset.index=String(i);const title=document.createElement('span');title.textContent=c.dataset.name;const small=document.createElement('small');small.textContent=[c.dataset.year,c.dataset.genre.split('|')[0]].filter(Boolean).join(' · ');row.append(title,small);suggestionList.append(row)})
  suggestionList.hidden=false;search.setAttribute('aria-expanded','true');status.textContent=suggestions.length+' suggestions available.'
 }
 function pick(i){const c=suggestions[i];if(!c)return;const href=['/entertainment/ai','/entertainment/anime','/entertainment/movies'].includes(c.href)?c.href:c.querySelector('.mediaTitleLink')?.getAttribute('href');if(href)location.assign(href)}
 search.addEventListener('input',e=>{if(e.isComposing)return;limit=24;render();showSuggestions()})
 search.addEventListener('compositionend',()=>{limit=24;render();showSuggestions()})
 search.addEventListener('focus',showSuggestions)
 search.addEventListener('keydown',e=>{
  if(e.isComposing)return
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(suggestionList.hidden)showSuggestions();if(!suggestions.length)return;e.preventDefault();active=active<0?(e.key==='ArrowDown'?0:suggestions.length-1):(active+suggestions.length+(e.key==='ArrowDown'?1:-1))%suggestions.length;[...suggestionList.children].forEach((r,i)=>r.setAttribute('aria-selected',String(i===active)));search.setAttribute('aria-activedescendant',suggestionList.children[active].id)}
  else if(e.key==='Enter'){e.preventDefault();if(active>=0)pick(active);else hideSuggestions()}
  else if(e.key==='Escape'&&!suggestionList.hidden){e.preventDefault();hideSuggestions()}
 })
 suggestionList.addEventListener('mousedown',e=>e.preventDefault())
 suggestionList.addEventListener('click',e=>{const row=e.target.closest('[data-index]');if(row)pick(Number(row.dataset.index))})
 for(const field of [genre,sort])field.addEventListener('change',()=>{limit=24;render();hideSuggestions()})
 $('mediaSaved').onclick=()=>{watchlist=!watchlist;if(watchlist){search.value='';genre.value='';sort.value='featured'}limit=24;render();hideSuggestions()}
 $('clearMediaSearch').onclick=()=>{search.value='';limit=24;render();hideSuggestions();search.focus()}
 const reset=()=>{search.value='';genre.value='';sort.value='featured';watchlist=false;limit=24;render();hideSuggestions()}
 $('mediaFilterClear').onclick=reset
 window.addEventListener('storage',event=>{if(event.key==='aempy-media-watchlist'){updateStars();render()}})
 $('mediaMore').onclick=()=>{limit+=24;render()}
 $('mediaReset').onclick=()=>{reset();setSearch(true)}
 window.setupSimpleDirectorySearch?.({panel,input:search,list:suggestionList,count:$('mediaCount'),prompt:'Find a movie, anime or show by name.',showAll:hideSuggestions})
 render(false)
 surface?.openFromUrl()
})()
