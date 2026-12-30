;(()=>{
 const $=id=>document.getElementById(id)
 const data=JSON.parse($('discoverSnapshot').textContent)
 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 const normalize=v=>String(v||'').normalize('NFKD').replace(/[®™]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 const compact=n=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(n)
 const shortDate=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
 const modes={
  all:['All games','Browse across platforms and genres.'],
  pc:['PC games','Games with recorded PC availability. Check each game’s official source.'],
  mobile:['Mobile games','Official mobile sources; US store links where verified.'],
  console:['Console games','Check official sources for compatible consoles and editions.'],
  gameboy:['Game Boy games','Original handheld editions and official references; availability varies.'],
  tcg:['Trading card games','Physical and digital card games; card prices and availability vary.'],
  crypto:['Crypto games','Informational listings, not investment recommendations. Aempy payments stay in USD.'],
  twitch:['Popular on Twitch','Selected game categories from the Dec 27, 2026 viewership snapshot. Not live rankings.'],
  steam:['Most played on Steam','Ranked by the last recorded concurrent player sample, not live.'],
  content:['Games with posts',data.postsAvailable?'Public gameplay, guides and articles on Aempy.':'Known public posts only. Community totals are temporarily unavailable.'],
  mmorpg:['MMORPGs','Online worlds, guilds, raids and progression.'],
  indie:['Indie games','Explore independently developed games.'],
  free:['Free to play','Listed as free to start; optional purchases may apply.'],
  community:['Community listings','Games suggested and reviewed for the directory.'],
  saved:['Your watchlist','Games saved in this browser.']
 }
 const scopes=['all','pc','mobile','console','crypto','gameboy','tcg']
 const savedIds=()=>{try{return new Set(JSON.parse(localStorage.getItem('aempy-watch')||'[]').map(String))}catch{return new Set()}}
 const consoleFamily=p=>p.startsWith('PlayStation')?'playstation':p.startsWith('Xbox')?'xbox':p==='Nintendo Switch 2'?'switch2':p.startsWith('Nintendo')?'switch':null
 const isConsole=g=>g.platforms?.some(consoleFamily)
 const categoryPage=['mobile','console','crypto','gameboy','tcg'].find(cat=>location.pathname==='/games/'+cat)
 const params=new URLSearchParams(location.search)
 let scope=categoryPage||'all',collection='all',limit=24,mobilePlatform='all',consolePlatform='all',gameBoyPlatform='all',tcgFormat='all',layout='list'
 const previous=params.get('category')
 if(!categoryPage&&scopes.includes(previous))scope=previous
 else if(!categoryPage&&Object.hasOwn(modes,previous)&&!scopes.includes(previous))collection=previous
 if(Object.hasOwn(modes,params.get('collection'))&&!scopes.includes(params.get('collection')))collection=params.get('collection')
 if(['ios','android'].includes(params.get('platform')))mobilePlatform=params.get('platform')
 if(['playstation','xbox','switch','switch2'].includes(params.get('platform')))consolePlatform=params.get('platform')
 if(['gb','gbc','gba'].includes(params.get('platform')))gameBoyPlatform=params.get('platform')
 if(['tabletop','digital'].includes(params.get('platform')))tcgFormat=params.get('platform')
 const handhelds={gb:'Game Boy',gbc:'Game Boy Color',gba:'Game Boy Advance'}
 const query=$('discoverQuery'),genre=$('discoverGenre'),price=$('discoverPrice'),sort=$('discoverSort'),select=$('discoverCollection')
 query.value=params.get('q')||''
 genre.value=params.get('genre')||'';if(!genre.value)genre.value=''
 price.value=params.get('price')||'';if(!price.value)price.value=''
 sort.value=params.get('sort')||'featured';if(!sort.value)sort.value='featured'
 try{layout=localStorage.getItem('aempy-directory-view')==='grid'?'grid':'list'}catch{}
 if(params.get('layout')==='grid'||params.get('layout')==='list')layout=params.get('layout')
 const picker=$('discoverPlatformPicker'),platformLabel=$('discoverPlatformLabel'),filterButton=$('toggleDiscoverFilters')
 const platformNames={all:'All platforms',pc:'PC',mobile:'Mobile',console:'Console',crypto:'Crypto',gameboy:'Game Boy',tcg:'TCG'}
 let filtersOpen=false
 function filterVisibility(){
  $('discoverFilters').hidden=!filtersOpen
  filterButton.setAttribute('aria-expanded',String(filtersOpen))
  const active=Number(collection!=='all'&&collection!=='saved')+Number(!!genre.value)+Number(!!price.value)+Number(sort.value!=='featured')+Number(scope==='mobile'&&mobilePlatform!=='all'||scope==='console'&&consolePlatform!=='all'||scope==='gameboy'&&gameBoyPlatform!=='all'||scope==='tcg'&&tcgFormat!=='all')
  $('discoverFilterLabel').textContent='Filters'+(active?' · '+active:'')
 }
 function closeFilters(){filtersOpen=false;filterVisibility();filterButton.focus({preventScroll:true})}
 filterButton.onclick=()=>{picker.open=false;filtersOpen=!filtersOpen;filterVisibility()}
 $('closeDiscoverFilters').onclick=closeFilters
 picker.addEventListener('toggle',()=>{if(picker.open){filtersOpen=false;filterVisibility()}})
 document.addEventListener('click',event=>{if(picker.open&&!picker.contains(event.target))picker.open=false})
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return
  if(picker.open){picker.open=false;picker.querySelector('summary').focus({preventScroll:true})}
  else if(filtersOpen){closeFilters()}
 })
 filterVisibility()
 function saveUrl(){
  const url=new URL(location.href),p=url.searchParams
  const set=(k,v,d='')=>v===d?p.delete(k):p.set(k,v)
  set('category',categoryPage?'all':scope,'all')
  set('collection',collection,'all');set('q',query.value.trim());set('genre',genre.value);set('price',price.value);set('sort',sort.value,'featured')
  set('platform',scope==='mobile'?mobilePlatform:scope==='console'?consolePlatform:scope==='gameboy'?gameBoyPlatform:scope==='tcg'?tcgFormat:'all','all')
  set('layout',layout,'list')
  history.replaceState(null,'',url.pathname+url.search)
 }
 let ratingController
 function ratingCard(g){return '<div class="gameRating" data-rating-id="'+esc(g.id)+'" data-rating-name="'+esc(g.name)+'"><div class="gameRatingSummary"><div class="gameRatingLabel">Community rating</div><div class="gameRatingBar" aria-hidden="true"><span></span></div></div></div>'}
 function card(g,saved){
  const on=saved.has(String(g.id)),devices=g.devices?.length?g.devices.slice(0,2).join(' · ')+(g.devices.length>2?' +'+(g.devices.length-2):''):''
  const initials=g.name.split(/\s+/).slice(0,3).map(s=>s[0]).join('').toUpperCase()
  const img='<span class="discoverArt'+(g.portrait?' portrait':'')+'"><span class="artFallback" aria-hidden="true">'+esc(initials)+'</span>'+(g.art?'<img src="'+esc(g.art)+'" alt="" loading="lazy" decoding="async">':'')+'</span>'
  const sample=g.steamSample
  let stat='<span class="discoverDash" title="Steam data not available">—</span>'
  if(sort.value==='rating'){
   if(g.steamRating!=null)stat='<strong>'+esc(g.steamRating)+'%</strong><small>'+esc(compact(g.steamReviewCount))+' Steam reviews</small>'
  }else if(sample){
   const change=sample.dayChange
   stat='<strong title="'+esc(sample.players.toLocaleString('en-US')+' Steam players, sampled '+new Date(sample.at).toISOString())+'">'+esc(compact(sample.players))+'</strong><small>Steam · '+esc(shortDate(sample.at))+'</small>'+(change==null?'':'<small class="discoverChange '+(change>=0?'positive':'negative')+'">'+(change>0?'+':'')+esc(change.toFixed(1))+'% / 24h</small>')
  }
  const count=g.postCount==null?'<span class="discoverDash" title="Post count unavailable">—</span>':'<strong>'+esc((g.partialPosts?'≥':'')+g.postCount)+'</strong><small>'+esc(g.postCount===1?'post':'posts')+'</small>'
  return '<div class="discoverTile"><a class="discoverGameLink" href="/game/'+esc(g.id)+'"><div class="discoverIdentity">'+img+'<div class="discoverGameText"><strong>'+esc(g.name)+'</strong><span class="discoverMeta">'+esc(g.genre)+(devices?' <span class="discoverDevice">· '+esc(devices)+'</span>':'')+'</span><div class="discoverFacts"><div class="discoverSteam">'+stat+'</div><div class="discoverPosts'+((g.postCount||0)>0?' has-posts':'')+'">'+count+'</div></div></div></div></a><button type="button" class="discoverStar" data-discover-save="'+esc(g.id)+'" aria-label="'+(on?'Remove ':'Save ')+esc(g.name)+(on?' from watchlist':'')+'" aria-pressed="'+on+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 3 6 6.6 1-4.8 4.7 1.1 6.6-5.9-3.1-5.9 3.1 1.1-6.6L2.4 10l6.6-1z"/></svg></button>'+ratingCard(g)+'</div>'
 }
 function hideBrokenImages(root){
  for(const img of root.querySelectorAll('img')){const fallback=()=>img.hidden=true;img.addEventListener('error',fallback,{once:true});if(img.complete&&!img.naturalWidth)fallback()}
 }
 function scopeMatch(g){
  return {all:true,pc:g.pc,mobile:g.mobile,console:isConsole(g),crypto:g.blockchain,gameboy:g.gameBoy,tcg:g.tcg}[scope]
 }
 function render(updateUrl=true){
  const raw=query.value.trim(),q=normalize(raw),terms=raw.split(/\s+/).map(normalize).filter(Boolean),saved=savedIds()
  const items=data.games.filter(g=>{
   const hay=[g.name,g.dev||'',...g.genres,...g.aliases,...g.platforms,...g.devices,...g.tags,...(g.blockchain?['crypto','blockchain','web3','nft']:[]),...(g.gameBoy?['Gameboy','retro','handheld',...(g.platforms.includes('Game Boy Advance')?['GBA']:g.platforms.includes('Game Boy Color')?['GBC']:['GB'])]:[]),...(g.tcg?['TCG','trading card game','collectible cards']:[])].map(normalize)
   if(q&&!hay.some(field=>field.includes(q))&&!terms.every(t=>hay.some(field=>field.includes(t))))return false
   if(!scopeMatch(g))return false
   if(scope==='mobile'&&mobilePlatform!=='all'&&!g.platforms.includes(mobilePlatform==='ios'?'iOS':'Android'))return false
   if(scope==='console'&&consolePlatform!=='all'&&!g.platforms.some(p=>consoleFamily(p)===consolePlatform))return false
   if(scope==='gameboy'&&gameBoyPlatform!=='all'&&!g.platforms.includes(handhelds[gameBoyPlatform]))return false
   if(scope==='tcg'&&tcgFormat!=='all'&&(tcgFormat==='tabletop')!==g.tabletop)return false
   if(genre.value&&g.genre!==genre.value&&!g.genres.includes(genre.value))return false
   if(price.value==='free'&&g.free!==true||price.value==='paid'&&g.free!==false||price.value==='unknown'&&g.free!==null)return false
   return {all:true,twitch:g.top,steam:!!g.steamSample,content:g.postCount>0,mmorpg:g.genre==='MMORPG',indie:g.genres.includes('Indie'),free:g.free===true,community:g.community,saved:saved.has(String(g.id))}[collection]
  })
  const order=sort.value==='featured'?collection==='steam'?'players':collection==='content'?'posts':'featured':sort.value
  const metric=g=>({posts:g.postCount,players:g.steamSample?.players,growth:g.steamSample?.dayChange,rating:g.steamRating}[order])
  const relevance=g=>!q?0:normalize(g.name)===q?4:g.aliases.includes(q)?3:normalize(g.name).startsWith(q)?2:normalize(g.name).includes(q)?1:0
  items.sort((a,b)=>{
   if(order==='featured'&&q&&relevance(a)!==relevance(b))return relevance(b)-relevance(a)
   if(order==='featured'&&scope==='tcg'&&!q&&a.tabletop!==b.tabletop)return Number(b.tabletop)-Number(a.tabletop)
   if(order==='name')return a.name.localeCompare(b.name)
   if(order!=='featured'){
    const x=metric(a),y=metric(b)
    if(x==null||y==null)return x==null&&y==null?0:x==null?1:-1
    return y-x||(order==='rating'?(b.steamReviewCount||0)-(a.steamReviewCount||0):0)
   }
   return 0
  })
  const mode=collection==='all'?scope:collection
  document.querySelector('.discoverMain').dataset.collection=collection
  document.querySelector('.discoverMain').dataset.scope=scope
  filterVisibility()
  platformLabel.textContent=platformNames[scope]
  $('discoverTitle').textContent=modes[mode][0]
  $('discoverInfo').textContent=mode==='twitch'?'Selected '+data.asOf+' snapshot; not live rankings.':modes[mode][1]
  $('discoverCount').textContent=items.length.toLocaleString()+(items.length===1?' game':' games')
  $('watchlistCount').textContent=saved.size?(saved.size>99?'99+':String(saved.size)):''
  $('discoverCards').className='discoverCards is-'+layout
  $('discoverCards').dataset.sort=sort.value
  $('discoverCards').dataset.metric=['players','growth','rating'].includes(order)?'steam':order==='posts'?'posts':'none'
  $('discoverCards').innerHTML=items.slice(0,limit).map(g=>card(g,saved)).join('')
  hideBrokenImages($('discoverCards'))
  $('discoverEmpty').hidden=items.length!==0
  $('discoverMore').hidden=items.length<=limit
  $('discoverMore').textContent='Show more games · '+Math.min(items.length,limit)+' of '+items.length
  $('clearDiscoverSearch').hidden=!raw
  $('resetDiscoverFilters').hidden=!raw&&collection==='all'&&!genre.value&&!price.value&&sort.value==='featured'&&mobilePlatform==='all'&&consolePlatform==='all'&&gameBoyPlatform==='all'&&tcgFormat==='all'
  select.value=collection
  document.querySelectorAll('[data-discover-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.discoverView===layout)))
  document.querySelectorAll('[data-discover-mode]').forEach(b=>{
   const m=b.dataset.discoverMode,active=scopes.includes(m)?m===scope:m===collection
   if(b.tagName==='A'){if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
   else b.setAttribute('aria-pressed',String(active))
  })
  $('mobilePlatformFilters').hidden=scope!=='mobile'
  $('consolePlatformFilters').hidden=scope!=='console'
  $('gameBoyPlatformFilters').hidden=scope!=='gameboy'
  $('tcgFormatFilters').hidden=scope!=='tcg'
  document.querySelectorAll('[data-gameboy-platform]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gameboyPlatform===gameBoyPlatform)))
  document.querySelectorAll('[data-tcg-format]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tcgFormat===tcgFormat)))
  document.querySelectorAll('[data-console-platform]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.consolePlatform===consolePlatform)))
  document.querySelectorAll('[data-mobile-platform]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mobilePlatform===mobilePlatform)))
  if(updateUrl)saveUrl()
  ratingController?.refresh()
 }
 function choose(next){
  if(scopes.includes(next)){
   if(categoryPage&&next!==categoryPage){location.href=next==='all'?'/discover':'/discover?category='+encodeURIComponent(next);return}
   picker.open=false;picker.querySelector('summary').focus({preventScroll:true})
   scope=next;collection='all';mobilePlatform='all';consolePlatform='all';gameBoyPlatform='all';tcgFormat='all'
  }else{
   if(next==='saved'){
    if(categoryPage){location.href='/discover?collection=saved';return}
    if(collection==='saved')collection='all'
    else{scope='all';collection='saved';query.value='';genre.value='';price.value='';sort.value='featured';mobilePlatform='all';consolePlatform='all';gameBoyPlatform='all';tcgFormat='all'}
   }else collection=next
  }
  limit=24;render()
 }
 function resetFilters(){query.value='';genre.value='';price.value='';sort.value='featured';collection='all';mobilePlatform='all';consolePlatform='all';gameBoyPlatform='all';tcgFormat='all';limit=24;render()}
 query.addEventListener('input',()=>{limit=24;render()})
 $('clearDiscoverSearch').onclick=()=>{query.value='';limit=24;render();query.focus()}
 $('resetDiscoverFilters').onclick=resetFilters
 $('resetDiscoverEmpty').onclick=resetFilters
 $('discoverMore').onclick=()=>{limit+=24;render()}
 select.onchange=()=>{collection=select.value;limit=24;render()}
 for(const field of [genre,price,sort])field.onchange=()=>{limit=24;render()}
 document.querySelectorAll('[data-discover-view]').forEach(b=>b.onclick=()=>{layout=b.dataset.discoverView;try{localStorage.setItem('aempy-directory-view',layout)}catch{}render()})
 $('discoverCards').addEventListener('click',e=>{
  const button=e.target.closest('[data-discover-save]')
  if(!button)return
  const id=button.dataset.discoverSave,saved=savedIds()
  if(!data.games.some(g=>String(g.id)===id))return
  if(saved.has(id))saved.delete(id);else saved.add(id)
  try{localStorage.setItem('aempy-watch',JSON.stringify([...saved].map(v=>/^\d+$/.test(v)?Number(v):v)))}catch{return}
  window.dispatchEvent(new Event('aempy-discover-watch-updated'))
  render();$('discoverCards').querySelector('[data-discover-save="'+CSS.escape(id)+'"]')?.focus({preventScroll:true})
 })
 window.addEventListener('aempy-watch-updated',()=>render())
 window.addEventListener('storage',e=>{if(e.key==='aempy-watch')render()})
 document.querySelectorAll('button[data-discover-mode]').forEach(b=>b.onclick=()=>choose(b.dataset.discoverMode))
 document.querySelectorAll('[data-mobile-platform]').forEach(b=>b.onclick=()=>{mobilePlatform=b.dataset.mobilePlatform;limit=24;render()})
 document.querySelectorAll('[data-console-platform]').forEach(b=>b.onclick=()=>{consolePlatform=b.dataset.consolePlatform;limit=24;render()})
 document.querySelectorAll('[data-gameboy-platform]').forEach(b=>b.onclick=()=>{gameBoyPlatform=b.dataset.gameboyPlatform;limit=24;render()})
 document.querySelectorAll('[data-tcg-format]').forEach(b=>b.onclick=()=>{tcgFormat=b.dataset.tcgFormat;limit=24;render()})
 // Load the full chart history, secondary prices/votes and chart code only on demand.
 let chartPromise
 function loadCharts(){
  if(chartPromise)return chartPromise
  const status=$('chartLoadStatus')
  status.textContent='Loading detailed Steam data…';status.hidden=false
  chartPromise=(async()=>{
   const response=await fetch('/games/steam-snapshot.json');if(!response.ok)throw Error()
   const snapshot=await response.json();if(!Array.isArray(snapshot.games))throw Error()
   const seed=document.createElement('script');seed.id='snapshot';seed.type='application/json';seed.textContent=JSON.stringify(snapshot);document.body.append(seed)
   await new Promise((resolve,reject)=>{const js=document.createElement('script');js.src='/gallery/games.js';js.onload=resolve;js.onerror=()=>{js.remove();reject(Error())};document.body.append(js)})
   status.hidden=true
  })().catch(()=>{document.getElementById('snapshot')?.remove();chartPromise=undefined;status.textContent='Steam charts are unavailable. Close and reopen to retry.'})
  return chartPromise
 }
 const details=$('steamTools')
 function charts(){if(!details)return;details.open=true;details.scrollIntoView({block:'start'});loadCharts().then(()=>$('query')?.focus({preventScroll:true}))}
 $('openCharts')?.addEventListener('click',charts)
 if(details)details.addEventListener('toggle',()=>{if(details.open)loadCharts()})
 if(!categoryPage&&params.get('view')==='charts')requestAnimationFrame(charts)
 $('allAI')?.addEventListener('click',function(){const list=$('aiGames'),on=list.classList.toggle('expanded');this.setAttribute('aria-expanded',String(on));this.textContent=on?'Show less':'View all '+list.childElementCount})
 window.setupPostNavigation?.(()=>{query.scrollIntoView({block:'center'});query.focus({preventScroll:true})})
 document.querySelector('.postBottomNav a[href="/discover"]')?.setAttribute('aria-current','page')
 document.querySelector('header nav a[href="/discover"]')?.setAttribute('aria-current','page')
 render(false)
 ratingController=window.setupDirectoryRatings?.({endpoint:'/games/ratings'})
})()
