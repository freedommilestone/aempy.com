(()=>{
const $=id=>document.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const picks=[
 ['0d-U2QL2Qvc','Red Dead Redemption 2','Combat & open world free roam','DKGames','Gameplay','red'],
 ['E3Huy2cdih0','Elden Ring','Official gameplay reveal','BANDAI NAMCO Europe','Gameplay','ring'],
 ['FYH9n37B7Yw','Forza Horizon 5','Official announce trailer','Xbox','Trailers','car'],
 ['8X2kIfS6fb8','Cyberpunk 2077','Official E3 2018 trailer','Cyberpunk 2077','Trailers','cyber'],
 ['ot7uXNQskhs','Stardew Valley','Stardew Valley trailer','ConcernedApe','Trailers','farm'],
 ['UAO2urG23S4','Hollow Knight','Release trailer','Team Cherry','Trailers','knight'],
 ['gOE2BVRCUkM','God of War','Be a Warrior — gameplay trailer','PlayStation','Gameplay','god'],
 ['JldMvQMO_5U','Elden Ring','Gameplay preview','BANDAI NAMCO Europe','Gameplay','battle']
].map(([id,game,title,channel,category,art])=>({id,game,title,channel,category,art:'/gallery/clips/'+art+'.webp'}))
const topics=['Gameplay','Highlights','Guides','Speedruns','Reviews','Trailers']
let posts=[],selected='All',featured=0,saved=new Set(),current=null
try{saved=new Set(JSON.parse(localStorage.getItem('aempy-videos')||'[]'))}catch{}
function feature(n){
 featured=(n+3)%3
 const v=picks[featured]
 $('heroArt').src=v.art
 $("headline").textContent=v.game.replace("Redemption 2","Redemption\u00a02")
 $('subtitle').textContent=v.title+' · '+v.channel
 $('dots').innerHTML=picks.slice(0,3).map((v,i)=>'<button aria-label="'+v.game+'" aria-current="'+(i===featured)+'" data-step="'+i+'"></button>').join('')
}
function videos(){return [...posts,...[...picks.slice(1),picks[0]].filter(v=>!posts.some(p=>p.id===v.id))]}
function render(){
 const q=$('videoSearch').value.toLowerCase().trim()
 $('categories').innerHTML=['All',...topics].map(t=>'<button aria-pressed="'+(t===selected)+'" data-type="'+t+'">'+t+'</button>').join('')
 const filtered=videos().filter(v=>[v.game,v.channel,v.title].join(' ').toLowerCase().includes(q)&&(selected==='All'||selected===v.category)&&
 ({all:true,picks:v.art,community:!v.art,mine:v.mine,saved:saved.has(v.id)})[$('source').value])
 $('videos').innerHTML=filtered.map(v=>`<div class="clip">
 <button class="tile" data-play="${v.id}"><div class="thumb"><img loading="lazy" alt="" src="${v.art||'https://i.ytimg.com/vi/'+v.id+'/hqdefault.jpg'}"><em>${v.category}</em><b>▶</b></div>
 ${esc(v.art?v.game+' · '+v.title:v.title)}
 <small>${esc(v.channel)} · ${v.art?'Aempy pick':esc(v.game)+' · '+new Date(v.created).toLocaleDateString()}${v.flags?' · Reports: '+v.flags:''}</small></button>
 <button class="save" aria-label="Save ${esc(v.title)}" data-bookmark="${v.id}" aria-pressed="${saved.has(v.id)}">${saved.has(v.id)?'★':'☆'}</button></div>`).join('')||
 '<div class="empty">No videos in this view yet.<button class="primary share">Share a video</button><button id="resetFeed">Show all videos</button></div>'
}
function reset(){
 $('videoSearch').value=''
 $('source').value='all'
 selected='All'
 render()
}
function share(){
 show(`<h2>Share a video</h2><p>Post a public YouTube video or Short to the Aempy homepage. The original title and channel will appear automatically.</p>
 <form id="shareForm">
 <label>Video link<input type="url" placeholder="https://youtu.be/…" required maxlength="600" name="url"></label>
 <label>Game<input required name="game" maxlength="65" placeholder="Game title"></label>
 <label>Category<select name="category">${topics.map(t=>'<option>'+t+'</option>').join('')}</select></label>
 <small>Share gaming content you have permission to post. You can remove your post from this browser.</small>
 <div id="message" role="status"></div>
 <button class="primary">Publish video</button></form>`)
 $('shareForm').onsubmit=async e=>{
  e.preventDefault()
  const form=e.currentTarget
  const fields=new FormData(form)
  const url=new URL(fields.get('url'))
  const host=url.hostname.replace(/^(www|m)\./,'')
  const id=host==='youtu.be'?url.pathname.split('/')[1]:host==='youtube.com'?(url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1]):null
  if(!id||!/^[-_a-zA-Z0-9]{11}$/.test(id)){
   $('message').textContent='Enter a YouTube video or Shorts link.'
   return
  }
  await change({action:'post',id,game:fields.get('game'),category:fields.get('category')},form.querySelector('button'))
 }
}
async function change(body,button){
 const message=$('message')
 button.disabled=true
 message.textContent='Saving…'
 try{
  const response=await fetch('/videos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const result=await response.json()
  if(!response.ok)throw Error(result.message||'Could not save. Please try again.')
  posts=result
  if(message.isConnected)panel.close()
  reset()
  $('status').textContent={post:'Video published.',remove:'Video removed.',report:'Report received.'}[body.action]
  $('status').scrollIntoView({block:'center'})
 }catch(e){message.textContent=e.message}
 finally{button.disabled=false}
}
function play(v){
 if(!v)return
 current=v.id
 history.replaceState(null,'','/?video='+v.id)
 show(`<iframe src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
 <h2>${esc(v.title)}</h2><p>${esc(v.game)} · ${esc(v.channel)} · ${v.category}</p>
 <div class="actions"><button id="copy" class="primary">Copy link</button><a href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener">Watch on YouTube ↗</a>
 ${v.art?'':v.canDelete?'<button class="secondary" id="remove">Remove post</button>':v.reported?'Reported':'<button class="secondary" id="report">Report</button>'}</div><p id="message" role="status"></p>`)
 $('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(location.href);$('message').textContent='Link copied.'}
  catch{$('message').textContent=location.href}
 }
 for(const action of ['report','remove'])if($(action))$(action).onclick=e=>{
  if(confirm(action==='report'?'Report this post for review?':'Remove this video from Aempy?'))change({id:v.id,action},e.currentTarget)
 }
}
panel.addEventListener('close',()=>{
 content.replaceChildren()
 if(current){history.replaceState(null,'','/');current=null}
})
$('watch').onclick=()=>play(picks[featured])
$('next').onclick=()=>feature(featured+1)
$('previous').onclick=()=>feature(featured-1)
$('videoSearch').oninput=render
$('source').onchange=render
document.addEventListener('click',e=>{
 const btn=e.target.closest('button')
 if(!btn)return
 const d=btn.dataset
 if(btn.classList.contains('share'))share()
 if(btn.id==='resetFeed')reset()
 if(d.step)feature(+d.step)
 if(d.type){selected=d.type;render()}
 if(d.play)play(videos().find(v=>v.id===d.play))
 if(d.bookmark){
  saved.has(d.bookmark)?saved.delete(d.bookmark):saved.add(d.bookmark)
  try{localStorage.setItem('aempy-videos',JSON.stringify([...saved]))}catch{}
  render()
 }
})
feature(0)
render()
async function init(){
 const id=new URLSearchParams(location.search).get('video')
 try{
  const r=await fetch('/videos')
  if(!r.ok)throw Error()
  const incoming=await r.json()
  if(!$('status').textContent)posts=incoming
  render()
 }catch{$('status').textContent='Community posts are unavailable. Showing Aempy picks.'}
 if(id&&!panel.open)play(videos().find(v=>v.id===id))
}
init()
})()
