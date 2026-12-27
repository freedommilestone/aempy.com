(()=>{
const $=id=>document.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=n=>n.toLocaleString('en-US')
const date=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
const hour=3600000
const pct=n=>n==null?'—':'<span class="'+(n>=0?'pos':'neg')+'">'+(n>=0?'+':'')+n.toFixed(1)+'%</span>'
let data,mode='all',key='players',direction=-1,saved=new Set()
try{saved=new Set(JSON.parse(localStorage.getItem('aempy-watch')||'[]'))}catch{}
function metrics(g){
 const [time,players]=g.history.at(-1)
 function change(hours){
  const target=time-hours*hour
  const [t,n]=g.history.reduce((a,b)=>Math.abs(a[0]-target)<Math.abs(b[0]-target)?a:b)
  return n&&Math.abs(t-target)<hour*.75?(players/n-1)*100:null
 }
 return {...g,time,players,hour:change(1),day:change(24),week:change(168),peak:Math.max(...g.history.filter(([t])=>time-t<=24*hour).map(x=>x[1]))}
}
function chart(g,hours=168,large=false){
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
function render(){
 const q=$('query').value.trim().toLowerCase()
 const list=data.filter(g=>(mode==='all'||(mode==='saved'?saved.has(g.id):mode==='up'?g.day>0:g.day<0))&&
 (!q||[g.name,g.dev,...g.genres].join(' ').toLowerCase().includes(q))&&(!$('genre').value||g.genres.includes($('genre').value))&&
 (!$('price').value||g.free===($('price').value==='free')))
 list.sort((a,b)=>a[key]==null?1:b[key]==null?-1:direction*(key==='name'?a.name.localeCompare(b.name):a[key]-b[key]))
 $('rows').innerHTML=list.map((g,i)=>'<tr data-game="'+g.id+'"><td>'+star(g)+'</td><td>'+(i+1)+'</td><td><button class="game">'+image(g)+'<div>'+esc(g.name)+'<small>'+esc(g.genres.filter(x=>x!=='Free To Play').slice(0,2).join(' · '))+'</small></div></button></td><td>'+fmt(g.players)+'</td><td>'+pct(g.hour)+'</td><td>'+pct(g.day)+'</td><td>'+pct(g.week)+'</td><td>'+fmt(g.peak)+'</td><td>'+chart(g)+'</td></tr>').join('')
 $('total').textContent=list.length+' of '+data.length+' games'
 $('empty').hidden=list.length!==0
 $('empty').firstChild.textContent=mode==='saved'&&!saved.size?'Star a game to add it to your watchlist. ':'No matching games. '
 $('savedCount').textContent=saved.size
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
 document.querySelectorAll('[data-key]').forEach(b=>b.parentElement.setAttribute('aria-sort',b.dataset.key!==key?'none':direction===1?'ascending':'descending'))
}
function load(games){
 data=games.map(metrics)
 const most=key=>data.filter(g=>g[key]!=null).sort((a,b)=>b[key]-a[key])[0]
 const leaders=[most('players'),most('day'),most('week')]
 $('leaders').innerHTML=leaders.map((g,i)=>g?'<button title="'+esc(g.name)+'" data-game="'+g.id+'">'+image(g)+'<div><small>'+['MOST PLAYED','TOP GAINER · 24H','TOP GAINER · 7D'][i]+'</small><strong>'+esc(g.name)+'</strong>'+(i?pct(i===1?g.day:g.week):fmt(g.players)+' players')+'</div></button>':'').join('')
 $('stamp').textContent='Steam · Latest sample '+date(Math.max(...data.map(g=>g.time)))
 render()
}
function detail(g){
 show('<div class="profile">'+image(g)+'<h2>'+esc(g.name)+' '+star(g)+'</h2><small>'+esc(g.dev)+' · '+esc(g.year)+' · '+(g.free?'Free to play':'Paid')+'</small><p>'+esc(g.desc)+'</p><strong>'+fmt(g.players)+' players</strong>　'+pct(g.day)+' vs 24h ago<div id="period"><button data-hours="24">24H</button><button data-hours="168">7D</button></div><div id="graph"></div><small>'+date(g.time)+' · <a href="https://steamcharts.com/app/'+g.id+'" target="_blank" rel="noopener">Source ↗</a></small><a class="store" href="https://store.steampowered.com/app/'+g.id+'/" target="_blank" rel="noopener">View on Steam ↗</a></div>')
 function plot(h){
  const counts=g.history.filter(([t])=>g.time-t<=h*hour).map(x=>x[1])
  $('graph').innerHTML=chart(g,h,true)+'<small>Low '+fmt(Math.min(...counts))+'　 High '+fmt(Math.max(...counts))+'</small>'
  const graph=$('graph').querySelector('svg')
  const label=$('graph').querySelector('small')
  const range=label.textContent
  graph.onpointermove=e=>{
   const bounds=graph.getBoundingClientRect()
   const target=g.time-(1-(e.clientX-bounds.left)/bounds.width)*h*hour
   const [time,count]=g.history.reduce((a,b)=>Math.abs(a[0]-target)<Math.abs(b[0]-target)?a:b)
   label.textContent=date(time)+' · '+fmt(count)+' players'
  }
  graph.onpointerleave=()=>label.textContent=range
  document.querySelectorAll('[data-hours]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.hours===h))
 }
 $('period').onclick=e=>{if(e.target.dataset.hours)plot(+e.target.dataset.hours)}
 plot(168)
 panel.scrollTop=0
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-save],[data-game],[data-mode],[data-key],#reset')
 if(!el)return
 const d=el.dataset
 if(d.game)return detail(data.find(g=>g.id===+d.game))
 if(d.save){
  const id=+d.save
  saved.has(id)?saved.delete(id):saved.add(id)
  try{localStorage.setItem('aempy-watch',JSON.stringify([...saved]))}catch{}
  el.setAttribute('aria-pressed',saved.has(id))
  el.textContent=saved.has(id)?'★':'☆'
 }else if(d.key){
  direction=key===d.key?-direction:d.key==='name'?1:-1
  key=d.key
 }else{
  mode=d.mode||'all'
  if(el.id==='reset')for(const id of ['query','genre','price'])$(id).value=''
  key=['up','down'].includes(mode)?'day':'players'
  direction=mode==='down'?1:-1
 }
 render()
})
const games=JSON.parse($('snapshot').textContent)
for(const genre of [...new Set(games.flatMap(g=>g.genres))].sort())if(genre!=='Free To Play')$('genre').add(new Option(genre,genre))
for(const id of ['query','genre','price'])$(id).oninput=render
load(games)
async function refresh(){
 try{
  const response=await fetch('/games/activity')
  if(response.ok){
   const updates=await response.json()
   const previous=new Map(data.map(g=>[g.id,g]))
   const merged=updates.map(g=>previous.get(g.id)?.time>=g.history.at(-1)[0]?previous.get(g.id):g)
   if(merged.some(g=>!g.time))load(merged)
  }
 }catch{}
}
refresh()
setInterval(refresh,3600000)
})()
