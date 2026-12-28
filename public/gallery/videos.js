(()=>{
const $=id=>document.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const counts=new Map()
const label=n=>n==null?'':n.toLocaleString()+' Aempy viewer'+(n===1?'':'s')
const audience=id=>`<div class="audience" data-viewers="${id}" title="Distinct browsers that started playback on Aempy">${label(counts.get(id)??(loaded?0:null))}</div>`
function refreshCounts(){
 document.querySelectorAll('[data-viewers]').forEach(el=>{
  el.textContent=label(counts.get(el.dataset.viewers)??(loaded?0:null))
 })
}
let loaded=false
const ready=fetch('/viewers').then(async r=>{
 if(!r.ok)return
 for(const [id,n] of Object.entries(await r.json()))counts.set(id,n)
 loaded=true
 refreshCounts()
}).catch(()=>{})
let api
function track(frame,id){
 if(!api)api=new Promise(resolve=>{
  if(window.YT?.Player)return resolve()
  window.onYouTubeIframeAPIReady=resolve
  const script=document.createElement('script')
  script.src='https://www.youtube.com/iframe_api'
  document.head.append(script)
 })
 api.then(()=>{
  if(!frame.isConnected)return
  let sent=false
  async function record(player){
   if(sent||!frame.isConnected||player.getPlayerState()!==1)return
   sent=true
   await ready
   try{
    const r=await fetch('/viewers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id}),keepalive:true})
    if(!r.ok)throw Error()
    counts.set(id,await r.json())
    refreshCounts()
   }catch{sent=false}
  }
  new YT.Player(frame,{events:{onReady:e=>record(e.target),onStateChange:e=>record(e.target)}})
 })
}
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
const paths={
 all:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
 following:'M14 21v-2a6 6 0 0 0-12 0v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M15 11l2 2 5-5',
 community:'M16 21v-2a6 6 0 0 0-6-6H8a6 6 0 0 0-6 6v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4q6 4 0 7M18 14q4 1 4 7',
 picks:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',
 saved:'M5 3h14v18l-7-5-7 5z',
 liked:'M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5z',
 mine:'M2 4h20v16H2zM10 9v6l5-3z',
 link:'M9 15 15 9M10 6l2-2a5.65 5.65 0 0 1 8 8l-2 2M14 18l-2 2a5.65 5.65 0 0 1-8-8l2-2',
 list:'M3 4h18v6H3zM3 14h18v6H3z',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
const labels={all:'For you',following:'Following',community:'Community',picks:'Aempy picks',saved:'Saved',liked:'Liked videos',mine:'My posts'}
const sets={}
for(const name of ['videos','following','liked']){
 sets[name]=new Set()
 try{sets[name]=new Set(JSON.parse(localStorage.getItem('aempy-'+name)||'[]'))}catch{}
}
let posts=[],selected='All',source='all',layout='list',current=null,playing=''
const channel=location.pathname.startsWith('/channel/')?decodeURIComponent(location.pathname.split('/')[2]).slice(1):''
const channelUrl=name=>'/channel/@'+encodeURIComponent(name)
const homePath=channel?channelUrl(channel):'/'
let fetching=true
if(channel){
 layout='grid'
 const stream=document.querySelector('.stream')
 stream.insertAdjacentHTML('afterbegin','<div id="profile"></div>')
 stream.querySelector('.composer').remove()
 const lookup=document.querySelector('.lookup')
 stream.querySelector('.bar').insertBefore(lookup,$('layouts'))
 $('videoSearch').placeholder='Search this channel'
 $('videoSearch').setAttribute('aria-label','Search this channel')
}
function profile(items){
 const first=items[0]
 if(!first){
  $('profile').textContent=fetching?'Loading channel…':'This channel has no videos available on Aempy.'
  return
 }
 const games=[...new Set(items.map(v=>v.game))]
 const art=first.art||'https://i.ytimg.com/vi/'+first.id+'/hqdefault.jpg'
 $('profile').innerHTML=`<div class="channelBanner"><img src="${art}" alt=""><a href="/">← Home</a></div>
 <div class="identity">${avatar(first)}<div class="channelName"><h1>${esc(channel)}</h1>
 <small>${items.length} video${items.length===1?'':'s'} on Aempy · ${games.length} game${games.length===1?'':'s'}</small></div>
 ${follow(first)}<button id="copyChannel">${icon('link')} Share channel</button></div>`
 $('copyChannel').onclick=async e=>{
  const button=e.currentTarget
  const url=location.origin+homePath
  try{await navigator.clipboard.writeText(url);button.textContent='Link copied'}
  catch{window.prompt('Copy channel link',url)}
 }
}
const videos=()=>[...posts,...[...picks.slice(1),picks[0]].filter(v=>!posts.some(p=>p.id===v.id))]
const find=id=>videos().find(v=>v.id===id)
const avatar=v=>'<span class="avatar" style="--h:'+((v.channel.charCodeAt(0)*17+v.channel.length*53)%360)+'">'+esc(v.channel.split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase())+'</span>'
function follow(v){
 const on=sets.following.has(v.channel)
 return '<button class="follow" data-toggle="following" data-id="'+v.id+'" aria-pressed="'+on+'">'+(on?'Following':'+ Follow')+'</button>'
}
function person(v,extra=false){
 return '<div class="person"><a href="'+channelUrl(v.channel)+'">'+avatar(v)+'<strong>'+esc(v.channel)+'</strong></a>'+(extra?follow(v):'')+'</div>'
}
function thumbnail(v){
 return `<button class="thumb" data-start="${v.id}" aria-label="Play ${esc(v.title)}"><img loading="lazy" src="${v.art||'https://i.ytimg.com/vi/'+v.id+'/hqdefault.jpg'}" alt=""><span>▶</span><em>${v.category}</em></button>`
}
function item(v){
 const buttons=[['liked','liked','Like'],['videos','saved','Save']].map(([name,k,text])=>{
  const on=sets[name].has(v.id)
  return `<button data-toggle="${name}" data-id="${v.id}" aria-pressed="${on}">${icon(k)}${on?text+'d':text}</button>`
 }).join('')
 return `<div class="clip">
 <div class="author"><a href="${channelUrl(v.channel)}">${avatar(v)}<div><strong>${esc(v.channel)}</strong><small>${esc(v.game)} · ${v.art?'Aempy pick':new Date(v.created).toLocaleDateString()}${v.flags?' · Reports: '+v.flags:''}</small></div></a>${follow(v)}</div>
 <button class="title" data-play="${v.id}">${esc(v.title)}</button>
 ${audience(v.id)}<div class="media" id="slot-${v.id}">${thumbnail(v)}</div>
 <div class="tools">${buttons}<button data-link="${v.id}">${icon('link')}Share</button><button data-play="${v.id}" aria-label="Video details and options">•••</button></div><div class="discussion" data-thread="${v.id}"></div></div>`
}
function render(){
 playing=''
 const q=$('videoSearch').value.trim().toLowerCase()
 const items=videos().filter(v=>!channel||v.channel===channel)
 if(channel)profile(items)
 $('heading').textContent=channel?'Videos':labels[source]
 $('sections').innerHTML=Object.entries(labels).map(([k,label])=>'<button data-section="'+k+'" aria-pressed="'+(!channel&&k===source)+'">'+icon(k)+label+'</button>').join('')
 updatePeople()
 $('layouts').innerHTML=['list','grid'].map(k=>'<button data-layout="'+k+'" aria-label="'+k+' view" aria-pressed="'+(layout===k)+'">'+icon(k)+'</button>').join('')
 $('categories').innerHTML=['All',...(channel?new Set(items.map(v=>v.category)):topics)].map(t=>'<button aria-pressed="'+(t===selected)+'" data-type="'+t+'">'+t+'</button>').join('')
 const filtered=items.filter(v=>[v.game,v.channel,v.title].join(' ').toLowerCase().includes(q)&&(selected==='All'||selected===v.category)&&({all:true,picks:v.art,community:!v.art,mine:v.mine,saved:sets.videos.has(v.id),liked:sets.liked.has(v.id),following:sets.following.has(v.channel)})[source])
 $('videos').className=layout
 $('videos').innerHTML=filtered.map(item).join('')||'<div class="empty">'+(source==='following'&&!sets.following.size?'Follow a channel to see its videos here.':'No matching videos yet.')+'<button class="primary" data-section="all">Browse all videos</button></div>'
 window.mountThreads()
}
function reset(next='all'){
 $('videoSearch').value=''
 source=next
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
 history.replaceState(null,'',homePath+'?video='+v.id)
 show(`<iframe src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
 <h2>${esc(v.title)}</h2>${audience(v.id)}<p>${esc(v.game)} · <a href="${channelUrl(v.channel)}">${esc(v.channel)}</a> · ${v.category}</p>
 <div class="actions"><button id="copy" class="primary">Copy link</button><a href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener">Watch on YouTube ↗</a>
 ${v.art?'':v.canDelete?'<button class="secondary" id="remove">Remove post</button>':v.reported?'Reported':'<button class="secondary" id="report">Report</button>'}</div><p id="message" role="status"></p>`)
 track(content.querySelector('iframe'),v.id)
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
 if(current){history.replaceState(null,'',homePath);current=null}
})
function stopPlayback(){
 if(playing&&$('slot-'+playing))$('slot-'+playing).innerHTML=thumbnail(find(playing))
 playing=''
}
$('videoSearch').oninput=render
document.addEventListener('click',async e=>{
 const btn=e.target.closest('button')
 if(!btn)return
 const d=btn.dataset
 if(btn.classList.contains('share')){stopPlayback();share()}
 if(d.section&&channel){location.href='/';return}
 if(d.section){reset(d.section);window.scrollTo(0,0)}
 if(d.layout){layout=d.layout;render()}
 if(d.type){selected=d.type;render()}
 if(d.play){stopPlayback();play(find(d.play))}
 if(d.start){
  stopPlayback()
  playing=d.start
  $('slot-'+playing).innerHTML='<iframe title="Video player" src="https://www.youtube-nocookie.com/embed/'+playing+'?autoplay=1&rel=0&enablejsapi=1&origin='+encodeURIComponent(location.origin)+'" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe><a target="_blank" rel="noopener" href="https://www.youtube.com/watch?v='+playing+'">Open on YouTube ↗</a>'
  track($('slot-'+playing).querySelector('iframe'),playing)
 }
 if(d.link){
  const url=location.origin+'/?video='+d.link
  try{
   await navigator.clipboard.writeText(url)
   btn.textContent='Copied!'
   setTimeout(()=>btn.innerHTML=icon('link')+'Share',1800)
  }catch{window.prompt('Copy video link',url)}
 }
 if(d.toggle){
  const set=sets[d.toggle]
  const value=d.toggle==='following'?find(d.id).channel:d.id
  set.has(value)?set.delete(value):set.add(value)
  try{localStorage.setItem('aempy-'+d.toggle,JSON.stringify([...set]))}catch{}
  if(source===d.toggle||source==='saved'&&d.toggle==='videos')render()
  else{
   document.querySelectorAll('[data-toggle="'+d.toggle+'"]').forEach(b=>{
    if((d.toggle==='following'?find(b.dataset.id).channel:b.dataset.id)!==value)return
    const on=set.has(value)
    b.setAttribute('aria-pressed',on)
    b.innerHTML=d.toggle==='following'?(on?'Following':'+ Follow'):icon(d.toggle==='videos'?'saved':'liked')+(d.toggle==='videos'?'Save':'Like')+(on?'d':'')
   })
   if(d.toggle==='following')updatePeople()
  }
 }
})
function updatePeople(){
 const unique=[...new Map(videos().map(v=>[v.channel,v])).values()]
 $('channels').innerHTML=unique.filter(v=>sets.following.has(v.channel)).map(v=>person(v)).join('')||'<small>Follow channels to see their videos here.</small>'
 $('suggestions').innerHTML=unique.filter(v=>!sets.following.has(v.channel)).slice(0,4).map(v=>person(v,true)).join('')||'<small>You follow every channel.</small>'
}
$('games').innerHTML=[[730,'Counter-Strike 2','FPS'],[570,'Dota 2','Strategy'],[578080,'PUBG','Battle royale'],[413150,'Stardew Valley','Simulation'],[1245620,'Elden Ring','RPG']].map(([id,name,genre])=>'<a href="/games?q='+encodeURIComponent(name)+'"><img alt="" src="/gallery/games/'+id+'.jpg"><div>'+name+'<small>'+genre+'</small></div></a>').join('')
render()
async function init(){
 const id=new URLSearchParams(location.search).get('video')
 try{
  const r=await fetch('/videos')
  if(!r.ok)throw Error()
  const incoming=await r.json()
  if(!$('status').textContent&&incoming.length){posts=incoming;render()}
 }catch{$('status').textContent='Community posts are unavailable. Showing Aempy picks.'}
 fetching=false
 if(channel)profile(videos().filter(v=>v.channel===channel))
 window.openReturnedThread()
 if(id&&!panel.open)play(videos().find(v=>v.id===id&&(!channel||v.channel===channel)))
}
init()
})()
