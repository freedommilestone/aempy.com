;(()=>{
 const $=id=>document.getElementById(id)
 const data=JSON.parse($('discoverSnapshot').textContent)
 const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 const normalize=v=>String(v).normalize('NFKD').replace(/[®™]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 const modes={
  all:['Explore games','Steam, console, mobile, blockchain and independent games.'],
  mobile:['Mobile games','Official mobile sources; US store links where verified. Availability varies by region.'],
  console:['Console games','Browse titles by console family. Check official sources for compatible models and editions.'],
  crypto:['Crypto games','Game listings only, not investment recommendations. Digital assets can lose value; Aempy payments stay in USD.'],
  twitch:['Popular on Twitch','Selected game categories from the dated 30-day viewership snapshot. Not live rankings.'],
  mmorpg:['MMORPGs','Online worlds, guilds, raids and long-term progression.'],
  indie:['Indie games','Explore independently developed games.'],
  free:['Free to play','Games listed as free to start; optional purchases may apply.'],
  community:['Community listings','Games suggested by players and developers and approved by Aempy.'],
  saved:['Your watchlist','Games saved in this browser.']
 }
 const savedIds=()=>{try{return new Set(JSON.parse(localStorage.getItem('aempy-watch')||'[]').map(String))}catch{return new Set()}}
 const isMobile=g=>!!(g.mobileStores||g.platforms?.some(p=>p==='iOS'||p==='Android'||p==='Mobile'))
 const consoleFamily=p=>p.startsWith('PlayStation')?'playstation':p.startsWith('Xbox')?'xbox':p==='Nintendo Switch 2'?'switch2':p.startsWith('Nintendo')?'switch':null
 const isConsole=g=>!!g.platforms?.some(consoleFamily)
 const categoryPage=['mobile','console','crypto'].find(cat=>location.pathname==='/games/'+cat)
 let mode=categoryPage||'all',limit=24,mobilePlatform='all',consolePlatform='all'
 const params=new URLSearchParams(location.search)
 if(!categoryPage&&Object.hasOwn(modes,params.get('category')))mode=params.get('category')
 if(['ios','android'].includes(params.get('platform')))mobilePlatform=params.get('platform')
 if(['playstation','xbox','switch','switch2'].includes(params.get('platform')))consolePlatform=params.get('platform')
 $('discoverQuery').value=params.get('q')||''
 function tile(g,saved){
  const on=saved.has(String(g.id)),platform=mode==='console'?[...new Set(g.platforms?.map(consoleFamily).filter(Boolean).map(p=>({playstation:'PlayStation',xbox:'Xbox',switch:'Switch',switch2:'Switch 2'}[p]))||[])].join(' / '):mode==='mobile'?'Mobile':g.blockchain?'Blockchain':g.community?'Community listing':isConsole(g)?'Console':isMobile(g)?'Mobile':g.steam?'Steam':'Other platforms'
  return '<div class="discoverTile"><a class="discoverGameLink" href="/game/'+esc(g.id)+'"><div class="discoverArt'+(g.portrait?' portrait':'')+'">'+(g.art?'<img src="'+esc(g.art)+'" alt="" loading="lazy"><span hidden>'+esc(g.name)+'</span>':'<span>'+esc(g.name)+'</span>')+'</div><strong>'+esc(g.name)+'</strong></a><button type="button" class="discoverStar" data-discover-save="'+esc(g.id)+'" aria-label="'+(on?'Remove ':'Save ')+esc(g.name)+(on?' from watchlist':'')+'" aria-pressed="'+on+'">'+(on?'★':'☆')+'</button><div class="discoverMeta">'+esc(g.genre)+' · '+esc(platform)+'</div></div>'
 }
 function render(){
  const q=normalize($('discoverQuery').value),saved=savedIds()
  const items=data.games.filter(g=>{
   if(q&&!normalize([g.name,g.dev||'',...g.genres,...g.aliases,...(g.platforms||[]),...(g.blockchain?['crypto','blockchain','web3','nft']:[])].join(' ')).includes(q))return false
   if(mode==='mobile'&&mobilePlatform!=='all'&&!g.platforms?.includes(mobilePlatform==='ios'?'iOS':'Android'))return false
   if(mode==='console'&&consolePlatform!=='all'&&!g.platforms?.some(p=>consoleFamily(p)===consolePlatform))return false
   return {all:true,mobile:isMobile(g),console:isConsole(g),crypto:g.blockchain===true,twitch:g.top,mmorpg:g.genre==='MMORPG',indie:g.genres.includes('Indie'),free:g.free===true,community:!!g.community,saved:saved.has(String(g.id))}[mode]
  })
  $('discoverTitle').textContent=modes[mode][0]
  $('discoverInfo').textContent=modes[mode][1]
  $('discoverCount').textContent=items.length.toLocaleString()+(items.length===1?' game':' games')
  $('discoverCards').innerHTML=items.slice(0,limit).map(g=>tile(g,saved)).join('')
  for(const img of $('discoverCards').querySelectorAll('img')){
   const fallback=()=>{img.hidden=true;img.nextElementSibling.hidden=false}
   img.addEventListener('error',fallback,{once:true})
   if(img.complete&&!img.naturalWidth)fallback()
  }
  $('discoverEmpty').hidden=items.length!==0
  $('discoverMore').hidden=items.length<=limit
  document.querySelectorAll('[data-discover-mode]').forEach(b=>{
   if(b.tagName==='A'){if(b.dataset.discoverMode===mode)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
   else b.setAttribute('aria-pressed',String(b.dataset.discoverMode===mode))
  })
  $('mobilePlatformFilters').hidden=mode!=='mobile'
  $('consolePlatformFilters').hidden=mode!=='console'
  document.querySelectorAll('[data-console-platform]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.consolePlatform===consolePlatform)))
  document.querySelectorAll('[data-mobile-platform]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mobilePlatform===mobilePlatform)))
 }
 function choose(next){if(categoryPage&&next!==categoryPage){location.href='/games?category='+encodeURIComponent(next);return}mode=next;limit=24;render()}
 $('discoverQuery').addEventListener('input',()=>{limit=24;render()})
 $('discoverMore').addEventListener('click',()=>{limit+=24;render()})
 $('discoverCards').addEventListener('click',e=>{
  const button=e.target.closest('[data-discover-save]')
  if(!button)return
  const id=button.dataset.discoverSave,g=data.games.find(x=>String(x.id)===id),saved=savedIds()
  if(!g)return
  if(saved.has(id))saved.delete(id);else saved.add(id)
  try{localStorage.setItem('aempy-watch',JSON.stringify([...saved].map(v=>/^\d+$/.test(v)?Number(v):v)))}catch{}
  window.dispatchEvent(new Event('aempy-discover-watch-updated'))
  render()
  $('discoverCards').querySelector('[data-discover-save="'+CSS.escape(id)+'"]')?.focus({preventScroll:true})
 })
 window.addEventListener('aempy-watch-updated',render)
 document.querySelectorAll('button[data-discover-mode]').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.discoverMode)))
 document.querySelectorAll('[data-mobile-platform]').forEach(b=>b.addEventListener('click',()=>{mobilePlatform=b.dataset.mobilePlatform;limit=24;const url=new URL(location.href);if(mobilePlatform==='all')url.searchParams.delete('platform');else url.searchParams.set('platform',mobilePlatform);history.replaceState(null,'',url.pathname+url.search);render()}))
 document.querySelectorAll('[data-console-platform]').forEach(b=>b.addEventListener('click',()=>{consolePlatform=b.dataset.consolePlatform;limit=24;const url=new URL(location.href);if(consolePlatform==='all')url.searchParams.delete('platform');else url.searchParams.set('platform',consolePlatform);history.replaceState(null,'',url.pathname+url.search);render()}))
 function charts(){ $('steamTools').open=true;$('steamTools').scrollIntoView({block:'start'});$('query').focus({preventScroll:true}) }
 $('openCharts').addEventListener('click',charts)
 if(!categoryPage&&params.get('view')==='charts')charts()
 window.setupPostNavigation?.(()=>$('discoverQuery').focus())
 document.querySelector('.postBottomNav a[href="/games"]')?.setAttribute('aria-current','page')
 document.querySelector('header nav a[href="/games"]')?.setAttribute('aria-current','page')
 if(!categoryPage&&params.get('view')==='charts')requestAnimationFrame(charts)
 render()
 if(categoryPage)document.querySelector('[data-discover-mode="'+categoryPage+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'})
})()
