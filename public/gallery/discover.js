;(()=>{
 const $=id=>document.getElementById(id)
 const data=JSON.parse($('discoverSnapshot').textContent)
 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 const normalize=v=>String(v||'').normalize('NFKD').replace(/[®™]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 const modes={
  all:['All games','Explore gameplay and community posts.'],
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
  community:['Community listings','Games suggested and reviewed for the directory.']
 }
 const scopes=['all','pc','mobile','console','crypto','gameboy','tcg']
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
 const query=$('discoverQuery'),suggestionList=$('discoverSuggestions'),suggestionStatus=$('discoverSuggestionStatus'),genre=$('discoverGenre'),price=$('discoverPrice'),sort=$('discoverSort'),select=$('discoverCollection')
 query.value=(params.get('q')||'').slice(0,160)
 genre.value=params.get('genre')||'';if(!genre.value)genre.value=''
 price.value=params.get('price')||'';if(!price.value)price.value=''
 sort.value=params.get('sort')||'featured';if(!sort.value)sort.value='featured'
 try{layout=localStorage.getItem('aempy-directory-view')==='grid'?'grid':'list'}catch{}
 if(params.get('layout')==='grid'||params.get('layout')==='list')layout=params.get('layout')
 const picker=$('discoverPlatformPicker'),platformLabel=$('discoverPlatformLabel'),searchPanel=$('discoverSearchPanel'),headerSearch=document.querySelector('header .search')
 const platformNames={all:'All platforms',pc:'PC',mobile:'Mobile',console:'Console',crypto:'Crypto',gameboy:'Game Boy',tcg:'TCG'}
 function setSearch(open,focus=true){
  if(!open)hideSuggestions()
  searchPanel.hidden=!open;picker.open=false;document.querySelector('.discoverSponsored').hidden=open
  headerSearch?.setAttribute('aria-expanded',String(open))
  if(open&&focus){searchPanel.scrollIntoView({block:'start'});query.focus({preventScroll:true})}
  if(!open&&focus)headerSearch?.focus({preventScroll:true})
 }
 function closeFilters(){setSearch(false)}
 $('closeDiscoverFilters').onclick=closeFilters
 $('dismissDiscoverSearch').onclick=closeFilters
 document.addEventListener('click',event=>{if(picker.open&&!picker.contains(event.target))picker.open=false})
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||searchPanel.hidden||event.defaultPrevented)return
  if(!suggestionList.hidden){hideSuggestions();return}
  if(picker.open){picker.open=false;picker.querySelector('summary').focus({preventScroll:true})}
  else closeFilters()
 })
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
 function ratingCard(g){return '<div class="gameRating" data-rating-id="'+esc(g.id)+'" data-rating-name="'+esc(g.name)+'" data-rating-compact="true" hidden></div>'}
 function card(g){
  const frames=g.frames||[]
  const slides=frames.map(f=>'<a class="discoverGameSlide'+(f.portrait?' portrait':f.label==='Game artwork'?' artwork':'')+'" href="/game/'+esc(g.id)+'"><img src="'+esc(f.url)+'" alt="'+esc(g.name+' '+f.label.toLowerCase())+'" loading="lazy" decoding="async"><small>'+esc(f.label)+'</small></a>')
  if(!slides.length)slides.push('<a class="discoverGameSlide noArt" href="/game/'+esc(g.id)+'"><strong>'+esc(g.name)+'</strong><small>Artwork not available</small></a>')
  const sample='<button type="button" class="discoverGameSlide discoverSampleSlide" data-sample-title="'+esc(g.name+' · sample video')+'" data-sample-kind="video" data-sample-images="'+esc(JSON.stringify(frames.map(f=>f.url)))+'" aria-label="'+esc('Play sample video for '+g.name)+'">'+(frames[0]?'<img src="'+esc(frames[0].url)+'" alt="" loading="lazy" decoding="async">':'<strong>'+esc(g.name)+'</strong>')+'<span class="samplePlay" aria-hidden="true"></span><small>Sample video · '+(frames.length?'Image preview':'Layout example')+'</small></button>'
  const rail='<div class="discoverGameRailWrap"><div class="discoverGameRail" tabindex="0" role="region" aria-label="'+esc(g.name+' image and video carousel')+'">'+slides.slice(0,1).join('')+sample+slides.slice(1).join('')+'</div><div class="discoverGameRailNav"><button type="button" data-rail-dir="-1" aria-label="Previous preview">‹</button><button type="button" data-rail-dir="1" aria-label="Next preview">›</button></div></div>'

  const facts=(g.decision?.facts||[]).filter(f=>['steam','review','posts'].includes(f.kind)),initials=g.name.split(/\s+/).slice(0,3).map(s=>s[0]).join('').toUpperCase()
  const img='<span class="discoverArt'+(g.portrait?' portrait':'')+'"><span class="artFallback" aria-hidden="true">'+esc(initials)+'</span>'+(g.art?'<img src="'+esc(g.art)+'" alt="" loading="lazy" decoding="async">':'')+'</span>'
  const info=facts.map(f=>'<span class="discoverInlineFact discoverFact-'+esc(f.kind)+(f.kind==='steam'?' discoverSteam':f.kind==='posts'?' discoverPosts has-posts':'')+(f.tone?' '+esc(f.tone):'')+'"><strong'+(f.title?' title="'+esc(f.title)+'"':'')+'>'+esc(f.value)+'</strong> <small>'+esc(f.kind==='steam'?'Steam players (sample)':f.label)+'</small></span>').join('')
  const previews=(g.previews||[]).map(p=>'<a class="discoverPostPreview" href="'+esc(p.href)+'"><span class="discoverPostMedia '+esc(p.kind)+'">'+(p.image?'<img src="'+esc(p.image)+'" alt="" loading="lazy" decoding="async">':'')+'<span class="discoverPostFormat">'+(p.kind==='article'?'Article':p.kind==='short'?'Short':'<span class="discoverVideoPlay" aria-hidden="true"></span>')+'</span></span><strong>'+esc(p.title)+'</strong><small>'+esc(p.creator)+(p.community?'':' · Featured')+'</small></a>').join('')
  return '<div class="discoverTile discoverContentRow'+(previews?' has-content':'')+'">'+rail+'<div class="discoverGameHeader"><a class="discoverGameLink" href="/game/'+esc(g.id)+'"><div class="discoverIdentity">'+img+'<div class="discoverGameText"><strong>'+esc(g.name)+'</strong><span class="discoverMeta">'+esc(g.genre)+'</span>'+(info?'<div class="discoverInlineFacts">'+info+'</div>':'')+'</div><span class="discoverGameArrow" aria-hidden="true">›</span></div></a>'+ratingCard(g)+'</div>'+(previews?'<div class="discoverContentShelf" aria-label="'+esc(g.name)+' posts">'+previews+'</div>':'')+'</div>'
 }
 document.getElementById('discoverCards').addEventListener('click',e=>{
  const button=e.target.closest('[data-rail-dir]');if(!button)return
  const rail=button.closest('.discoverGameRailWrap').querySelector('.discoverGameRail'),card=rail.firstElementChild
  rail.scrollBy({left:Number(button.dataset.railDir)*(card.getBoundingClientRect().width+10),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
 })
 function hideBrokenImages(root){
  for(const img of root.querySelectorAll('img')){const fallback=()=>img.hidden=true;img.addEventListener('error',fallback,{once:true});if(img.complete&&!img.naturalWidth)fallback()}
 }
 function scopeMatch(g){
  return {all:true,pc:g.pc,mobile:g.mobile,console:isConsole(g),crypto:g.blockchain,gameboy:g.gameBoy,tcg:g.tcg}[scope]
 }
 function matchesFilters(g){
   if(!scopeMatch(g))return false
   if(scope==='mobile'&&mobilePlatform!=='all'&&!g.platforms.includes(mobilePlatform==='ios'?'iOS':'Android'))return false
   if(scope==='console'&&consolePlatform!=='all'&&!g.platforms.some(p=>consoleFamily(p)===consolePlatform))return false
   if(scope==='gameboy'&&gameBoyPlatform!=='all'&&!g.platforms.includes(handhelds[gameBoyPlatform]))return false
   if(scope==='tcg'&&tcgFormat!=='all'&&(tcgFormat==='tabletop')!==g.tabletop)return false
   if(genre.value&&g.genre!==genre.value&&!g.genres.includes(genre.value))return false
   if(price.value==='free'&&g.free!==true||price.value==='paid'&&g.free!==false||price.value==='unknown'&&g.free!==null)return false
   return {all:true,twitch:g.top,steam:!!g.steamSample&&g.steamSample.players>0,content:g.postCount>0,mmorpg:g.genre==='MMORPG',indie:g.genres.includes('Indie'),free:g.free===true,community:g.community}[collection]
 }
 function matchesText(g,q,terms){
   const hay=[g.name,g.dev||'',...g.genres,...g.aliases,...g.platforms,...g.devices,...g.tags,...(g.blockchain?['crypto','blockchain','web3','nft']:[]),...(g.gameBoy?['Gameboy','retro','handheld',...(g.platforms.includes('Game Boy Advance')?['GBA']:g.platforms.includes('Game Boy Color')?['GBC']:['GB'])]:[]),...(g.tcg?['TCG','trading card game','collectible cards']:[])].map(normalize)
   return !q||hay.some(field=>field.includes(q))||terms.every(t=>hay.some(field=>field.includes(t)))
 }
 let suggestions=[],activeSuggestion=-1,pointerInFlight=false
 function hideSuggestions(){
  suggestions=[];activeSuggestion=-1;suggestionList.hidden=true;suggestionList.replaceChildren()
  query.setAttribute('aria-expanded','false');query.removeAttribute('aria-activedescendant');suggestionStatus.textContent=''
 }
 function editDistance(a,b){
  if(Math.abs(a.length-b.length)>2)return 3
  let row=Array.from({length:b.length+1},(_,i)=>i)
  for(let i=0;i<a.length;i++){
   const next=[i+1]
   for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+Number(a[i]!==b[j])))
   row=next
  }
  return row[b.length]
 }
 function titleScore(g,q,terms){
  const name=normalize(g.name),aliases=(g.aliases||[]).map(normalize),words=g.name.split(/[^\p{L}\p{N}]+/u).map(normalize).filter(Boolean)
  if(name===q)return 100
  if(aliases.includes(q))return 98
  if(name.startsWith(q))return 90
  if(aliases.some(a=>a.startsWith(q)))return 82
  if(words.some(w=>w.startsWith(q)))return 76
  if(q.length<2)return 0
  if(name.includes(q))return 70
  if(aliases.some(a=>a.includes(q)))return 65
  if(terms.length>1&&terms.every(t=>name.includes(t)||aliases.some(a=>a.includes(t))))return 60
  // Small typo recovery in suggestions only; the result list still reflects the typed query.
  if(q.length>=4&&q.length<=32&&terms.length===1){
   const distance=Math.min(...[name,...words,...aliases].filter(x=>x.length>=4).map(x=>editDistance(q,x)))
   if(distance<=(q.length>=7?2:1))return 40-distance
  }
  return 0
 }
 function showSuggestions(){
  if(searchPanel.hidden)return hideSuggestions()
  const raw=query.value.trim(),q=normalize(raw),terms=raw.split(/\s+/).map(normalize).filter(Boolean)
  if(!q)return hideSuggestions()
  const eligible=data.games.filter(matchesFilters)
  const titles=eligible.map((g,index)=>({g,index,score:titleScore(g,q,terms)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.index-b.index)
  const genreValues=new Set([...genre.options].map(o=>o.value).filter(Boolean)),facets=new Map()
  for(const g of eligible){
   for(const [kind,values] of [['genre',[g.genre,...g.genres]],['studio',[g.dev]]]){
    for(const value of values){
     if(typeof value!=='string'||!value.trim()||kind==='genre'&&!genreValues.has(value))continue
     const n=normalize(value);if(!n||!(n.startsWith(q)||q.length>=2&&n.includes(q)))continue
     const key=kind+':'+n,score=n===q?100:n.startsWith(q)?80:60
     if(!facets.has(key))facets.set(key,{kind,label:value,score})
    }
   }
  }
  const groups=[...facets.values()].sort((a,b)=>b.score-a.score||a.label.localeCompare(b.label)).slice(0,2)
  const relevant=titles.some(x=>x.score>=60)?titles.filter(x=>x.score>=60):groups.length?[]:titles
  const games=relevant.slice(0,groups.length?5:7).map(({g})=>({kind:'game',label:g.name,game:g}))
  // Exact genre/studio suggestions should be easily reachable even for broad searches.
  suggestions=[...groups.filter(x=>x.score===100),...games,...groups.filter(x=>x.score!==100)].slice(0,7)
  activeSuggestion=-1;query.removeAttribute('aria-activedescendant')
  if(!suggestions.length)return hideSuggestions()
  suggestionList.replaceChildren()
  suggestions.forEach((item,index)=>{
   const row=document.createElement('div');row.className='discoverSuggestion';row.id='discoverSuggestion-'+index;row.dataset.suggestionIndex=String(index);row.setAttribute('role','option');row.setAttribute('aria-selected','false')
   const mark=document.createElement('span');mark.className='discoverSuggestionIcon';mark.setAttribute('aria-hidden','true');mark.textContent=item.kind==='game'?'▸':'⌕'
   const text=document.createElement('span');text.className='discoverSuggestionText'
   const title=document.createElement('strong');title.textContent=item.label
   const detail=document.createElement('small');detail.textContent=item.kind==='game'?[item.game.genre,item.game.dev].filter(Boolean).join(' · ')||'Game':item.kind==='genre'?'Genre · Filter games':'Studio · Search games'
   text.append(title,detail)
   const arrow=document.createElement('span');arrow.className='discoverSuggestionArrow';arrow.setAttribute('aria-hidden','true');arrow.textContent=item.kind==='game'?'→':'↵'
   row.append(mark,text,arrow);suggestionList.append(row)
  })
  suggestionList.hidden=false;query.setAttribute('aria-expanded','true');suggestionStatus.textContent=suggestions.length+' suggestions available.'
 }
 function highlightSuggestion(index){
  if(!suggestions.length)return
  activeSuggestion=(index+suggestions.length)%suggestions.length
  for(const row of suggestionList.children)row.setAttribute('aria-selected',String(Number(row.dataset.suggestionIndex)===activeSuggestion))
  const row=suggestionList.children[activeSuggestion];query.setAttribute('aria-activedescendant',row.id)
  const top=row.offsetTop,bottom=top+row.offsetHeight
  if(top<suggestionList.scrollTop)suggestionList.scrollTop=top
  else if(bottom>suggestionList.scrollTop+suggestionList.clientHeight)suggestionList.scrollTop=bottom-suggestionList.clientHeight
 }
 function pickSuggestion(index){
  const item=suggestions[index];if(!item)return
  hideSuggestions()
  if(item.kind==='game'){location.assign('/game/'+encodeURIComponent(String(item.game.id)));return}
  if(item.kind==='genre'){genre.value=item.label;query.value=''}else query.value=item.label
  limit=24;render();setSearch(false,false)
  const title=$('discoverTitle');title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'start'})
 }
 suggestionList.addEventListener('mousedown',e=>e.preventDefault())
 suggestionList.addEventListener('click',e=>{const row=e.target.closest('[data-suggestion-index]');if(row)pickSuggestion(Number(row.dataset.suggestionIndex))})
 query.addEventListener('focus',showSuggestions)
 const dismissWhenBlurred=()=>setTimeout(()=>{if(!pointerInFlight&&document.activeElement!==query)hideSuggestions()},180)
 query.addEventListener('blur',dismissWhenBlurred)
 document.addEventListener('pointerdown',()=>{pointerInFlight=!suggestionList.hidden},true)
 for(const event of ['pointerup','pointercancel'])document.addEventListener(event,()=>{pointerInFlight=false;dismissWhenBlurred()},true)
 // Dismiss after the click, not pointerdown: the inline list must not move a
 // filter button out from under the user's finger before its click arrives.
 document.addEventListener('click',e=>{if(!suggestionList.hidden&&!suggestionList.contains(e.target)&&!e.target.closest('.discoverSearch'))hideSuggestions()})
 query.addEventListener('keydown',e=>{
  if(e.isComposing)return
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   if(suggestionList.hidden)showSuggestions()
   if(!suggestions.length)return
   e.preventDefault();highlightSuggestion(activeSuggestion<0?(e.key==='ArrowDown'?0:suggestions.length-1):activeSuggestion+(e.key==='ArrowDown'?1:-1))
  }else if(e.key==='Enter'){
   e.preventDefault();if(activeSuggestion>=0&&!suggestionList.hidden)pickSuggestion(activeSuggestion);else hideSuggestions()
  }else if(e.key==='Escape'&&!suggestionList.hidden){
   e.preventDefault();e.stopPropagation();hideSuggestions()
  }else if(e.key==='Tab')hideSuggestions()
 })
 function render(updateUrl=true){
  hideSuggestions()
  const raw=query.value.trim(),q=normalize(raw),terms=raw.split(/\s+/).map(normalize).filter(Boolean)
  const items=data.games.filter(g=>matchesFilters(g)&&matchesText(g,q,terms))
  const order=sort.value==='featured'?collection==='steam'?'players':collection==='content'?'posts':'featured':sort.value
  const metric=g=>({posts:g.postCount,players:g.steamSample?.players,rating:g.steamRating}[order])
  const relevance=g=>!q?0:normalize(g.name)===q?4:g.aliases.includes(q)?3:normalize(g.name).startsWith(q)?2:normalize(g.name).includes(q)?1:0
  items.sort((a,b)=>{
   if(order==='featured'&&q&&relevance(a)!==relevance(b))return relevance(b)-relevance(a)
   if(order==='featured'&&scope==='tcg'&&!q&&a.tabletop!==b.tabletop&&!a.previews?.length&&!b.previews?.length)return Number(b.tabletop)-Number(a.tabletop)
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
  platformLabel.textContent=platformNames[scope]
  const refine=[raw?'Results for “'+raw+'”':'',genre.value,price.value?price.selectedOptions[0]?.textContent:'',sort.value!=='featured'?'Sorted by '+sort.selectedOptions[0]?.textContent:''].filter(Boolean)
  document.querySelector('.discoverMain').dataset.refined=String(refine.length>0)
  $('discoverTitle').textContent=raw?'Search results':modes[mode][0]
  $('discoverInfo').textContent=refine.length?refine.join(' · '):mode==='twitch'?'Selected '+data.asOf+' snapshot; not live rankings.':modes[mode][1]
  $('discoverCount').textContent=items.length.toLocaleString()+(items.length===1?' game':' games')
  $('discoverCards').className='discoverCards is-'+layout
  $('discoverCards').dataset.sort=sort.value
  $('discoverCards').dataset.metric=['players','rating'].includes(order)?'steam':order==='posts'?'posts':'none'
  $('discoverCards').innerHTML=items.slice(0,limit).map(card).join('')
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
  }else if(Object.hasOwn(modes,next))collection=next
  limit=24;render()
 }
 function resetFilters(){hideSuggestions();query.value='';genre.value='';price.value='';sort.value='featured';collection='all';mobilePlatform='all';consolePlatform='all';gameBoyPlatform='all';tcgFormat='all';limit=24;render()}
 query.addEventListener('input',e=>{if(e.isComposing)return;limit=24;render();showSuggestions()})
 query.addEventListener('compositionend',()=>{limit=24;render();showSuggestions()})
 $('clearDiscoverSearch').onclick=()=>{hideSuggestions();query.value='';limit=24;render();query.focus()}
 $('resetDiscoverFilters').onclick=resetFilters
 $('resetDiscoverEmpty').onclick=resetFilters
 $('discoverMore').onclick=()=>{limit+=24;render()}
 select.onchange=()=>{collection=select.value;limit=24;render()}
 for(const field of [genre,price,sort])field.onchange=()=>{limit=24;render()}
 document.querySelectorAll('[data-discover-view]').forEach(b=>b.onclick=()=>{layout=b.dataset.discoverView;try{localStorage.setItem('aempy-directory-view',layout)}catch{}render()})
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
 if(details)details.addEventListener('toggle',()=>{if(details.open)loadCharts()})
 if(!categoryPage&&params.get('view')==='charts')requestAnimationFrame(charts)
 const aiRail=$('aiFeatureRail'),aiNav=$('aiFeatureNav'),aiPrev=$('aiFeaturePrev'),aiNext=$('aiFeatureNext')
 if(aiRail&&aiNav&&aiPrev&&aiNext){
  function updateAiNav(){const max=Math.max(0,aiRail.scrollWidth-aiRail.clientWidth);aiNav.hidden=max<4;aiPrev.disabled=aiRail.scrollLeft<4;aiNext.disabled=aiRail.scrollLeft>=max-4}
  function moveAi(direction){const card=aiRail.firstElementChild;if(!card)return;const gap=parseFloat(getComputedStyle(aiRail).columnGap)||0;aiRail.scrollBy({left:direction*(card.getBoundingClientRect().width+gap),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
  aiPrev.onclick=()=>moveAi(-1);aiNext.onclick=()=>moveAi(1)
  aiRail.addEventListener('scroll',updateAiNav,{passive:true});window.addEventListener('resize',updateAiNav)
  if(typeof ResizeObserver==='function')new ResizeObserver(updateAiNav).observe(aiRail)
  for(const img of aiRail.querySelectorAll('img')){const hide=()=>img.hidden=true;img.addEventListener('error',hide,{once:true});if(img.complete&&!img.naturalWidth)hide()}
  requestAnimationFrame(updateAiNav)
 }
 window.setupPostNavigation?.(()=>setSearch(searchPanel.hidden))
 headerSearch?.setAttribute('aria-label','Search games');headerSearch?.setAttribute('aria-controls','discoverSearchPanel');headerSearch?.setAttribute('aria-expanded','false')
 document.querySelector('.postBottomNav a[href="/discover"]')?.setAttribute('aria-current','page')
 document.querySelector('header nav a[href="/discover"]')?.setAttribute('aria-current','page')
 render(false)
 ratingController=window.setupDirectoryRatings?.({endpoint:'/games/ratings',readOnly:true})
})()
