(()=>{
const $=id=>document.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const counts=new Map()
const label=n=>n==null?'':n.toLocaleString()+' view'+(n===1?'':'s')
function audience(v){
 const date=new Date(v.created)
 const day=date.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
 return `<div class="audience"><div data-viewers="${v.id}" title="Distinct browsers that started playback on Aempy">${label(counts.get(v.id)??(loaded?0:null))}</div><time datetime="${date.toISOString()}" title="Posted on Aempy · ${esc(date.toLocaleString())}">Posted ${day}</time></div>`
}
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
 ['JldMvQMO_5U','Elden Ring','Gameplay preview','BANDAI NAMCO Europe','Gameplay','battle'],
 ['c80dVYcL69E','Counter-Strike 2','Official launch trailer','GameSpot','Trailers',730],
 ['-cSFPIwMEq4','Dota 2','Dota 2 Gamescom trailer','dota2','Trailers',570],
 ['fDLAFIhfFy4','PUBG','Steam Early Access launch trailer','PUBG: BATTLEGROUNDS','Trailers',578080]
].map(([id,game,title,channel,category,art])=>({id,game,title,channel,category,
 // First inclusion on Aempy, independent of the YouTube upload date.
 created:Date.parse(typeof art==='number'?'2026-12-28T00:09:36-06:00':'2026-12-27T17:02:02-06:00'),
 art:typeof art==='number'?'/gallery/games/'+art+'.jpg':'/gallery/clips/'+art+'.webp'}))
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
let posts=[],selected='All',source='all',layout='list'
const popular=[[730,'Counter-Strike 2','FPS'],[570,'Dota 2','Strategy'],[578080,'PUBG','Battle royale'],[413150,'Stardew Valley','Simulation'],[1245620,'Elden Ring','RPG']]
const game=location.pathname.startsWith('/game/')&&popular.find(([id])=>String(id)===location.pathname.split('/')[2])
const aliases={730:['cs2','counterstrike2'],570:['dota2'],578080:['pubg','pubgbattlegrounds','playerunknownsbattlegrounds'],413150:['stardewvalley'],1245620:['eldenring']}
const matchesGame=v=>aliases[game[0]].includes(v.game.toLowerCase().replace(/[^a-z0-9]/g,''))
if(game){
 const [id,name,genre]=game
 document.querySelector('.stream').insertAdjacentHTML('afterbegin',`<div class="gameBanner"><img alt="" src="/gallery/games/${id}.jpg"><div><small>${genre}</small><h1>${name}</h1><a href="/games?q=${encodeURIComponent(name)}">View game stats →</a></div></div>`)
 $('videoSearch').placeholder='Search '+name+' videos'
 document.querySelector('.composer').childNodes[1].textContent='Share a '+name+' video…'
}
const watchId=location.pathname.startsWith('/watch/')?location.pathname.split('/')[2]:''
const legacy=new URLSearchParams(location.search).get('video')
if(!watchId&&legacy&&/^[\w-]{11}$/.test(legacy)){location.replace('/watch/'+legacy);return}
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
let subscriptions=null,studio=false
function subscriberText(n){
 return n.toLocaleString()+' subscriber'+(n===1?'':'s')
}
function badge(name){
 const row=subscriptions?.get(name)
 const show=location.pathname==='/'&&row?.visible
 return `<span class="subscriberBadge" data-count-for="${esc(name)}">${show?subscriberText(row.count):''}</span>`
}
function settings(){
 const area=$('subscriberSettings')
 if(!area||!subscriptions)return
 const row=subscriptions.get(channel)||{count:0,editable:studio}
 $('channelCount').textContent=subscriberText(row.count)+' · '
 area.replaceChildren()
 if(row.editable){
  const label=document.createElement('label')
  const input=document.createElement('input')
  input.type='checkbox'
  input.checked=!!row.visible
  input.onchange=()=>saveSubscription('visibility',channel,input.checked)
  label.append(input,'Show subscriber count on Home')
  area.append(label)
 }
 if(studio){
  const assign=document.createElement('button')
  assign.textContent=row.manager?'Change channel manager':'Assign channel manager'
  assign.onclick=()=>{
   const value=prompt('Verified creator’s Aempy account ID. Leave blank to revoke. Changing the manager hides the count on Home.',row.manager||'')
   if(value!==null&&value.trim()!==(row.manager||''))saveSubscription('manager',channel,value.trim())
  }
  area.append(assign)
 }
}
async function syncSubscriptions(action='read',name,value){
 const headers={'Content-Type':'application/json'}
 if(channel){
  try{
   const token=JSON.parse(localStorage.getItem('sb-fyiygeejsylbthfcddgi-auth-token'))?.access_token
   if(token)headers.Authorization='Bearer '+token
  }catch{}
 }
 let legacy=[]
 try{
  if(!localStorage.getItem('aempy-follow-migrated'))legacy=[...sets.following]
 }catch{}
 const r=await fetch('/subscriptions',{method:'POST',headers,body:JSON.stringify({action,name,value,legacy})})
 if(!r.ok)throw Error()
 const data=await r.json()
 studio=data.studio
 subscriptions=new Map(data.channels.map(row=>[row.channel,row]))
 sets.following=new Set(data.channels.filter(row=>row.following).map(row=>row.channel))
 try{
  localStorage.setItem('aempy-following',JSON.stringify([...sets.following]))
  localStorage.setItem('aempy-follow-migrated','1')
 }catch{}
 document.querySelectorAll('[data-toggle="following"]').forEach(button=>{
  const on=sets.following.has(find(button.dataset.id)?.channel)
  button.setAttribute('aria-pressed',String(on))
  button.textContent=on?'Following':'+ Follow'
 })
 document.querySelectorAll('[data-count-for]').forEach(el=>{
  const row=subscriptions.get(el.dataset.countFor)
  el.textContent=location.pathname==='/'&&row?.visible?subscriberText(row.count):''
 })
 settings()
 if(!watchId){
  if(source==='following')render()
  else updatePeople()
 }
}
let queue=Promise.resolve()
function saveSubscription(action,name,value){
 queue=queue.then(()=>syncSubscriptions(action,name,value)).catch(()=>{
  settings()
  if(action!=='read')alert('Could not save this change. Check your connection or account permissions and try again.')
 })
}
window.addEventListener('pageshow',e=>{if(e.persisted)saveSubscription('read')})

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
 <small><span id="channelCount" title="Aempy subscriptions"></span>${items.length} video${items.length===1?'':'s'} on Aempy · ${games.length} game${games.length===1?'':'s'}</small></div>
 ${follow(first)}<button id="copyChannel">${icon('link')} Share channel</button></div><div id="subscriberSettings"></div>`
 settings()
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
 return '<div class="person"><a href="'+channelUrl(v.channel)+'">'+avatar(v)+'<div><strong>'+esc(v.channel)+'</strong>'+badge(v.channel)+'</div></a>'+(extra?follow(v):'')+'</div>'
}
function thumbnail(v){
 return `<a class="thumb" href="/watch/${v.id}" aria-label="Play ${esc(v.title)}"><img loading="lazy" src="${v.art||'https://i.ytimg.com/vi/'+v.id+'/hqdefault.jpg'}" alt=""><span>▶</span><em>${v.category}</em></a>`
}
function author(v){return ` <div class="author"><a href="${channelUrl(v.channel)}">${avatar(v)}<div><strong>${esc(v.channel)}</strong>${badge(v.channel)}<small>${esc(v.game)}${v.art?' · Aempy pick':''}${v.flags?' · Reports: '+v.flags:''}</small></div></a>${follow(v)}</div>`}
function actions(v){
 const buttons=[['liked','liked','Like'],['videos','saved','Save']].map(([name,k,text])=>{
  const on=sets[name].has(v.id)
  return `<button data-toggle="${name}" data-id="${v.id}" aria-pressed="${on}">${icon(k)}${on?text+'d':text}</button>`
 }).join('')
 return `${buttons}<button data-link="${v.id}">${icon('link')}Share</button>`
}
function item(v){
 return `<div class="clip">
 ${author(v)}
 <a class="title" href="/watch/${v.id}">${esc(v.title)}</a>
 ${audience(v)}<div class="media" id="slot-${v.id}">${thumbnail(v)}</div>
 <div class="tools">${actions(v)}<a href="/watch/${v.id}" aria-label="Video details and options">•••</a></div><div class="discussion" data-thread="${v.id}"></div></div>`
}
function render(){
 const q=$('videoSearch').value.trim().toLowerCase()
 const items=videos().filter(v=>game?matchesGame(v):!channel||v.channel===channel)
 if(channel)profile(items)
 $('heading').textContent=game?(source==='all'?'All videos':labels[source]):channel?'Videos':labels[source]
 $('sections').innerHTML=Object.entries(labels).map(([k,label])=>'<button data-section="'+k+'" aria-pressed="'+(!channel&&k===source)+'">'+icon(k)+label+'</button>').join('')
 updatePeople()
 $('layouts').innerHTML=['list','grid'].map(k=>'<button data-layout="'+k+'" aria-label="'+k+' view" aria-pressed="'+(layout===k)+'">'+icon(k)+'</button>').join('')
 $('categories').innerHTML=['All',...(channel||game?new Set(items.map(v=>v.category)):topics)].map(t=>'<button aria-pressed="'+(t===selected)+'" data-type="'+t+'">'+t+'</button>').join('')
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
const detailFields=`<label>Description<textarea name="description" rows="4" maxlength="5000" placeholder="Tell viewers about this video…"></textarea></label>
 <label>Video tags<input name="tags" maxlength="600" placeholder="Gameplay, boss fight, tips"><small>Separate up to 12 tags with commas.</small></label>`

async function videoDetails(v){
 const box=$('videoDetails')
 let editable=v.mine
 let description=v.description||''
 let tags=v.tags||[]
 if(v.art){
  tags=[v.game,v.category]
  description=v.id==='E3Huy2cdih0'?'The first gameplay reveal for Elden Ring introduces the Lands Between.\n\nWatch for the shifts between horseback exploration, close combat and towering boss encounters.\n\nThe trailer also offers a look at how players can approach the same fight with different weapons and magic.':v.title+' · '+v.game+' by '+v.channel
  try{
   const response=await fetch('/videos?pick='+encodeURIComponent(v.id))
   if(response.ok){
    const details=await response.json()
    editable=details.editable
    description=details.description??description
    tags=details.tags??tags
   }
  }catch{}
 }
 function display(){
  box.replaceChildren()
  box.hidden=!description&&!tags.length&&!editable
  if(description){
   const text=document.createElement('div')
   text.className='videoText'
   text.id='descriptionText'
   text.textContent=description
   box.append(text)
   const toggle=document.createElement('button')
   toggle.type='button'
   toggle.textContent='Show more'
   toggle.setAttribute('aria-expanded','false')
   toggle.setAttribute('aria-controls',text.id)
   toggle.onclick=()=>{
    const expanded=text.classList.toggle('expanded')
    toggle.textContent=expanded?'Show less':'Show more'
    toggle.setAttribute('aria-expanded',String(expanded))
   }
   box.append(toggle)
   const measure=()=>{
    if(!text.isConnected){observer.disconnect();return}
    if(!text.classList.contains('expanded'))toggle.hidden=text.scrollHeight<=text.clientHeight+1
   }
   const observer=new ResizeObserver(measure)
   observer.observe(text)
   measure()
  }
  if(tags.length){
   const list=document.createElement('div')
   list.className='videoTags'
   for(const tag of tags){
    const chip=document.createElement('span')
    chip.textContent='#'+tag
    list.append(chip)
   }
   box.append(list)
  }
  if(editable){
   const edit=document.createElement('button')
   edit.textContent=description||tags.length?'Edit description and tags':'Add description and tags'
   edit.onclick=editor
   box.append(edit)
  }
 }
 function editor(){
  box.innerHTML=`<form id="editDetails">${detailFields}<div class="actions"><button class="primary">Save changes</button><button type="button">Cancel</button></div><div role="status"></div></form>`
  const form=$('editDetails')
  form.description.value=description
  form.tags.value=tags.join(', ')
  form.description.focus()
  form.querySelector('[type=button]').onclick=display
  form.onsubmit=async e=>{
   e.preventDefault()
   e.stopPropagation()
   const buttons=form.querySelectorAll('button')
   buttons.forEach(b=>b.disabled=true)
   try{
    const r=await fetch('/videos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:v.id,action:v.art?'editPick':'edit',description:form.description.value,tags:form.tags.value})})
    const result=await r.json()
    if(!r.ok)throw Error(result.message)
    const saved=v.art?result:result.find(p=>p.id===v.id)
    description=saved.description
    tags=saved.tags
    display()
   }catch(err){
    form.querySelector('[role=status]').textContent=err.message||'Could not save changes.'
    buttons.forEach(b=>b.disabled=false)
   }
  }
 }
 display()
}

function share(){
 show(`<h2>Share a video</h2><p>Post a public YouTube video or Short to the Aempy homepage. The original title and channel will appear automatically.</p>
 <form id="shareForm">
 <label>Video link<input type="url" placeholder="https://youtu.be/…" required maxlength="600" name="url"></label>
 <label>Game<input required name="game" ${game?'readonly value="'+game[1]+'"':''} maxlength="65" placeholder="Game title"></label>
 <label>Category<select name="category">${topics.map(t=>'<option>'+t+'</option>').join('')}</select></label>
 ${detailFields}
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
  await change({action:'post',id,game:fields.get('game'),category:fields.get('category'),description:fields.get('description'),tags:fields.get('tags')},form.querySelector('button'))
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
  if(watchId){
   if(body.action==='remove')location.replace('/')
   else{message.textContent='Report received.';button.remove()}
   return
  }
  posts=result
  if(message.isConnected)panel.close()
  reset()
  $('status').textContent={post:'Video published.',remove:'Video removed.',report:'Report received.'}[body.action]
  $('status').scrollIntoView({block:'center'})
 }catch(e){message.textContent=e.message}
 finally{button.disabled=false}
}
function watch(v){
 const main=document.querySelector('main')
 if(!v){
  main.innerHTML='<div class="empty">This video is unavailable. <a href="/">Browse videos</a></div>'
  return
 }
 document.title=v.title+' | Aempy'
 const more=videos().filter(other=>other.id!==v.id).sort((a,b)=>Number(b.channel===v.channel)-Number(a.channel===v.channel))
 main.innerHTML=`<div class="watchBody">
 <div class="media"><iframe src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>
 <h1>${esc(v.title)}</h1>${audience(v)}
 ${author(v)}
 <div class="tools">${actions(v)}<a href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener">YouTube ↗</a>
 ${v.art?'':v.canDelete?'<button id="remove">Remove post</button>':v.reported?'Reported':'<button id="report">Report</button>'}</div>
 <div id="message" role="status"></div>
 <div id="videoDetails" hidden></div>
 <div class="discussion" data-thread="${v.id}"></div></div>
 <div class="related"><h2>More videos</h2><div class="lookup"><input type="search" placeholder="Search videos" aria-label="Search videos" id="videoSearch"></div><div id="nextVideos"></div></div>`
 function suggestions(){
  const q=$('videoSearch').value.toLowerCase().trim()
  $('nextVideos').innerHTML=more.filter(o=>[o.title,o.channel,o.game].join(' ').toLowerCase().includes(q)).slice(0,12).map(o=>`<div class="suggestion">${thumbnail(o)}<div><a href="/watch/${o.id}"><strong>${esc(o.title)}</strong></a><a href="${channelUrl(o.channel)}">${esc(o.channel)}</a>${audience(o)}</div></div>`).join('')||'No matching videos.'
 }
 $('videoSearch').oninput=suggestions
 suggestions()
 videoDetails(v)
 track(main.querySelector('iframe'),v.id)
 window.openReturnedThread()
 main.querySelector('.threadToggle[aria-expanded=false]')?.click()
 for(const action of ['report','remove'])if($(action))$(action).onclick=e=>{
  if(confirm(action==='report'?'Report this post for review?':'Remove this video from Aempy?'))change({id:v.id,action},e.currentTarget)
 }
}
panel.addEventListener('close',()=>content.replaceChildren())
$('videoSearch').oninput=render
document.addEventListener('click',async e=>{
 const btn=e.target.closest('button')
 if(!btn)return
 const d=btn.dataset
 if(btn.classList.contains('share')){share()}
 if(d.section&&channel){location.href='/';return}
 if(d.section){reset(d.section);window.scrollTo(0,0)}
 if(d.layout){layout=d.layout;render()}
 if(d.type){selected=d.type;render()}
 if(d.link){
  const url=location.origin+'/watch/'+d.link
  try{
   await navigator.clipboard.writeText(url)
   btn.textContent='Copied!'
   setTimeout(()=>btn.innerHTML=icon('link')+'Share',1800)
  }catch{window.prompt('Copy video link',url)}
 }
 if(d.toggle==='following'){
  const name=find(d.id).channel
  saveSubscription('follow',name,!sets.following.has(name))
  return
 }
 if(d.toggle){
  const set=sets[d.toggle]
  const value=d.id
  set.has(value)?set.delete(value):set.add(value)
  try{localStorage.setItem('aempy-'+d.toggle,JSON.stringify([...set]))}catch{}
  if(source===d.toggle||source==='saved'&&d.toggle==='videos')render()
  else{
   document.querySelectorAll('[data-toggle="'+d.toggle+'"]').forEach(b=>{
    if(b.dataset.id!==value)return
    const on=set.has(value)
    b.setAttribute('aria-pressed',on)
    b.innerHTML=icon(d.toggle==='videos'?'saved':'liked')+(d.toggle==='videos'?'Save':'Like')+(on?'d':'')
   })

  }
 }
})
function updatePeople(){
 const unique=[...new Map(videos().filter(v=>!game||matchesGame(v)).map(v=>[v.channel,v])).values()]
 $('channels').innerHTML=unique.filter(v=>sets.following.has(v.channel)).map(v=>person(v)).join('')||'<small>Follow channels to see their videos here.</small>'
 $('suggestions').innerHTML=unique.filter(v=>!sets.following.has(v.channel)).slice(0,4).map(v=>person(v,true)).join('')||'<small>You follow every channel.</small>'
}
$('games').innerHTML=popular.map(([id,name,genre])=>`<a href="/game/${id}" ${id===game?.[0]?'aria-current="page"':''}><img alt="" src="/gallery/games/${id}.jpg"><div>${name}<small>${genre}</small></div></a>`).join('')

if(!watchId)render()
saveSubscription('read')
async function init(){
 try{
  const r=await fetch('/videos')
  if(!r.ok)throw Error()
  const incoming=await r.json()
  if(!$('status').textContent&&incoming.length){posts=incoming;if(!watchId)render()}
 }catch{$('status').textContent='Community posts are unavailable. Showing Aempy picks.'}
 if(watchId){watch(find(watchId));return}
 fetching=false
 if(channel)profile(videos().filter(v=>v.channel===channel))
 window.openReturnedThread()

}
init()
})()
