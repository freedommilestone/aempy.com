;(()=>{
 const $=id=>document.getElementById(id),search=$('mediaSearch')
 window.setupPostNavigation?.(()=>{if(search){search.scrollIntoView({block:'center'});search.focus({preventScroll:true})}else location.href='/entertainment?search=1'})
 document.querySelector('.postBottomNav a[href="/discover"]')?.setAttribute('aria-current','page')
 document.querySelector('header nav a[href="/discover"]')?.setAttribute('aria-current','page')
 const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
 const saved=()=>{try{return new Set(JSON.parse(localStorage.getItem('aempy-media-watchlist')||'[]'))}catch{return new Set()}}
 function updateStars(){const list=saved();document.querySelectorAll('[data-media-save]').forEach(b=>{const on=list.has(b.dataset.mediaSave);b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',(on?'Remove ':'Save ')+b.closest('[data-media-card]').dataset.name+(on?' from watchlist':''))})}
 document.addEventListener('click',e=>{const b=e.target.closest('[data-media-save]');if(!b)return;const list=saved(),id=b.dataset.mediaSave;list.has(id)?list.delete(id):list.add(id);try{localStorage.setItem('aempy-media-watchlist',JSON.stringify([...list]))}catch{return}updateStars();if(search)render()})
 updateStars()
 if(!search)return
 const box=$('mediaCards'),genre=$('mediaGenre'),sort=$('mediaSort'),cards=[...box.querySelectorAll('[data-media-card]')],params=new URLSearchParams(location.search)
 let limit=24,watchlist=params.get('saved')==='1'
 const picker=$('entertainmentCategoryPicker'),toggle=$('mediaFilterToggle'),panel=$('mediaFilters')
 let filtersOpen=false
 function filterVisibility(){
  panel.hidden=!filtersOpen;toggle.setAttribute('aria-expanded',String(filtersOpen))
  const active=Number(!!genre.value)+Number(sort.value!=='featured')
  $('mediaFilterLabel').textContent='Filters'+(active?' · '+active:'')
  $('mediaFilterClear').hidden=!active
 }
 function closeFilters(){filtersOpen=false;filterVisibility();toggle.focus({preventScroll:true})}
 toggle.onclick=()=>{picker.open=false;filtersOpen=!filtersOpen;filterVisibility()}
 $('mediaFilterDone').onclick=closeFilters
 picker.addEventListener('toggle',()=>{if(picker.open){filtersOpen=false;filterVisibility()}})
 document.addEventListener('click',event=>{if(picker.open&&!picker.contains(event.target))picker.open=false})
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return
  if(picker.open){picker.open=false;picker.querySelector('summary').focus({preventScroll:true})}
  else if(filtersOpen){closeFilters()}
 })

 $('mediaTitle').dataset.defaultTitle=$('mediaTitle').textContent
 search.value=params.get('q')||'';genre.value=params.get('genre')||'';if(!genre.value)genre.value='';sort.value=params.get('sort')||'featured';if(!sort.value)sort.value='featured'
 function render(update=true){
  const q=norm(search.value),terms=q.split(/\s+/).filter(Boolean),list=saved()
  const matches=cards.filter(c=>{const fields=c.dataset.search.split(' | ').map(norm);return (!q||fields.some(f=>f.includes(q))||terms.every(t=>fields.some(f=>f.includes(t))))&&(!genre.value||c.dataset.genre.split('|').includes(genre.value))&&(!watchlist||list.has(c.dataset.id))})
  if(sort.value==='name')matches.sort((a,b)=>a.dataset.name.localeCompare(b.dataset.name))
  if(sort.value==='newest')matches.sort((a,b)=>Number(b.dataset.year||0)-Number(a.dataset.year||0)||a.dataset.name.localeCompare(b.dataset.name))
  const shown=new Set(matches.slice(0,limit));for(const c of cards)c.hidden=!shown.has(c);for(const c of matches)box.append(c)
  $('mediaCount').textContent=matches.length+' '+(matches.length===1?'title':'titles')
  $('mediaEmpty').hidden=!!matches.length;$('mediaMore').hidden=matches.length<=limit;$('mediaMore').textContent='Show more titles · '+Math.min(limit,matches.length)+' of '+matches.length
  $('mediaSaved').setAttribute('aria-pressed',String(watchlist))
  const savedCount=cards.filter(c=>list.has(c.dataset.id)).length
  $('mediaWatchlistCount').textContent=savedCount?(savedCount>99?'99+':String(savedCount)):''
  $('mediaTitle').textContent=watchlist?'Your watchlist':$('mediaTitle').dataset.defaultTitle
  $('clearMediaSearch').hidden=!search.value.trim()
  filterVisibility()
  if(update){const url=new URL(location.href);for(const [key,value] of [['q',search.value.trim()],['genre',genre.value],['sort',sort.value==='featured'?'':sort.value],['saved',watchlist?'1':'']])value?url.searchParams.set(key,value):url.searchParams.delete(key);history.replaceState(null,'',url.pathname+url.search)}
 }
 for(const field of [search,genre,sort])field.addEventListener(field===search?'input':'change',()=>{limit=24;render()})
 $('mediaSaved').onclick=()=>{watchlist=!watchlist;if(watchlist){search.value='';genre.value='';sort.value='featured'}limit=24;render()}
 $('clearMediaSearch').onclick=()=>{search.value='';limit=24;render();search.focus()}
 $('mediaFilterClear').onclick=()=>{genre.value='';sort.value='featured';limit=24;render()}
 window.addEventListener('storage',event=>{if(event.key==='aempy-media-watchlist'){updateStars();render()}})
 $('mediaMore').onclick=()=>{limit+=24;render()}
 $('mediaReset').onclick=()=>{search.value='';genre.value='';sort.value='featured';watchlist=false;limit=24;render();search.focus()}
 render(false)
 if(params.get('search')==='1')search.focus({preventScroll:true})
})()
