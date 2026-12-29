;(()=>{
 const $=id=>document.getElementById(id)
 const search=$('entertainmentSearch')
 window.setupPostNavigation?.(()=>{if(search){search.scrollIntoView({block:'center'});search.focus({preventScroll:true})}else location.href='/entertainment/ai?search=1'})
 document.querySelector('.postBottomNav a[href="/discover"]')?.setAttribute('aria-current','page')
 document.querySelector('header nav a[href="/discover"]')?.setAttribute('aria-current','page')
 if(window.memberToken?.())document.querySelector('.memberLink').textContent='Account'
 for(const img of document.querySelectorAll('.entertainmentThumb img,.entertainmentSeriesHero img')){
  const hide=()=>{img.hidden=true}
  img.addEventListener('error',hide,{once:true});if(img.complete&&!img.naturalWidth)hide()
 }
 if(!search){window.mountThreads?.();window.openReturnedThread?.();return}
 const params=new URLSearchParams(location.search),labels={all:'Latest originals',anime:'Anime',show:'Shows',film:'Films',clip:'Clips',series:'Original series'}
 let mode=Object.hasOwn(labels,params.get('kind'))?params.get('kind'):'all',limit=18
 const picker=$('entertainmentCategoryPicker'),toggle=$('aiFilterToggle'),panel=$('aiFilters')
 let filtersOpen=false
 function filterVisibility(){
  panel.hidden=!filtersOpen;toggle.setAttribute('aria-expanded',String(filtersOpen))
  $('aiFilterLabel').textContent='Filters'+(mode==='all'?'':' · 1')
  $('aiFilterClear').hidden=mode==='all'
 }
 function closeFilters(){filtersOpen=false;filterVisibility();toggle.focus({preventScroll:true})}
 toggle.onclick=()=>{picker.open=false;filtersOpen=!filtersOpen;filterVisibility()}
 $('aiFilterDone').onclick=closeFilters
 picker.addEventListener('toggle',()=>{if(picker.open){filtersOpen=false;filterVisibility()}})
 document.addEventListener('click',event=>{if(picker.open&&!picker.contains(event.target))picker.open=false})
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return
  if(picker.open){picker.open=false;picker.querySelector('summary').focus({preventScroll:true})}
  else if(filtersOpen){closeFilters()}
 })
 search.value=params.get('q')||''
 const cards=[...document.querySelectorAll('[data-entertainment-card]')],series=[...document.querySelectorAll('[data-series-card]')]
 const normal=s=>s.trim().toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
 function render(updateUrl=true){
  const query=normal(search.value),isSeries=mode==='series',available=$('entertainmentCount').dataset.available==='true'
  const matches=cards.filter(p=>(mode==='all'||p.dataset.kind===mode)&&normal(p.dataset.search).includes(query))
  const matchingSeries=series.filter(p=>(mode==='all'||isSeries||p.dataset.kind===mode)&&normal(p.dataset.search).includes(query))
  $('entertainmentTitle').textContent=labels[mode]
  $('entertainmentCount').textContent=available?matches.length+' '+(matches.length===1?'post':'posts'):matches.length?'Known posts: '+matches.length:'Availability unknown'
  $('seriesCount').textContent=matchingSeries.length+' series'
  $('entertainmentSeries').hidden=!matchingSeries.length
  $('entertainmentPosts').hidden=isSeries
  const shown=new Set(matches.slice(0,limit))
  for(const card of cards)card.hidden=!shown.has(card)
  for(const card of series)card.hidden=!matchingSeries.includes(card)
  $('entertainmentMore').hidden=isSeries||matches.length<=limit
  $('entertainmentEmpty').hidden=isSeries||!!matches.length||!!cards.length||!!query
  $('entertainmentSeriesEmpty').hidden=!isSeries||!!matchingSeries.length||!!query
  $('entertainmentNoResults').hidden=isSeries?!!matchingSeries.length||!query:!!matches.length||!!matchingSeries.length||(!cards.length&&!query)
  document.querySelectorAll('[data-entertainment-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.entertainmentMode===mode)))
  $('clearEntertainmentSearch').hidden=!search.value.trim()
  filterVisibility()
  window.mountThreads?.()
  if(updateUrl){const url=new URL(location.href);if(mode==='all')url.searchParams.delete('kind');else url.searchParams.set('kind',mode);if(search.value.trim())url.searchParams.set('q',search.value.trim());else url.searchParams.delete('q');history.replaceState(null,'',url.pathname+url.search)}
 }
 for(const b of document.querySelectorAll('[data-entertainment-mode]'))b.onclick=()=>{mode=b.dataset.entertainmentMode;limit=18;render()}
 search.oninput=()=>{limit=18;render()}
 $('clearEntertainmentSearch').onclick=()=>{search.value='';limit=18;render();search.focus()}
 $('aiFilterClear').onclick=()=>{mode='all';limit=18;render()}
 $('entertainmentMore').onclick=()=>{limit+=18;render()}
 $('resetEntertainment').onclick=()=>{mode='all';search.value='';limit=18;render();search.focus()}
 render(false)
 if(params.get('search')==='1')search.focus({preventScroll:true})
})()
