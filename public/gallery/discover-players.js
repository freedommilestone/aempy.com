// Adult-only social discovery from joined title communities. This surface
// uses the existing authenticated API, and clears private responses on sign-out.
;(()=>{
 const selector='[data-game-players],[data-show-viewers]',root=document.getElementById('discoverCards')||document.getElementById('mediaCards')||document.querySelector('.gameHub,.mediaDirectory')
 if(!root)return
 let generation=0,observer,timer,controller,ready=false,activeToken=null
 const session=()=>window.aempyMemberSession?.()||null
 const key=window.AEMPY_AUTH_CONFIG?.storageKey||'sb-fyiygeejsylbthfcddgi-auth-token'
 const requested=new Set(),queue=new Set(),cache=new Map()
 const nodeKey=node=>node?.dataset.gamePlayers||node?.dataset.showViewers
 const validKey=v=>typeof v==='string'&&/^(?:game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(v)
 const validPlayer=p=>p&&/^[a-f0-9]{64}$/.test(p.id)&&typeof p.name==='string'&&/^[a-z0-9_]{3,20}$/.test(p.username)&&['Playing','Played','Watching','Watched','Completed'].includes(p.status)
 function clear(){generation++;ready=false;activeToken=null;clearTimeout(timer);controller?.abort();controller=null;observer?.disconnect();requested.clear();queue.clear();cache.clear();for(const node of root.querySelectorAll(selector)){node.replaceChildren();node.hidden=true}}
 function render(node,players){
  node.replaceChildren();node.hidden=true
  if(!activeToken||session()?.access_token!==activeToken||window.AEMPY_AUDIENCE!=='adult'||document.hidden||!Array.isArray(players))return
  const people=players.filter(validPlayer).slice(0,3)
  if(!people.length)return
  const faces=document.createElement('div');faces.className='discoverPlayerFaces';if(node.dataset.avatarOnly==='true'){faces.setAttribute('role','group');faces.setAttribute('aria-label','Members of this '+(nodeKey(node).startsWith('show:')?'title':'game'))}
  for(const p of people){
   const a=document.createElement('a');a.className='discoverPlayerAvatar';a.href='/profile/'+p.id
   a.setAttribute('aria-label',p.name+' (@'+p.username+') · Community member');a.title=p.name+' · Community member'
   a.textContent=(p.name.trim()[0]||'?').toUpperCase()
   if(typeof p.avatar==='string'&&p.avatar.startsWith('/profile-avatar/'+p.id+'?v=')&&/^\/profile-avatar\/[a-f0-9]{64}\?v=\d+$/.test(p.avatar)){const img=document.createElement('img');img.alt='';img.loading='lazy';img.src=p.avatar;img.onerror=()=>img.remove();a.append(img)}
   faces.append(a)
  }
  const link=document.createElement('a');link.className='discoverPlayersLink';link.href='/communities/title/'+encodeURIComponent(nodeKey(node));link.textContent=nodeKey(node).startsWith('show:')?'Viewers ›':'Players ›';link.setAttribute('aria-label','View title community members')
  node.append(faces);if(node.dataset.avatarOnly!=='true')node.append(link);node.hidden=false
 }
 function refreshNodes(){
  if(!ready||document.hidden)return
  if(session()?.access_token!==activeToken){clear();start();return}
  observer?.disconnect()
  if(typeof IntersectionObserver==='function')observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){const k=nodeKey(entry.target.querySelector(selector));if(validKey(k)&&!requested.has(k)&&!cache.has(k)){queue.add(k);schedule()}}},{rootMargin:'400px 0px'})
  for(const node of root.querySelectorAll(selector)){
   const k=nodeKey(node);if(!validKey(k))continue
   if(cache.has(k))render(node,cache.get(k))
   else if(observer)observer.observe(node.closest('.discoverGameCard,.mediaTitleTile')||root)
   else if(!requested.has(k)){queue.add(k);schedule()}
  }
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(fetchPlayers,180)}
 async function fetchPlayers(){
  if(!ready||controller||document.hidden)return
  const active=session(),at=generation
  if(!active?.access_token||active.access_token!==activeToken||window.AEMPY_AUDIENCE!=='adult')return clear()
  const keys=[...queue].filter(k=>!requested.has(k)).slice(0,24)
  const param=keys[0]?.startsWith('show:')?'viewers':'players'
  if(!keys.length)return
  for(const k of keys){queue.delete(k);requested.add(k)}
  const abort=new AbortController();controller=abort
  try{
   const response=await fetch('/interests/api?'+param+'='+encodeURIComponent(keys.join(',')),{headers:{Authorization:'Bearer '+active.access_token},cache:'no-store',signal:abort.signal})
   if(!response.ok)return
   const data=await response.json()
   if(at!==generation||session()?.user?.id!==active.user.id||session()?.access_token!==active.access_token||document.hidden)return
   for(const k of keys)cache.set(k,Array.isArray(data[param]?.[k])?data[param][k]:[])
   for(const node of root.querySelectorAll(selector))if(cache.has(nodeKey(node)))render(node,cache.get(nodeKey(node)))
  }catch{/* Fail closed, with no empty avatar placeholders or fake counts. */}
  finally{if(controller===abort){controller=null;if(queue.size)schedule()}}
 }
 async function start(){
  const at=generation
  await window.aempyMemberReady;await window.aempyAgeReady
  if(at!==generation||document.hidden||!session()||window.AEMPY_AUDIENCE!=='adult')return
  activeToken=session().access_token;ready=true;refreshNodes()
 }
 new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.(selector)||n.querySelector?.(selector)))))refreshNodes()}).observe(root,{childList:true,subtree:true})
 addEventListener('storage',e=>{if(e.key===key||e.key===null||['aempy-membership-refresh','aempy-badge-refresh'].includes(e.key)){clear();start()}})
 addEventListener('aempy:membership-changed',()=>{clear();start()})
 addEventListener('pagehide',clear)
 addEventListener('pageshow',e=>{if(e.persisted){clear();start()}})
 document.addEventListener('visibilitychange',()=>{clear();if(!document.hidden)start()})
 start()
})()
