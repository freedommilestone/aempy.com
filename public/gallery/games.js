(()=>{
const $=id=>document.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=n=>n.toLocaleString('en-US')
const date=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
const hour=3600000
const pct=n=>n==null?'—':'<span class="'+(n>=0?'pos':'neg')+'">'+(n>=0?'+':'')+n.toFixed(1)+'%</span>'
let data,mode='all',key='players',direction=-1,saved=new Set()
try{saved=new Set(JSON.parse(localStorage.getItem('aempy-watch')||'[]'))}catch{}
const snapshot=JSON.parse($('snapshot').textContent)
const asOf=new Date(snapshot.asOf)
$('asOf').textContent=asOf.toLocaleDateString('en-US',{dateStyle:'medium'})
const platforms={
 Steam:[],Windows:[],macOS:[],Linux:[],
 'PlayStation':[578080,1172470,236390,230410,413150,1086940,1245620,945360,391540,367520,105600,1145360,646570,264710,1794680,2379780,1817070,1551360,244210,253230,1091500,504230,255710,268910,238960,1151340,1364780,252490,588650,289070,1085660,1593500,1426210,632360,242760,359550,1659040,1084160,2195250,271590,553850,990080,1174180,291550,1055540,1942280,250760],
 Xbox:[578080,1172470,236390,230410,413150,1086940,1245620,945360,391540,367520,105600,1145360,646570,264710,1794680,2379780,1551360,244210,253230,1091500,504230,255710,268910,238960,1151340,1364780,252490,588650,1057090,289070,1085660,1426210,632360,359550,1659040,1084160,2195250,271590,553850,990080,1174180,291550,1055540,1942280,250760,620],
 Nintendo:[1172470,230410,413150,945360,391540,367520,105600,1145360,646570,264710,1794680,2379780,253230,504230,255710,268910,588650,1057090,289070,1426210,632360,990080,291550,1055540,1942280,250760,1102130,1291340,620,312520,250900,322330],
 Mobile:[413150,945360,105600,646570,1794680,2379780,322170,588650,289070,291550,1942280,1102130,1291340,960090,1046930,1966900,230410,264710],
 'Epic Games':[1145360,1091500,271590,1817070,1593500,990080,1174180,526870,945360,264710,504230,230410,1085660,1055540,1659040,227300,1151340,359550,381210,253230,442070],
 'itch.io':[1055540,504230],'Browser demo':[1291340]
}
for(const k of Object.keys(platforms))$('platform').add(new Option(k,k))
const tabs={
 all:['All games','players','overview','Browse the full catalog. Player counts are for Steam only.'],
 trend:['Trending','trend','charts','Games gaining players over the last 24 hours.'],
 breakout:['Breakouts','breakout','discovery','Growing games with fewer than 25,000 concurrent players.'],
 gem:['Hidden Gems','gem','discovery','At least 85% positive with 50–30,000 reviews.'],
 recent:['New Releases','released','store','Released within 90 days of the catalog snapshot.'],
 soon:['Upcoming','wish','store','Upcoming Steam releases, ordered by wishlist rank where available.'],
 top:['Top Rated','rating','reviews','Positive review share across games with at least 100 reviews.'],
 free:['Free to Play','players','overview','Free to start on Steam. In-game purchases may apply.'],
 deals:['Deals','discount','store','Discounts in the US Steam store. Confirm the final price on Steam.'],
 wish:['Most Wishlisted','wish','store','Steam Popular Upcoming wishlist order at the catalog snapshot. Ranks may skip titles.'],
 up:['Gainers','day','charts','Positive 24-hour change in player count.'],
 down:['Losers','day','charts','Negative 24-hour change in player count.'],
 community:['Community','votes','overview','Ranked by recommendations from Aempy visitors.'],
 saved:['☆ Watchlist','players','overview','Saved on this browser. Star a smaller game before a breakout to earn a badge.']
}
$('tabs').innerHTML=Object.entries(tabs).map(([id,[name]])=>'<button data-mode="'+id+'">'+name+(id==='saved'?' <span id="savedCount"></span>':'')+'</button>').join('')
function storage(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
const discoveries=storage('aempy-discoveries',{})
const visitor=storage('aempy-visitor',crypto.randomUUID())
save('aempy-visitor',visitor)
const voted=new Set(storage('aempy-voted',[]))
let votes=null,prices={},games=snapshot.games
const clamp=x=>Math.round(Math.max(0,Math.min(100,x)))
function metrics(game){
 const g={...game,...prices[game.id]}
 const [time,players]=g.history.at(-1)||[null,null]
 function change(hours){
  if(!time)return null
  const target=time-hours*hour
  const [t,n]=g.history.reduce((a,b)=>Math.abs(a[0]-target)<Math.abs(b[0]-target)?a:b)
  return n&&Math.abs(t-target)<hour*.75?(players/n-1)*100:null
 }
 const day=change(24)
 const peak=time?Math.max(...g.history.filter(([t])=>time-t<=24*hour).map(x=>x[1])):null
 const reviews=(g.positive+g.negative)||null
 const rating=reviews?Math.round(1000*g.positive/reviews)/10:null
 const trend=day!=null?clamp(50+day):null
 const breakout=trend!=null?clamp(trend*.75+25*Math.max(0,1-players/25000)):null
 const gem=reviews>=50?clamp(.75*rating+25*Math.max(0,1-reviews/30000)):null
 const score=trend!=null&&rating!=null?clamp(.65*rating+.35*trend):null
 const released=!g.upcoming&&Number.isFinite(Date.parse(g.release))?Date.parse(g.release):null
 const systems=Object.keys(platforms).filter(k=>k==='Steam'||g.os.includes(k==='macOS'?'mac':k.toLowerCase())||platforms[k].includes(g.id))
 const found=discoveries[g.id]
 if(found&&!found.badge&&time>found.time&&players>=Math.max(100,found.players*2)){
  found.badge=true
  save('aempy-discoveries',discoveries)
 }
 return {...g,time,players,day,hour:change(1),peak,reviews,rating,trend,breakout,gem,score,released,systems,badge:found?.badge,votes:votes?(votes[g.id]||0):null,low:g.low??g.price,updated:g.update?.[1],growth:g.recent&&reviews>g.recent?100*g.recent/(reviews-g.recent):null}
}
function chart(g,hours=24,large=false){
 const points=g.history.filter(([t])=>g.time-t<=hours*hour)
 const values=points.map(x=>x[1]),low=Math.min(...values),high=Math.max(...values)
 const width=large?480:130,height=large?126:38
 const coords=points.map(([t,n])=>[(width*(1-(g.time-t)/(hours*hour))).toFixed(1),(height-3-(height-6)*(n-low)/(high-low||1)).toFixed(1)])
 return '<svg class="trend '+(values.at(-1)>=values[0]?'pos':'neg')+'" viewBox="0 0 '+width+' '+height+'" preserveAspectRatio="none" role="img" aria-label="Player counts from '+low+' to '+high+'"><polygon fill="currentColor" opacity=".09" stroke="none" points="0,'+height+' '+coords.join(' ')+' '+width+','+height+'"/><polyline stroke-width="'+(large?2:1.4)+'" points="'+coords.join(' ')+'"/></svg>'
}
function star(g){
 return '<button class="star" data-save="'+g.id+'" aria-label="Watch '+esc(g.name)+'" aria-pressed="'+saved.has(g.id)+'">'+(saved.has(g.id)?'★':'☆')+'</button>'
}
function image(g){
 return '<img alt="" loading="lazy" src="/gallery/games/'+g.id+'.jpg">'
}
const money=n=>n==null?'—':n===0?'Free':'$'+(n/100).toFixed(2)
const when=n=>new Date(n*1000).toLocaleDateString('en-US',{dateStyle:'medium'})
const duration=n=>n>0?(n/60).toFixed(1)+'h':'—'
const columns={score:'Aempy',players:'Players',hour:'1h',day:'24h',peak:'24h peak',chart:'24h trend',rating:'Positive',reviews:'Reviews',recent:'New · 30d',recentRating:'30d positive',growth:'Est. growth',price:'US price',discount:'Discount',low:'Tracked low',released:'Release',wish:'Wishlist',trend:'Trending',gem:'Gem',breakout:'Breakout',votes:'Votes',minutes:'Median',updated:'Update news'}
const views={
 overview:['score','players','day','rating','price','votes','chart'],
 charts:['players','hour','day','peak','trend','chart'],
 discovery:['score','trend','breakout','gem','players','rating','reviews'],
 reviews:['rating','reviews','recent','recentRating','growth','minutes'],
 store:['released','price','discount','low','wish','updated']
}
function value(g,k){
 if(k==='chart')return g.history.length>1?chart(g):'—'
 if(k==='released')return esc(g.release||'TBA')
 if(k==='price')return money(g.price)+(g.discount?' <span class="sale">−'+g.discount+'%</span>':'')
 const n=g[k]
 if(n==null)return '—'
 if(['hour','day','growth'].includes(k))return pct(n)
 if(['rating','recentRating','discount'].includes(k))return n+'%'
 if(k==='score')return '<span class="score">'+n+'</span>'
 if(k==='wish')return '#'+n
 if(k==='low')return money(n)
 if(k==='minutes')return duration(n)
 if(k==='updated')return when(n)
 return fmt(n)
}
function matches(g){
 const q=$('query').value.trim().toLowerCase()
 if(q&&![g.name,g.dev,...g.genres,...(g.tags||[])].join(' ').toLowerCase().includes(q))return false
 if($('genre').value&&!g.genres.includes($('genre').value))return false
 if($('price').value==='paid'&&!(g.price>0))return false
 if($('price').value==='free'&&!g.free)return false
 if($('platform').value&&!g.systems.includes($('platform').value))return false
 if(!({'':true,solo:g.modes.includes('Single-player'),multi:g.modes.some(m=>/multi|co-op|pvp/i.test(m)),demo:g.demo,short:g.minutes>0&&g.minutes<600,trailer:g.trailer,badge:g.badge})[$('play').value])return false
 return {all:true,saved:saved.has(g.id),up:g.day>0,down:g.day<0,trend:g.day>0,breakout:g.players<25000&&g.day>0,gem:g.rating>=85&&g.reviews>=50&&g.reviews<=30000,recent:g.released&&g.released<=asOf&&asOf-g.released<90*24*hour,soon:g.upcoming,top:g.reviews>=100,free:g.free&&!g.upcoming,deals:g.discount>0,wish:g.wish,community:true}[mode]
}
function render(){
 const list=data.filter(matches)
 list.sort((a,b)=>a[key]==null?Number(b[key]!=null):b[key]==null?-1:direction*(key==='name'?a.name.localeCompare(b.name):a[key]-b[key]))
 const keys=views[$('view').value]
 $('context').textContent=tabs[mode][3]+(mode==='community'&&!votes?' Vote totals are unavailable.':'')
 $('columns').innerHTML='<tr><th>☆</th><th>#</th><th><button data-key="name">Game</button></th>'+keys.map(k=>'<th>'+(k==='chart'?columns[k]:'<button data-key="'+k+'">'+columns[k]+'</button>')+'</th>').join('')+'</tr>'
 $('rows').innerHTML=list.map((g,i)=>'<tr data-game="'+g.id+'"><td>'+star(g)+'</td><td>'+(i+1)+'</td><td><button class="game">'+image(g)+'<div>'+esc(g.name)+(g.badge?' ✦':'')+'<small>'+esc(g.genres.filter(x=>x!=='Free To Play').slice(0,2).join(' · '))+'</small></div></button></td>'+keys.map(k=>'<td>'+value(g,k)+'</td>').join('')+'</tr>').join('')
 $('total').textContent=list.length+' of '+data.length+' games'
 $('empty').hidden=list.length!==0
 $('empty').firstChild.textContent=mode==='saved'&&!data.filter(g=>saved.has(g.id)).length?'Star a game to add it to your watchlist. ':'No matching games. '
 $('savedCount').textContent=data.filter(g=>saved.has(g.id)).length
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
 document.querySelectorAll('[data-key]').forEach(b=>b.parentElement.setAttribute('aria-sort',b.dataset.key!==key?'none':direction===1?'ascending':'descending'))
}
function load(games){
 data=games.map(metrics)
 const most=key=>data.filter(g=>g[key]!=null&&g.players>=100).sort((a,b)=>b[key]-a[key])[0]
 const leaders=[most('players'),most('day'),data.filter(g=>g.players>=100&&g.day!=null).sort((a,b)=>a.day-b.day)[0]]
 $('leaders').innerHTML=leaders.map((g,i)=>g?'<button title="'+esc(g.name)+'" data-game="'+g.id+'">'+image(g)+'<div><small>'+['MOST PLAYED','TOP GAINER · 24H','BIGGEST DROP · 24H'][i]+'</small><strong>'+esc(g.name)+'</strong>'+(i?pct(g.day):fmt(g.players)+' players')+'</div></button>':'').join('')
 $('stamp').textContent='Steam · Latest sample '+date(Math.max(...data.map(g=>g.time)))
 render()
}
let player
function stop(){
 player?.destroy()
 player=null
 const video=panel.querySelector('video')
 if(video){video.onerror=null;video.pause();video.removeAttribute('src');video.load()}
}
panel.addEventListener('close',stop)
function videoPlayer(g){
 const video=$('video')
 video.hidden=false
 $('photos').hidden=true
 const fail=()=>{if(video.isConnected)$('videoStatus').textContent='Preview unavailable here. Use the Steam link below for the trailer.'}
 video.onerror=fail
 if(video.canPlayType('application/vnd.apple.mpegurl'))video.src=g.trailer
 else if(window.Hls?.isSupported()){
  player=new Hls()
  player.on(Hls.Events.ERROR,(_,event)=>{if(event.fatal)fail()})
  player.attachMedia(video)
  player.loadSource(g.trailer)
 }else return fail()
 video.play().catch(()=>{})
}
function recommend(g){
 return data.filter(a=>a.id!==g.id&&!a.upcoming).map(a=>[a,3*(a.tags||[]).filter(x=>g.tags?.includes(x)).length+a.genres.filter(x=>g.genres.includes(x)).length+(a.dev===g.dev?4:0)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([a])=>'<button class="similar" data-game="'+a.id+'">'+image(a)+esc(a.name)+'</button>').join('')
}
const briefs={
 730:'Players describe sharper sound and a familiar competitive loop. Cheating is a recurring concern, and even some reviewers who recommend the game want stronger anti-cheat measures.',
 570:'Long matches and tactical reversals make victories memorable. The same time commitment can make a frustrating match hard to shake, especially when teammates turn on one another.',
 413150:'Players like having a steady stream of small goals and the freedom to work at their own pace. Some find the daily chores tedious even when they enjoy the calm atmosphere.',
 367520:'Reviewers highlight the soundtrack and precise platforming. Less enthusiastic players call out hidden routes that are easy to miss, especially breakable walls that blend into the scenery.',
 2379780:'The appeal is discovering how a few card effects can multiply a score. One experienced player found that a weak run can feel decided well before it ends.',
 440:'Longtime players still speak highly of the game itself. Some negative reviews focus on how the game has been maintained rather than the core team combat.',
 578080:'Sampled reviews raise concerns about cheating, performance and the privacy policy. Some of these concerns also appear in recommendations, so the positive rating alone misses part of the picture.',
 1172470:'Reviewers describe a high ceiling for improving individual skills, alongside concerns about matchmaking and cheating. Consider whether you enjoy learning through competitive play.'
}
function recap(g){
 if(briefs[g.id])return briefs[g.id]
 const yes=g.positivereviewsThemes||[],no=g.negativereviewsThemes||[]
 const common=yes.filter(t=>no.includes(t))
 const phrase=items=>new Intl.ListFormat('en').format(items)
 const pos=yes.filter(t=>!common.includes(t)),neg=no.filter(t=>!common.includes(t))
 if(!yes.length&&!no.length)return 'Too few recurring themes in the sample.'
 return (pos.length?'Positive reviews often discuss '+phrase(pos)+'. ':'')+(neg.length?'Negative reviews focus on '+phrase(neg)+'. ':'')+(common.length?'Players on both sides bring up '+phrase(common)+'.':'')
}
function detail(g){
 stop()
 const link='https://store.steampowered.com/app/'+g.id+'/'
 const studio=data.filter(a=>a.dev===g.dev)
 const shots=['/gallery/games/'+g.id+'.jpg',...g.shots]
 const labels=['score','trend','breakout','gem','rating','reviews','recent','growth','minutes','released','wish','updated']
 const stats=labels.map(k=>'<div><small>'+columns[k]+'</small>'+value(g,k)+'</div>').join('')
 const voteLabel=()=> (voted.has(g.id)?'✓ Recommended':'↑ Recommend')+' · '+(votes?.[g.id]??'—')
 show(`<div class="profile">
 <div id="photos"><img id="slide" alt="Game preview" src="${shots[0]}"></div>
 <video id="video" playsinline controls hidden></video>
 <div class="actions"><button id="prev" aria-label="Previous screenshot">‹</button><small id="slideNum">1 / ${shots.length}</small><button id="next" aria-label="Next screenshot">›</button>
 ${g.trailer?'<button id="trailer">▶ Trailer</button>':''}<a href="${link}" target="_blank" rel="noopener">Steam ↗</a></div>
 <small id="videoStatus" role="status"></small>
 <h2>${esc(g.name)} ${star(g)}</h2>
 <small>${esc(g.systems.join(' · '))}</small>
 <p>${esc(g.desc)}</p>
 <div class="actions"><strong>${value(g,'price')}</strong>${g.demo?'<a target="_blank" rel="noopener" href="https://store.steampowered.com/app/'+g.demo+'/">Free demo ↗</a>':''}
 ${g.id===1291340?'<a href="https://oskarstalberg.com/Townscaper/" target="_blank" rel="noopener">Browser demo ↗</a>':''}
 <button id="vote">${voteLabel()}</button></div>
 <small id="voteMsg" role="status">${g.badge?'✦ Early discovery · you starred it before players doubled.':''}</small>
 <p>${esc(g.modes.join(' · '))}</p>
 ${g.players!=null?'<strong>'+fmt(g.players)+' players</strong>　'+pct(g.day)+' vs 24h ago<h3>24h trend</h3><div id="graph"></div><small>'+date(g.time)+' · <a href="https://steamcharts.com/app/'+g.id+'" target="_blank" rel="noopener">Source ↗</a></small>':'<small>Player history unavailable</small>'}
 <div class="stats">${stats}</div>
 <details><summary>Reviews &amp; player feedback</summary>
 <p>${g.recentRating!=null?g.recentRating+'% positive over the last 30 days. ':''}${esc(recap(g))}</p>
 <small>${briefs[g.id]?"AI summary":"Automated topic summary"} of sampled English <a href="https://steamcommunity.com/app/${g.id}/reviews/" target="_blank" rel="noopener">Steam reviews ↗</a>. Topics indicate mentions, not consensus.</small></details>
 <details><summary>Price history &amp; updates</summary><p>Lowest US price observed by Aempy since ${$('asOf').textContent} · ${money(g.low)}. Price checked ${date(new Date(g.at||snapshot.asOf))}.</p>
 <a href="https://steamdb.info/app/${g.id}/#pricehistory" target="_blank" rel="noopener">Longer price history ↗</a>
 <p>${g.update?when(g.updated)+' · '+esc(g.update[0]):'No dated update news in the sample.'}</p><a href="https://store.steampowered.com/news/app/${g.id}" target="_blank" rel="noopener">Steam news ↗</a></details>
 <details><summary>Minimum PC requirements</summary><p>${esc(g.requirements||'Check the Steam listing for requirements.')}</p></details>
 <details><summary>Developer · ${esc(g.dev)}</summary><p>${studio.length} tracked title(s) · ${esc([...new Set(studio.flatMap(a=>a.genres))].join(', '))}</p>
 ${studio.filter(a=>a.id!==g.id).map(a=>'<button data-game="'+a.id+'">'+esc(a.name)+'</button>').join('')}
 <a href="https://store.steampowered.com/search/?developer=${encodeURIComponent(g.dev)}" target="_blank" rel="noopener">Developer on Steam ↗</a></details>
 <h3>Similar games</h3>${recommend(g)}
 <a class="store" href="${link}" target="_blank" rel="noopener">View on Steam ↗</a></div>`)
 panel.scrollTop=0
 let index=0
 function slide(delta){
  stop()
  $('video').hidden=true
  $('photos').hidden=false
  index=(index+delta+shots.length)%shots.length
  $('slide').src=shots[index]
  $('slideNum').textContent=(index+1)+' / '+shots.length
  $('videoStatus').textContent=''
 }
 $('next').onclick=()=>slide(1)
 $('prev').onclick=()=>slide(-1)
 if(g.trailer)$('trailer').onclick=()=>{
  stop()
  if(window.Hls||$('video').canPlayType('application/vnd.apple.mpegurl'))return videoPlayer(g)
  const script=document.createElement('script')
  const current=$('video')
  script.src='/games/player'
  script.onload=()=>{if(current.isConnected&&panel.open)videoPlayer(g)}
  script.onerror=()=>{if(current.isConnected)$('videoStatus').textContent='Trailer unavailable. Open Steam to watch.'}
  document.head.append(script)
 }
 $('vote').onclick=async e=>{
  const btn=e.currentTarget
  btn.disabled=true
  const vote=!voted.has(g.id)
  try{
   const response=await fetch('/games/community',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({visitor,id:g.id,vote})})
   if(!response.ok)throw Error()
   votes=await response.json()
   if(vote)voted.add(g.id);else voted.delete(g.id)
   save('aempy-voted',[...voted])
   btn.textContent=voteLabel()
   load(games)
  }catch{if(btn.isConnected)$('voteMsg').textContent='Vote could not be saved. Please retry.'}
  finally{btn.disabled=false}
 }
 if(!g.history.length)return
 function plot(h){
  const counts=g.history.filter(([t])=>g.time-t<=h*hour).map(x=>x[1])
  $('graph').innerHTML=chart(g,h,true)+'<small>Low '+fmt(Math.min(...counts))+'　 High '+fmt(Math.max(...counts))+'</small>'
  const graph=$('graph').querySelector('svg')
  const label=$('graph').querySelector('small')
  const range=label.textContent
  graph.onpointermove=e=>{
   const bounds=graph.getBoundingClientRect()
   const target=g.time-(1-(e.clientX-bounds.left)/bounds.width)*h*hour
   const [time,count]=g.history.filter(([t])=>g.time-t<=h*hour).reduce((a,b)=>Math.abs(a[0]-target)<Math.abs(b[0]-target)?a:b)
   label.textContent=date(time)+' · '+fmt(count)+' players'
  }
  graph.onpointerleave=()=>label.textContent=range
 }
 plot(24)
 panel.scrollTop=0
}
window.addEventListener('aempy-discover-watch-updated',()=>{
 const next=new Set(storage('aempy-watch',[]))
 for(const g of data){
  if(saved.has(g.id)&&!next.has(g.id)&&!discoveries[g.id]?.badge)delete discoveries[g.id]
  if(!saved.has(g.id)&&next.has(g.id)&&g.players!=null&&g.players<25000&&!discoveries[g.id])discoveries[g.id]={time:g.time,players:g.players}
 }
 saved=next;save('aempy-discoveries',discoveries);render()
})
const filters=['query','genre','price','platform','play']
function reset(){for(const id of filters)$(id).value='';setMode('all')}
function setMode(next){
 mode=next
 key=tabs[mode][1]
 direction=['down','soon','wish'].includes(mode)?1:-1
 $('view').value=tabs[mode][2]
 document.querySelector('.grid').scrollLeft=0
 render()
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-save],[data-game],[data-mode],[data-key],#reset,#clear')
 if(!el)return
 const d=el.dataset
 if(d.game)return detail(data.find(g=>g.id===+d.game))
 if(d.save){
  const id=+d.save,g=data.find(a=>a.id===id)
  if(saved.has(id)){
   saved.delete(id)
   if(!discoveries[id]?.badge)delete discoveries[id]
  }else{
   saved.add(id)
   if(g.players!=null&&g.players<25000&&!discoveries[id])discoveries[id]={time:g.time,players:g.players}
  }
  save('aempy-discoveries',discoveries)
  save('aempy-watch',[...saved]);window.dispatchEvent(new Event('aempy-watch-updated'))
  el.setAttribute('aria-pressed',saved.has(id))
  el.textContent=saved.has(id)?'★':'☆'
 }else if(d.key){
  direction=key===d.key?-direction:['name','wish','price','low'].includes(d.key)?1:-1
  key=d.key
 }else return d.mode?setMode(d.mode):reset()
 render()
})
$('view').onchange=()=>{
 const keys=views[$('view').value]
 if(!keys.includes(key)){key=keys[0];direction=-1}
 document.querySelector('.grid').scrollLeft=0
 render()
}
$('method').onclick=()=>show(`<h2>How scores work</h2>
<p>Scores use a 0–100 scale, rounded and capped. A dash means data is missing.</p>
<p>Trending starts at 50 and adds the percentage change in players over the last 24 hours. Aempy combines 65% positive review share and 35% Trending.</p>
<p>Breakout uses 75% Trending plus up to 25 points for a smaller audience, falling linearly to zero bonus at 25,000 players. Gem uses 75% positive review share with the same bonus falling to zero at 30,000 reviews. It requires 50 reviews.</p>
<p>Estimated review growth divides Steam’s last 30 days of reviews by the SteamSpy total minus those recent reviews. Sources count reviews differently. Median hours are SteamSpy playtime estimates, not completion times. Update news is the latest matching announcement in the sample.</p>
<p>Recommendations count once per browser profile and can be withdrawn. Stars stay on this device. Star a game below 25,000 players and return after it doubles to at least 100 to earn ✦. Clearing browser data resets your watchlist and badges.</p>`)
for(const genre of [...new Set(games.flatMap(g=>g.genres))].sort())if(genre!=='Free To Play')$('genre').add(new Option(genre,genre))
for(const id of filters)$(id).oninput=render
$('query').value=new URLSearchParams(location.search).get('q')||''
load(games)
async function refresh(endpoint){
 try{
  const response=await fetch('/games/'+endpoint)
  if(!response.ok)return
  const result=await response.json()
  if(endpoint==='activity'){
   const map=new Map(result.map(g=>[g.id,g.history]))
   games=games.map(g=>{
    const h=map.get(g.id)
    return h?.length&&h.at(-1)[0]>(g.history.at(-1)?.[0]||0)?{...g,history:h}:g
   })
  }else if(endpoint==='community')votes=result
  else prices=result
  load(games)
 }catch{}
}
let started=false
function beginStats(){if(started)return;started=true;for(const endpoint of ['community','prices','activity']){
 refresh(endpoint)
 setInterval(()=>{if($('steamTools').open)refresh(endpoint)},endpoint==='community'?120000:3600000)
}}
$('steamTools').addEventListener('toggle',()=>{if($('steamTools').open)beginStats()})
if($('steamTools').open)beginStats()
})()

document.getElementById('allAI').addEventListener('click', function () {
  const list = document.getElementById('aiGames')
  const expanded = list.classList.toggle('expanded')
  this.setAttribute('aria-expanded', String(expanded))
  this.textContent = expanded ? 'Show less' : 'View all ' + list.childElementCount
})
