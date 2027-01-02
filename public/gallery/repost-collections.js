;(async()=>{
 await window.aempyMemberReady
 window.setupPostNavigation?.()
 document.querySelector('.postBottomNav a[href="/discover"]')?.setAttribute('aria-current','page')
 const search=document.getElementById('savedCollectionSearch'),grid=document.getElementById('savedCollectionGrid'),none=document.getElementById('savedCollectionNoMatches')
 if(search)window.mountBrowseSearch?.(document.getElementById('publicCollectionSearchPanel'),{label:'Search public collections',heading:'Search collections',input:search})
 if(search&&grid&&none)search.addEventListener('input',()=>{const q=search.value.trim().toLowerCase();let count=0;for(const row of grid.children){row.hidden=!row.textContent.toLowerCase().includes(q);if(!row.hidden)count++}none.hidden=!!count})
 const follow=document.getElementById('collectionFollow'),status=document.getElementById('collectionStatus')
 if(!follow)return
 const id=follow.dataset.player
 const token=()=>{try{return JSON.parse(localStorage.getItem('sb-fyiygeejsylbthfcddgi-auth-token')||'null')?.access_token}catch{return null}}
 const submit=async body=>{
  const t=token(),response=await fetch('/timeline',{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(body)})
  if(!response.ok)throw Error('Could not update your collection. Try again.')
  return response.json()
 }
 let state=null
 const update=()=>{
  if(!state)return
  follow.hidden=state.me===id
  const on=state.following?.includes(id);follow.setAttribute('aria-pressed',String(!!on));follow.textContent=on?'Following player':'Follow player'
  for(const b of document.querySelectorAll('[data-undo-repost]'))b.hidden=!(token()&&state.me===id&&state.shares?.some(s=>s.id===b.dataset.undoRepost&&s.player===id))
 }
 submit({action:'read'}).then(data=>{state=data;update()}).catch(()=>{})
 follow.onclick=async()=>{if(!state)return;follow.disabled=true;try{state=await submit({action:'follow',id,value:!state.following?.includes(id)});window.aempyConnectionsChanged?.();update();status.textContent='Follow preference saved.'}catch(e){status.textContent=e.message}finally{follow.disabled=false}}
 for(const b of document.querySelectorAll('[data-undo-repost]'))b.onclick=async()=>{
  if(!token()||state?.me!==id)return
  b.disabled=true
  try{state=await submit({action:'repost',id:b.dataset.undoRepost,value:false});b.closest('[data-collection-post]').remove();update();status.textContent='Repost removed.';if(!document.querySelector('[data-collection-post]'))location.reload()}
  catch(e){status.textContent=e.message;b.disabled=false}
 }
})()
