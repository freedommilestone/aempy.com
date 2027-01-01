;(async()=>{
 await window.aempyMemberReady
 const $=id=>document.getElementById(id)
 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
 const authKey=window.AEMPY_AUTH_CONFIG?.storageKey||'sb-fyiygeejsylbthfcddgi-auth-token'
 const token=()=>{try{const s=JSON.parse(localStorage.getItem(authKey)||'null');return s?.expires_at&&s.expires_at<=Date.now()/1000?null:s?.access_token}catch{return null}}
 const glyphs={like:'M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5z',repost:'M4 7h15l-4-4m4 4-4 4M20 17H5l4-4m-4 4 4 4',save:'M5 3h14v18l-7-5-7 5z','player-follow':'M14 21v-2a6 6 0 0 0-12 0v2M8 7a4 4 0 1 0 0-8m8 12h6m-3-3v6','profile-follow':'M14 21v-2a6 6 0 0 0-12 0v2M8 7a4 4 0 1 0 0-8m8 12h6m-3-3v6','badge-comment':'M4 5h16v12H9l-5 4zM8 9h8m-8 4h6','channel-follow':'M14 21v-2a6 6 0 0 0-12 0v2M8 7a4 4 0 1 0 0-8m8 12h6m-3-3v6',comment:'M4 5h16v12H9l-5 4zM8 9h8m-8 4h6','community-invite':'M4 6h16v12H4zM4 6l8 7 8-7','community-join':'M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-3a5 5 0 0 1 10 0v3m0 0v-3a5 5 0 0 1 10 0v3','community-post':'M4 4h16v16H4zM8 9h8m-8 5h8','community-reply':'M20 5H4v12h5l5 4v-4h6z',mention:'M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0','play-date-scheduled':'M4 5h16v16H4zM4 10h16M8 3v5m8-5v5'}
 glyphs['community-mention']=glyphs.mention
 glyphs['play-date-updated']=glyphs['play-date-cancelled']=glyphs['play-date-scheduled']
 const time=t=>{const diff=Math.max(0,Date.now()-t);if(diff<60000)return 'Now';if(diff<3600000)return Math.floor(diff/60000)+'m';if(diff<86400000)return Math.floor(diff/3600000)+'h';return new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'})}
 let state=null,pending=null,tab='all',limit=30,busy=false,last=0,session=token(),generation=0,controller=null,preferenceDirty=false
 const status=msg=>$('noticeStatus').textContent=msg
 const keys=['follows','engagement','comments','communities','mentions']
 const tabs=[['all','noticeAll'],['mentions','noticeMentions'],['unread','noticeUnread']]
 const gears=[$('noticeOptions'),$('noticeDesktopOptions')]
 function notify(n){$('noticeCount').textContent=String(n);$('noticeCount').hidden=!n;window.aempyNoticeCount=n;window.dispatchEvent(new CustomEvent('aempy-notices',{detail:{unread:n}}))}
 function setOptions(open){$('noticeOptionsPanel').hidden=!open;for(const gear of gears)gear.setAttribute('aria-expanded',String(open))}
 function clear(){
  state=pending=null;preferenceDirty=false;tab='all';limit=30
  notify(0);$('noticeList').replaceChildren();$('noticeInbox').hidden=true;$('noticeSignedOut').hidden=true;$('noticeRetry').hidden=true;$('noticeNew').hidden=true
  for(const gear of gears){gear.hidden=true;gear.removeAttribute('data-filtered')}
  for(const [key,id] of tabs)$(id).setAttribute('aria-pressed',String(key==='all'))
  $('noticeKind').value='';$('noticePrefs').reset();document.querySelector('.noticePreferences').open=false;setOptions(false)
 }
 const safeHref=v=>{try{if(typeof v!=='string'||!v.startsWith('/')||v.startsWith('//')||v.includes('\\'))return '/';const u=new URL(v,location.origin);return u.origin===location.origin?u.pathname+u.search+u.hash:'/'}catch{return '/'}}
 window.setupPostNavigation?.()
 // Keep the tabs just below the common sticky header.
 function measureHeader(){const header=document.querySelector('header');if(header)document.documentElement.style.setProperty('--notice-header-height',Math.ceil(header.getBoundingClientRect().height)+'px')}
 measureHeader();window.addEventListener('resize',measureHeader)
 const directed=e=>e.direct===true||e.kind==='mentions'||e.kind==='comments'
 function actorMarkup(e){
  if(e.type!=='mention'||!e.actor||typeof e.actor.name!=='string'||!/^[a-z0-9_]{3,20}$/.test(e.actor.username||''))return ''
  const avatar=typeof e.actor.avatar==='string'&&/^\/profile-avatar\/[a-f0-9]{64}\?v=\d{1,8}$/.test(e.actor.avatar)?e.actor.avatar:null
  return '<span class="noticeActor"><span class="noticeActorAvatar" aria-hidden="true">'+esc(Array.from(e.actor.name.trim())[0]?.toUpperCase()||'@')+(avatar?'<img src="'+esc(avatar)+'" alt="" loading="lazy" decoding="async">':'')+'</span><span>@'+esc(e.actor.username)+'</span></span>'
 }
 function row(e){
  const timestamp=new Date(e.at)
  if(!Number.isFinite(timestamp.getTime()))return ''
  return '<article class="noticeRow'+(e.unread?' isUnread':'')+'" data-kind="'+esc(e.kind)+'" data-type="'+esc(e.type)+'"><a class="noticeTarget" href="'+esc(safeHref(e.href))+'" data-notice-open="'+esc(e.id)+'"><span class="noticeGlyph"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+esc(glyphs[e.type]||glyphs.comment)+'"/></svg></span><span class="noticeContent">'+actorMarkup(e)+'<span class="noticeLine"><strong>'+esc(e.message)+'</strong><time datetime="'+esc(timestamp.toISOString())+'">'+esc(time(e.at))+'</time></span><span class="noticeContext">'+esc(e.title)+'</span></span></a>'+(e.unread?'<button class="noticeRead" data-notice-read="'+esc(e.id)+'" aria-label="Mark '+esc(e.title)+' as read" title="Mark as read"><span aria-hidden="true"></span></button>':'')+'</article>'
 }
 function render(){
  if(!state)return
  $('noticeSignedOut').hidden=true;$('noticeInbox').hidden=false;$('noticeRetry').hidden=true
  for(const gear of gears)gear.hidden=false
  $('noticeMarkAll').disabled=!state.unread
  const kind=$('noticeKind').value
  for(const gear of gears){gear.toggleAttribute('data-filtered',!!kind);gear.setAttribute('aria-label',kind?'Notification settings, filter active':'Notification settings')}
  const items=state.items.filter(e=>(tab!=='unread'||e.unread)&&(tab!=='mentions'||directed(e))&&(!kind||e.kind===kind))
  $('noticeEmpty').hidden=items.length>0
  $('noticeEmptyTitle').textContent=tab==='mentions'?'Nothing directed to you yet':tab==='unread'?'You’re all caught up':'Nothing new yet'
  $('noticeEmptyText').textContent=kind?'No notifications match this filter.':tab==='mentions'?'Replies, paid comments and @mentions will appear here.':tab==='unread'?'You have no unread notifications.':'Likes, follows, replies and community activity will appear here.'
  $('noticeList').innerHTML=items.slice(0,limit).map(row).join('')
  for(const img of $('noticeList').querySelectorAll('.noticeActorAvatar img'))img.addEventListener('error',()=>img.remove(),{once:true})
  $('noticeMore').hidden=items.length<=limit
  if(!preferenceDirty)for(const key of keys)$('noticePrefs').elements[key].checked=state.preferences[key]!==false
  notify(pending?.unread??state.unread)
  $('noticeNew').hidden=!pending
 }
 function signOut(){clear();$('noticeSignedOut').hidden=false;status('')}
 async function api(body,t,signal){
  const r=await fetch('/notifications/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify(body),cache:'no-store',signal})
  if(t!==token()||t!==session)return null
  const d=await r.json().catch(()=>null)
  if(t!==token()||t!==session)return null
  if(r.status===401){signOut();return null}
  if(!r.ok||!d||!Array.isArray(d.items))throw Error(d?.error||'Notifications temporarily unavailable.')
  return d
 }
 function newer(data){
  const old=new Map(state.items.map(e=>[e.id,e])),incoming=new Map(data.items.map(e=>[e.id,e]))
  // A removed/moderated/restricted event must disappear immediately, even
  // if another new event would otherwise be deferred.
  if(state.items.some(e=>!incoming.has(e.id)||incoming.get(e.id).title!==e.title||incoming.get(e.id).href!==e.href))return false
  return data.items.some(e=>!old.has(e.id)||e.at>old.get(e.id).at)
 }
 async function run(body,quiet=false){
  if(token()!==session){syncSession();return false}
  if(busy||!session)return false
  const current=generation,t=session
  const request=new AbortController();controller=request;const signal=request.signal,timer=setTimeout(()=>request.abort(),15000)
  busy=true;$('noticeRefresh').disabled=true;$('noticeRetry').hidden=true
  try{
   const data=await api(body,t,signal);if(current!==generation)return false;if(token()!==t){syncSession();return false}if(!data)return false
   last=Date.now();if(body.action==='preferences')preferenceDirty=false
   // Don't move content under a reader's finger when new activity arrives.
   // Keep a new-notifications prompt until they choose to refresh the list.
   if(quiet&&state&&window.scrollY>120&&newer(data)){pending=data;$('noticeNew').hidden=false;notify(data.unread)}
   else{pending=null;state=data;render()}
   status(body.action==='preferences'?'Preferences saved.':body.action==='markAll'?'All notifications marked as read.':'');return true
  }catch(e){
   if(current===generation&&(!quiet||!state)){status(e.name==='AbortError'?'Notifications temporarily unavailable.':e.message);$('noticeRetry').hidden=!!state}
   return false
  }finally{clearTimeout(timer);if(current===generation){busy=false;controller=null;$('noticeRefresh').disabled=false}}
 }
 function syncSession(force=false){
  const t=token();if(!force&&t===session)return false
  generation++;controller?.abort();controller=null;busy=false;session=t;last=0;clear()
  if(!t)signOut();else{status('Loading notifications…');run({action:'read'})}
  return true
 }
 function choose(next){tab=next;limit=30;for(const [key,id] of tabs)$(id).setAttribute('aria-pressed',String(key===tab));if(pending){state=pending;pending=null}render();window.scrollTo({top:0,behavior:'instant'})}
 for(const [key,id] of tabs)$(id).onclick=()=>choose(key)
 $('noticeKind').onchange=()=>{limit=30;render()}
 $('noticeRefresh').onclick=()=>{setOptions(false);run({action:'read'});window.scrollTo({top:0,behavior:'instant'})}
 $('noticeRetry').onclick=()=>run({action:'read'})
 for(const gear of gears)gear.onclick=()=>{setOptions($('noticeOptionsPanel').hidden);if(!$('noticeOptionsPanel').hidden)window.scrollTo({top:0,behavior:'instant'})}
 $('noticeCloseOptions').onclick=()=>{setOptions(false);gears.find(g=>g.getClientRects().length)?.focus()}
 $('noticePrefs').addEventListener('change',()=>{preferenceDirty=true})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('noticeOptionsPanel').hidden){setOptions(false);gears.find(g=>g.getClientRects().length)?.focus()}})
 $('noticeMarkAll').onclick=()=>state&&run({action:'markAll',through:(pending||state).through})
 $('noticePrefs').onsubmit=e=>{e.preventDefault();const preferences={};for(const key of keys)preferences[key]=e.target.elements[key].checked;run({action:'preferences',preferences})}
 $('noticeNew').onclick=()=>{if(pending){state=pending;pending=null;limit=30;render();window.scrollTo({top:0,behavior:'instant'})}else run({action:'read'})}
 $('noticeMore').onclick=()=>{limit+=30;render()}
 if(typeof IntersectionObserver==='function')new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&!$('noticeMore').hidden&&state&&!busy){limit+=30;render()}},{rootMargin:'120px'}).observe($('noticeMore'))
 // X-style horizontal tab swipes; pulling down at the top refreshes.
 let touch=null
 $('noticeInbox').addEventListener('touchstart',e=>{if(e.touches.length!==1||!$('noticeOptionsPanel').hidden||e.target.closest('button,input,select')){touch=null;return}const p=e.touches[0];touch={x:p.clientX,y:p.clientY,top:window.scrollY<5}},{passive:true})
 $('noticeInbox').addEventListener('touchcancel',()=>touch=null,{passive:true})
 $('noticeInbox').addEventListener('touchend',e=>{if(!touch||!e.changedTouches.length)return;const p=e.changedTouches[0],dx=p.clientX-touch.x,dy=p.clientY-touch.y,top=touch.top;touch=null
  if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.5){const i=tabs.findIndex(t=>t[0]===tab)+(dx<0?1:-1);if(tabs[i])choose(tabs[i][0])}
  else if(top&&window.scrollY<5&&dy>75&&Math.abs(dy)>Math.abs(dx)*1.5){status('Refreshing…');run({action:'read'})}
 },{passive:true})
 $('noticeList').addEventListener('click',async event=>{
  const read=event.target.closest('[data-notice-read]'),open=event.target.closest('[data-notice-open]')
  if(!read&&!open)return
  if(token()!==session){event.preventDefault();syncSession();return}
  const item=state?.items.find(e=>e.id===(read?.dataset.noticeRead||open?.dataset.noticeOpen));if(!item)return
  if(open&&(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0))return
  if(open){event.preventDefault();const t=session;if(item.unread)await run({action:'mark',id:item.id,at:item.at});if(t&&t===session&&t===token())location.href=safeHref(item.href)}
  else run({action:'mark',id:item.id,at:item.at})
 })
 function refresh(){if(syncSession())return;if(!document.hidden&&$('noticeOptionsPanel').hidden&&Date.now()-last>=120000)run({action:'read'},true)}
 window.addEventListener('storage',()=>syncSession())
 document.addEventListener('visibilitychange',refresh);window.addEventListener('pagehide',e=>{if(e.persisted){generation++;controller?.abort();busy=false;clear()}});window.addEventListener('pageshow',e=>{if(e.persisted)syncSession(true)})
 setInterval(refresh,120000)
 syncSession(true)
})()
