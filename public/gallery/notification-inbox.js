;(async()=>{
 await window.aempyMemberReady
 const $=id=>document.getElementById(id)
 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
 const token=()=>{try{const s=JSON.parse(localStorage.getItem('sb-fyiygeejsylbthfcddgi-auth-token')||'null');return s?.expires_at&&s.expires_at<=Date.now()/1000?null:s?.access_token}catch{return null}}
 const glyphs={like:'M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5z',repost:'M4 7h15l-4-4m4 4-4 4M20 17H5l4-4m-4 4 4 4',save:'M5 3h14v18l-7-5-7 5z','player-follow':'M14 21v-2a6 6 0 0 0-12 0v2M8 7a4 4 0 1 0 0-8m8 12h6m-3-3v6','profile-follow':'M14 21v-2a6 6 0 0 0-12 0v2M8 7a4 4 0 1 0 0-8m8 12h6m-3-3v6','badge-comment':'M4 5h16v12H9l-5 4zM8 9h8m-8 4h6','channel-follow':'M14 21v-2a6 6 0 0 0-12 0v2M8 7a4 4 0 1 0 0-8m8 12h6m-3-3v6',comment:'M4 5h16v12H9l-5 4zM8 9h8m-8 4h6','community-invite':'M4 6h16v12H4zM4 6l8 7 8-7','community-join':'M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-3a5 5 0 0 1 10 0v3m0 0v-3a5 5 0 0 1 10 0v3','community-post':'M4 4h16v16H4zM8 9h8m-8 5h8','community-reply':'M20 5H4v12h5l5 4v-4h6z'}
 const time=t=>{const diff=Math.max(0,Date.now()-t);if(diff<60000)return 'Just now';if(diff<3600000)return Math.floor(diff/60000)+'m ago';if(diff<86400000)return Math.floor(diff/3600000)+'h ago';return new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'})}
 let state=null,unreadOnly=false,busy=false,last=0,session=token()
 const status=msg=>$('noticeStatus').textContent=msg
 const safeHref=v=>typeof v==='string'&&v.startsWith('/')&&!v.startsWith('//')?v:'/'
 window.setupPostNavigation?.()
 function render(){
  if(!state)return
  $('noticeSignedOut').hidden=true;$('noticeInbox').hidden=false
  $('noticeCount').textContent=String(state.unread)
  $('noticeMarkAll').disabled=!state.unread
  const kind=$('noticeKind').value
  const items=state.items.filter(e=>(!unreadOnly||e.unread)&&(!kind||e.kind===kind))
  $('noticeEmpty').hidden=items.length>0
  $('noticeList').innerHTML=items.map(e=>'<article class="noticeRow'+(e.unread?' isUnread':'')+'"><a class="noticeTarget" href="'+esc(safeHref(e.href))+'" data-notice-open="'+esc(e.id)+'"><span class="noticeGlyph"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+esc(glyphs[e.type]||glyphs.comment)+'"/></svg></span><span class="noticeContent"><strong>'+esc(e.title)+'</strong><span>'+esc(e.message)+'</span><time datetime="'+esc(new Date(e.at).toISOString())+'">'+esc(time(e.at))+'</time></span></a>'+(e.unread?'<button class="noticeRead" data-notice-read="'+esc(e.id)+'" aria-label="Mark '+esc(e.title)+' as read" title="Mark as read"><span aria-hidden="true"></span></button>':'')+'</article>').join('')
  for(const key of ['follows','engagement','comments','communities'])$('noticePrefs').elements[key].checked=!!state.preferences[key]
  window.aempyNoticeCount=state.unread;window.dispatchEvent(new CustomEvent('aempy-notices',{detail:{unread:state.unread}}))
 }
 function signOut(){state=null;$('noticeInbox').hidden=true;$('noticeSignedOut').hidden=false;status('');window.aempyNoticeCount=0;window.dispatchEvent(new CustomEvent('aempy-notices',{detail:{unread:0}}))}
 async function api(body){
  const t=token()
  if(!t){signOut();return null}
  const r=await fetch('/notifications/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(15000)})
  if(t!==token()){signOut();return null}
  const d=await r.json().catch(()=>null)
  if(r.status===401){signOut();return null}
  if(!r.ok||!d)throw Error(d?.error||'Notifications temporarily unavailable.')
  return d
 }
 async function run(body,quiet=false){
  if(busy)return false
  busy=true;$('noticeRefresh').disabled=true
  try{const data=await api(body);if(!data)return false;state=data;last=Date.now();render();status(body.action==='preferences'?'Preferences saved.':body.action==='markAll'?'All notifications marked as read.':'');return true}
  catch(e){if(!quiet||!state)status(e.message);return false}
  finally{busy=false;$('noticeRefresh').disabled=false}
 }
 function choose(unread){unreadOnly=unread;$('noticeAll').setAttribute('aria-pressed',String(!unread));$('noticeUnread').setAttribute('aria-pressed',String(unread));render()}
 $('noticeAll').onclick=()=>choose(false);$('noticeUnread').onclick=()=>choose(true);$('noticeKind').onchange=render
 $('noticeRefresh').onclick=()=>run({action:'read'})
 $('noticeMarkAll').onclick=()=>state&&run({action:'markAll',through:state.through})
 $('noticePrefs').onsubmit=e=>{e.preventDefault();const preferences={};for(const key of ['follows','engagement','comments','communities'])preferences[key]=e.target.elements[key].checked;run({action:'preferences',preferences})}
 $('noticeList').addEventListener('click',async event=>{
  const read=event.target.closest('[data-notice-read]'),open=event.target.closest('[data-notice-open]')
  if(!read&&!open)return
  const item=state?.items.find(e=>e.id===(read?.dataset.noticeRead||open?.dataset.noticeOpen));if(!item)return
  if(open&&(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0))return
  if(open){event.preventDefault();if(item.unread)await run({action:'mark',id:item.id,at:item.at});location.href=safeHref(item.href)}
  else run({action:'mark',id:item.id,at:item.at})
 })
 function refresh(){if(!document.hidden&&!document.querySelector('.noticePreferences')?.open&&Date.now()-last>=120000)run({action:'read'},true)}
 window.addEventListener('storage',()=>{if(token()!==session){session=token();if(!session)signOut();else run({action:'read'})}})
 document.addEventListener('visibilitychange',refresh);window.addEventListener('pageshow',e=>{if(e.persisted){session=token();if(!session)signOut();else run({action:'read'})}})
 setInterval(refresh,120000)
 if(!session)signOut();else run({action:'read'})
})()
