;(async()=>{
 await window.aempyMemberReady
 const $=id=>document.getElementById(id),key='sb-fyiygeejsylbthfcddgi-auth-token'
 const list=$('historyList'),search=$('historySearch'),status=$('historyStatus'),gate=$('historyGate'),signIn=$('historySignIn'),skeleton=$('historySkeleton')
 const filters=$('historyFilters'),more=$('historyMore'),empty=$('historyEmpty')
 let posts=[],filter='all',limit=24,generation=0,controller,activeToken=null,loaded=false
 const pending=new Set()
 function token(){try{const s=JSON.parse(localStorage.getItem(key)||'null');return typeof s?.access_token==='string'&&s.user?.id&&Number.isFinite(s.expires_at)&&s.expires_at>Date.now()/1000?s.access_token:null}catch{return null}}
 const hub=window.aempySavedHub
 function memberId(){try{const s=JSON.parse(localStorage.getItem(key)||'null');return token()?s.user.id:null}catch{return null}}
 let searchOwner=memberId()
 function resetSearchForAccount(){const id=memberId();if(id!==searchOwner){searchOwner=id;search.value='';filter='all';limit=24}}

 function textElement(tag,value,cls){const el=document.createElement(tag);el.textContent=String(value??'');if(cls)el.className=cls;return el}
 function validPost(p){return p&&typeof p.id==='string'&&/^[\w-]{11}$/.test(p.id)&&typeof p.key==='string'&&(p.key===p.id||p.key.startsWith(p.id+'-')&&/^\d{1,16}$/.test(p.key.slice(12)))&&['/watch/'+p.id,'/articles/'+p.id].includes(p.href)&&['video','short','article','link'].includes(p.kind)&&typeof p.title==='string'}
 const norm=v=>String(v||'').normalize('NFKC').toLowerCase().trim()
 function goAccount(){location.assign('/account?returnTo=%2Fsave-history')}
 function clear(){resetSearchForAccount();const refine=$('historyRefine');if(refine){refine.textContent='';refine.hidden=true}posts=[];loaded=false;activeToken=null;list.replaceChildren();$('historyCount').textContent='';empty.hidden=true;more.hidden=true;pending.clear()}
 function showGate(message,label='Sign in'){clear();skeleton.hidden=true;status.textContent=message;gate.hidden=false;signIn.textContent=label}
 function imageUrl(value){try{const u=new URL(value,location.origin);return u.protocol==='https:'&&(u.origin===location.origin||u.hostname==='www.aempy.com'||u.hostname==='i.ytimg.com')?u.href:null}catch{return null}}
 const kindLabels={video:'Video',short:'Short',article:'Article',link:'Link'}
 function createCard(p){
  const row=document.createElement('article');row.className='saveHistoryCard'
  const cover=document.createElement('a');cover.href=p.href;cover.className='saveHistoryCover';cover.setAttribute('aria-label','Open '+p.title)
  const fallback=textElement('span',kindLabels[p.kind],'saveHistoryArtLabel');cover.append(fallback)
  const src=imageUrl(p.image)
  if(src&&!['article','link'].includes(p.kind)){const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='strict-origin-when-cross-origin';img.src=src;img.onerror=()=>img.remove();cover.append(img)}
  const info=document.createElement('div');info.className='saveHistoryInfo'
  const link=textElement('a',p.title,'saveHistoryTitle');link.href=p.href
  info.append(link,textElement('span',p.channel||'Creator','saveHistoryCreator'),textElement('small',[kindLabels[p.kind],p.game].filter(Boolean).join(' · ')))
  if(typeof p.savedAt==='number'&&Number.isFinite(p.savedAt)&&p.savedAt>0&&p.savedAt<=Date.now()){
   const date=new Date(p.savedAt);if(Number.isFinite(date.valueOf()))info.append(textElement('small','Saved '+date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}),'saveHistoryDate'))
  }
  const actions=document.createElement('div');actions.className='saveHistoryActions'
  const collection=textElement('a','Add to collection','saveHistoryCollection');collection.href='/save-history?tab=collections&post='+encodeURIComponent(p.id)+'&key='+encodeURIComponent(p.key);collection.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();hub.show('collections',{postId:p.id,key:p.key});document.getElementById('libraryCollectionsTab').focus()}
  const remove=document.createElement('button');remove.type='button';remove.className='saveHistoryRemove';remove.setAttribute('aria-label','Unsave '+p.title);remove.title='Remove from save history';remove.disabled=pending.has(p.id)
  remove.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18l-7-5-7 5zM9 10h6"/></svg>'
  remove.onclick=()=>unsave(p,remove)
  actions.append(remove,collection);row.append(cover,info,actions);return row
 }
 function render(){
  if(!loaded)return
  const q=norm(search.value),terms=q.split(/\s+/).filter(Boolean)
  const matches=posts.filter(p=>(filter==='all'||p.kind===filter)&&terms.every(t=>norm([p.title,p.channel,p.game,p.category].join(' ')).includes(t)))
  list.replaceChildren(...matches.slice(0,limit).map(createCard))
  const refine=$('historyRefine');if(refine){refine.textContent=[search.value.trim()?'Search: '+search.value.trim():'',filter!=='all'?kindLabels[filter]+'s':''].filter(Boolean).join(' · ');refine.hidden=!refine.textContent}
  $('historyCount').textContent=posts.length>=500?'500 posts shown':matches.length.toLocaleString()+(matches.length===1?' post':' posts')
  empty.hidden=matches.length!==0
  $('historyEmptyTitle').textContent=posts.length?'No matching saved posts':'Nothing saved yet'
  $('historyEmptyMessage').textContent=posts.length?'Try another search or content type.':'Save posts you want to return to later.'
  more.hidden=matches.length<=limit;more.textContent='Show more · '+Math.min(limit,matches.length)+' of '+matches.length
  for(const b of filters.querySelectorAll('button[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===filter))
 }
 async function load(){
  const serial=++generation;controller?.abort();const requestController=new AbortController();controller=requestController
  const t=token();clear();gate.hidden=true
  if(!t){showGate('Sign in to view your private save history.');return}
  activeToken=t;skeleton.hidden=false;status.textContent='Loading your save history…'
  const timeout=setTimeout(()=>requestController.abort(),12000)
  try{
   const r=await fetch('/save-history/api',{headers:{Authorization:'Bearer '+t},cache:'no-store',signal:requestController.signal})
   const d=await r.json()
   if(serial!==generation||token()!==t)return
   if(r.status===401){showGate('Your sign-in needs to be refreshed.','Open Account');return}
   if(r.status===403){showGate(d.error||'Confirm your age to continue.','Open Account');return}
   if(!r.ok||!Array.isArray(d.posts))throw Error(d.error||'Save history is temporarily unavailable.')
   posts=d.posts.filter(validPost);loaded=true;status.textContent='';skeleton.hidden=true;render()
  }catch(error){if(serial===generation){clear();skeleton.hidden=true;status.textContent='Could not load your save history. ';const retry=textElement('button','Try again','saveHistoryRetry');retry.type='button';retry.onclick=load;status.append(retry)}}
  finally{clearTimeout(timeout)}
 }
 async function unsave(p,button){
  const t=token()
  if(!t||t!==activeToken){goAccount();return}
  if(pending.has(p.id))return
  pending.add(p.id);button.disabled=true
  try{
   const r=await fetch('/timeline',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({action:'videos',id:p.id,value:false}),cache:'no-store'})
   if(r.status===401){goAccount();return}
   if(!r.ok)throw Error()
   const result=await r.json()
   if(token()!==t)return
   if(result.totals?.[p.key]?.mySave!==false){await load();window.dispatchEvent(new Event('aempy:librarysaveschanged'));return}
   posts=posts.filter(x=>x.key!==p.key);render();status.textContent='Removed from save history.';window.dispatchEvent(new Event('aempy:librarysaveschanged'))
  }catch{if(token()===t)status.textContent='Could not remove the saved post. Please try again.'}
  finally{pending.delete(p.id);if(button.isConnected)button.disabled=false}
 }
 search.oninput=()=>{limit=24;render()}
 filters.addEventListener('click',e=>{const b=e.target.closest('[data-kind]');if(!b)return;filter=b.dataset.kind;limit=24;render()})
 more.onclick=()=>{limit+=24;render()}
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null){generation++;controller?.abort();clear();if(hub.active()==='history')load()}})
 window.addEventListener('aempy:librarytab',e=>{if(e.detail.tab==='history'&&(!loaded||token()!==activeToken))load()})
 window.addEventListener('pagehide',e=>{if(e.persisted){generation++;controller?.abort();clear();skeleton.hidden=false;status.textContent='Loading your save history…'}})
 window.addEventListener('pageshow',e=>{if(e.persisted&&hub.active()==='history')load()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token()!==activeToken&&loaded){clear();if(hub.active()==='history')load()}})
 setInterval(()=>{if(loaded&&token()!==activeToken){clear();if(hub.active()==='history')load()}},30000)
 if(hub.active()==='history')load()
})()
