;(()=>{
 const $=id=>document.getElementById(id)
 const data=JSON.parse($('discoverSnapshot').textContent)
 const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 const normalize=v=>String(v).normalize('NFKD').replace(/[®™]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 const modes={
  all:['Explore games','Steam, independent launchers and console games.'],
  twitch:['Popular on Twitch','Selected game categories from the Dec 27, 2026 30-day viewership snapshot. Not live rankings.'],
  mmorpg:['MMORPGs','Online worlds, guilds, raids and long-term progression.'],
  indie:['Indie games','Explore independently developed games.'],
  free:['Free to play','Games listed as free to start; optional purchases may apply.'],
  saved:['Your watchlist','Games saved in this browser.']
 }
 const savedIds=()=>{try{return new Set(JSON.parse(localStorage.getItem('aempy-watch')||'[]').map(String))}catch{return new Set()}}
 let mode='all',limit=24
 const params=new URLSearchParams(location.search)
 if(Object.hasOwn(modes,params.get('category')))mode=params.get('category')
 $('discoverQuery').value=params.get('q')||''
 function tile(g,saved){
  const on=saved.has(String(g.id)),platform=g.steam?'Steam':'Other platforms'
  return '<div class="discoverTile"><a class="discoverGameLink" href="/game/'+esc(g.id)+'"><div class="discoverArt'+(g.portrait?' portrait':'')+'">'+(g.art?'<img src="'+esc(g.art)+'" alt="" loading="lazy"><span hidden>'+esc(g.name)+'</span>':'<span>'+esc(g.name)+'</span>')+'</div><strong>'+esc(g.name)+'</strong></a><button type="button" class="discoverStar" data-discover-save="'+esc(g.id)+'" aria-label="'+(on?'Remove ':'Save ')+esc(g.name)+(on?' from watchlist':'')+'" aria-pressed="'+on+'">'+(on?'★':'☆')+'</button><div class="discoverMeta">'+esc(g.genre)+' · '+platform+'</div></div>'
 }
 function render(){
  const q=normalize($('discoverQuery').value),saved=savedIds()
  const items=data.games.filter(g=>{
   if(q&&!normalize([g.name,g.dev||'',...g.genres,...g.aliases].join(' ')).includes(q))return false
   return {all:true,twitch:g.top,mmorpg:g.genre==='MMORPG',indie:g.genres.includes('Indie'),free:g.free===true,saved:saved.has(String(g.id))}[mode]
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
  document.querySelectorAll('[data-discover-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.discoverMode===mode)))
 }
 function choose(next){mode=next;limit=24;render()}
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
 document.querySelectorAll('[data-discover-mode]').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.discoverMode)))
 function charts(){ $('steamTools').open=true;$('steamTools').scrollIntoView({block:'start'});$('query').focus({preventScroll:true}) }
 $('openCharts').addEventListener('click',charts)
 if(params.get('view')==='charts')charts()
 window.setupPostNavigation?.(()=>$('discoverQuery').focus())
 document.querySelector('.postBottomNav a[href="/games"]')?.setAttribute('aria-current','page')
 document.querySelector('header nav a[href="/games"]')?.setAttribute('aria-current','page')
 if(params.get('view')==='charts')requestAnimationFrame(charts)
 render()
})()
