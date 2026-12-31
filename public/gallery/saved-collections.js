;(async()=>{
 await window.aempyMemberReady
 const $=id=>document.getElementById(id),authKey='sb-fyiygeejsylbthfcddgi-auth-token'
 const token=()=>{try{const session=JSON.parse(localStorage.getItem(authKey)||'null');return typeof session?.access_token==='string'&&session.user?.id&&Number.isFinite(session.expires_at)&&session.expires_at>Date.now()/1000?session.access_token:null}catch{return null}}
 const hub=window.aempySavedHub,editor=$('savedEditor'),status=$('savedStatus'),edit=$('savedEdit'),library=$('savedLibrary'),publish=$('savedPublish')
 let all=[],saves=[],reposts=[],candidate=null,current=null,busy=false,loaded=false,activeToken=null,generation=0,referenceKey='',request=null
 const labels={private:'Private',pending:'Pending review',approved:'Public',hidden:'Restricted'}
 const folderIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h7l2 2h9v12H3zM3 7V4h7l2 3"/><path d="M8 14h8M8 17h5"/></svg>'
 function cover(p,cls){
  const box=document.createElement('span');box.className=cls;box.innerHTML=folderIcon
  if(p?.image&&p?.href&&!['article','link'].includes(p.kind))try{const u=new URL(p.image,location.origin);if(u.protocol==='https:'&&(u.origin===location.origin||u.hostname==='www.aempy.com'||u.hostname==='i.ytimg.com')){const img=document.createElement('img');img.src=u.href;img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='strict-origin-when-cross-origin';img.onerror=()=>img.remove();box.append(img)}}catch{}
  return box
 }
 function visibleCollections(){
  const source=new Set((saves||[]).map(p=>p.key))
  // Do not show a duplicate automatic Save history folder. Preserve old manually
  // organized entries that cannot be found in the actual chronological history.
  return all.filter(c=>c.kind!=='saved'||c.items.some(p=>saves===null||!source.has(p.key)))
 }
 function folderName(c){return c.kind==='saved'?'Organized saved posts':c.name}
 function open(c){current=c.id;$('savedSettings').open=false;render();$('savedDetailTitle').scrollIntoView({block:'nearest'})}
 function renderFolders(){
  const grid=$('savedFolderGrid'),rows=visibleCollections();grid.replaceChildren()
  $('savedFolderEmpty').hidden=rows.length>0
  $('savedCandidatePrompt').hidden=!candidate
  $('savedCandidatePrompt').textContent=candidate?'Choose a collection for “'+candidate.title+'”, or create a new one. The original post stays where it is.':''
  for(const c of rows){
   const button=document.createElement('button');button.type='button';button.className='savedFolderCard';button.dataset.collectionId=c.id;button.dataset.visibility=c.kind==='saved'?'private':c.status
   const caption=document.createElement('span');caption.className='savedFolderCaption';const title=document.createElement('strong'),meta=document.createElement('small')
   title.textContent=folderName(c);meta.textContent=c.items.length+' '+(c.items.length===1?'post':'posts')+' · '+(c.kind==='saved'?'Always private':labels[c.status]||'Private')
   caption.append(title,meta);button.append(cover(c.items.find(p=>p.image&&p.href&&!['article','link'].includes(p.kind)),'savedFolderCover'),caption);button.onclick=()=>open(c);grid.append(button)
  }
 }
 function message(s){status.textContent=s}
 async function api(body,signal){
  const t=token();if(!t)throw Error('Sign in to manage collections.')
  const r=await fetch('/collections/saved-api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify(body),cache:'no-store',signal})
  const d=await r.json().catch(()=>({}));if(token()!==t)throw Error('Session changed.');if(!r.ok){const error=Error(d.error||'Could not update the collection. Try again.');error.status=r.status;throw error}
  return d
 }
 const addOption=(target,value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;target.append(o)}
 function render(){
  renderFolders()
  const c=all.find(x=>x.id===current)
  $('savedFolderView').hidden=!!c;$('savedDetailPanel').hidden=!c;editor.hidden=!c
  if(!c){current=null;return}
  $('savedDetailTitle').textContent=folderName(c)
  const locked=c.status==='hidden',alwaysPrivate=c.alwaysPrivate===true||c.kind==='saved',automatic=['saved','reposts'].includes(c.kind)
  $('savedAutomatic').hidden=!automatic
  $('savedAutomatic').textContent=automatic?(alwaysPrivate?'Always-private collection · New ':'Automatic collection · New ')+(c.kind==='saved'?'saves':'reposts')+' appear here. Move posts elsewhere to organize without undoing the original action.':''
  $('savedDelete').hidden=automatic
  const detailLabels={private:'Private · Only you',pending:'Pending safety review · Not yet public',approved:'Approved · Public collection',hidden:'Restricted · Not public'}
  $('savedVisibility').textContent=alwaysPrivate?'Always private · Only you':detailLabels[c.status]||'Private'
  edit.elements.namedItem('name').value=c.name;edit.elements.namedItem('description').value=c.description
  for(const f of edit.querySelectorAll('input,textarea,button'))f.disabled=locked
  $('savedPrivate').hidden=alwaysPrivate||!['approved','pending'].includes(c.status)
  $('savedPublic').hidden=alwaysPrivate||!c.href;if(c.href)$('savedPublic').href=c.href;else $('savedPublic').removeAttribute('href')
  publish.hidden=alwaysPrivate||c.status!=='private';publish.elements.namedItem('accept').checked=false;publish.elements.namedItem('showOnProfile').checked=false
  $('savedProfileLink').hidden=alwaysPrivate||c.status!=='approved';$('savedProfileLink').textContent=c.onProfile?'Remove from my profile':'Show on my profile'
  $('savedEligibility').textContent=c.canPublish?'All selected posts are eligible for review.':'Include 1–50 guest-safe posts and remove any unavailable posts. Longer automatic collections can be copied into a smaller public shelf.'
  publish.querySelector('button').disabled=!c.canPublish
  const existing=new Set(c.items.map(p=>p.key))
  $('savedCandidate').hidden=locked||!candidate||existing.has(candidate.key)
  $('savedCandidateTitle').textContent=candidate?candidate.title:''
  library.replaceChildren();addOption(library,'','Choose a saved or reposted post…')
  const candidates=new Map()
  for(const [items,kind] of [[saves,'Saved'],[reposts,'Reposted']])for(const p of items||[])if(!existing.has(p.key)&&!candidates.has(p.key))candidates.set(p.key,{p,kind})
  for(const {p,kind} of candidates.values())addOption(library,p.key,kind+' · '+p.title+' · '+p.channel)
  const noOptions=library.options.length<=1
  $('savedAddLibrary').disabled=locked||noOptions;library.disabled=locked||noOptions
  $('savedLibraryHint').textContent=saves===null&&reposts===null?'Your saved and reposted lists are temporarily unavailable.':noOptions?'No other eligible saved or reposted posts. Use More → Add to collection on any post.':'Copy a post here without changing its original save or repost.'
  $('savedCount').textContent='('+c.items.length+'/'+(c.limit||50)+')'
  $('savedItems').replaceChildren()
  for(const p of c.items){
   const row=document.createElement('div'),info=document.createElement('div'),a=document.createElement(p.href?'a':'strong'),small=document.createElement('small'),b=document.createElement('button')
   a.textContent=p.title;if(p.href)a.href=p.href;small.textContent=p.channel;info.append(a,small)
   b.textContent='Remove';b.type='button';b.className='repostSecondary';b.disabled=locked;b.onclick=()=>mutate({action:'remove',postId:p.id,key:p.key},'Post removed.')
   row.className='savedItem';const identity=document.createElement('div');identity.className='savedItemIdentity';identity.append(cover(p,'savedItemCover'),info);row.append(identity,b)
   const targets=visibleCollections().filter(target=>target.id!==c.id&&target.status!=='hidden'&&target.kind!=='saved')
   if(!locked&&p.href&&targets.length){
    const tools=document.createElement('details'),summary=document.createElement('summary'),control=document.createElement('div'),destination=document.createElement('select'),label=document.createElement('label')
    tools.className='savedItemOrganize';summary.textContent='Move / copy';label.textContent='Destination';destination.setAttribute('aria-label','Destination for '+p.title)
    addOption(destination,'','Choose a collection…')
    for(const target of targets)addOption(destination,target.id,target.name)
    label.append(destination);control.append(label)
    for(const action of ['move','copy']){
     const button=document.createElement('button');button.type='button';button.className='repostSecondary';button.textContent=action==='move'?'Move':'Copy';button.disabled=true
     destination.addEventListener('change',()=>{button.disabled=!destination.value})
     button.onclick=()=>{const target=all.find(x=>x.id===destination.value);if(target)mutate({action,targetId:target.id,postId:p.id,key:p.key},'Post '+(action==='move'?'moved':'copied')+' to '+target.name+'.')}
     control.append(button)
    }
    tools.append(summary,control);row.append(tools)
   }
   $('savedItems').append(row)
  }
 }
 async function mutate(body,success){
  if(busy)return
  busy=true
  try{
   const source=current,serial=generation,t=token()
   const d=await api({...body,...(body.action==='create'?{}:{id:source})})
   if(serial!==generation||token()!==t)return false
   if(Array.isArray(d.collections)){const changedPublic=d.collections.some(c=>all.some(old=>old.id===c.id&&old.status!=='private'&&c.status==='private'));all=d.collections;current=source;message(success+(changedPublic?' Changed collections are private until resubmitted.':''))}
   else if(d.collection){const before=all.find(c=>c.id===d.collection.id);all=all.filter(c=>c.id!==d.collection.id);all.push(d.collection);all.sort((a,b)=>Number(a.kind==='custom')-Number(b.kind==='custom'));current=d.collection.id;message(success+(body.action!=='private'&&before&&before.status!=='private'&&d.collection.status==='private'?' Collection is private until resubmitted.':''))}
   else if(d.deleted){all=all.filter(c=>c.id!==source);current=null;message(success)}
   render();return true
  }catch(e){if(token()===activeToken)message(e.message);return false}
  finally{busy=false}
 }
 $('savedBack').onclick=()=>{current=null;render();$('savedNew').focus()}
 $('savedNew').onclick=()=>{$('savedCreatePanel').hidden=false;$('newCollectionPanel').open=true;$('savedCreate').elements.namedItem('name').focus()}
 $('savedCancelCreate').onclick=()=>{$('savedCreatePanel').hidden=true;$('savedNew').focus()}
 $('savedCreate').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(await mutate({action:'create',name:f.elements.namedItem('name').value,description:f.elements.namedItem('description').value},'Private collection created. Choose posts to add.')){f.reset();$('savedCreatePanel').hidden=true;$('savedSettings').open=false}}
 edit.onsubmit=e=>{e.preventDefault();mutate({action:'edit',name:edit.elements.namedItem('name').value,description:edit.elements.namedItem('description').value},'Collection details saved.')}
 publish.onsubmit=e=>{e.preventDefault();mutate({action:'publish',accept:publish.elements.namedItem('accept').checked,showOnProfile:publish.elements.namedItem('showOnProfile').checked},'Submitted. Public access begins only after safety approval.')}
 $('savedProfileLink').onclick=()=>{const c=all.find(x=>x.id===current);if(c)mutate({action:'profileLink',value:!c.onProfile},c.onProfile?'Removed from your profile.':'Public collection added to your profile.')}
 $('savedPrivate').onclick=()=>mutate({action:'private'},'Collection is private; public links no longer reveal its contents.')
 $('savedDelete').onclick=()=>{if(confirm('Delete this collection? Your private saved posts will not be changed.'))mutate({action:'delete'},'Collection deleted.')}
 $('savedAddCandidate').onclick=()=>candidate&&mutate({action:'add',postId:candidate.id,key:candidate.key},'Post added to collection.')
 $('savedAddLibrary').onclick=()=>{const p=[...(saves||[]),...(reposts||[])].find(p=>p.key===library.value);if(p)mutate({action:'add',postId:p.id,key:p.key},'Post added to collection.')}
 function clear(){
  generation++;request?.abort();request=null;loaded=false;activeToken=null;all=[];saves=[];reposts=[];candidate=null;current=null
  $('savedWorkspace').hidden=true;$('savedFolderGrid').replaceChildren();$('savedItems').replaceChildren();$('savedDetailTitle').textContent='';$('savedCandidateTitle').textContent='';$('savedCandidatePrompt').textContent='';$('savedPublic').removeAttribute('href');$('savedCount').textContent='';$('savedVisibility').textContent='';library.replaceChildren();edit.reset();publish.reset();$('savedCreate').reset();$('savedCreatePanel').hidden=true;$('savedSettings').open=false
 }
 async function load(){
  clear();const t=token(),serial=generation,ref=hub.reference();referenceKey=JSON.stringify(ref)
  activeToken=t;$('savedGate').hidden=true;$('savedRetry').hidden=true;$('savedSignIn').hidden=false;$('savedSignIn').textContent='Sign in'
  $('savedSignIn').href='/account?returnTo='+encodeURIComponent(location.pathname+location.search)
  if(!t){$('savedGate').hidden=false;message('Sign in to organize your saved and reposted posts.');return}
  message('Loading your collections…')
  const controller=new AbortController();request=controller;const timer=setTimeout(()=>controller.abort(),12000)
  try{
   const d=await api({action:'mine',...ref},controller.signal)
   if(serial!==generation||token()!==t)return
   if(!Array.isArray(d.collections))throw Error('Collections temporarily unavailable.')
   all=d.collections;candidate=d.candidate;saves=d.saves??null;reposts=d.reposts??null;loaded=true;render();$('savedWorkspace').hidden=false;message('')
  }catch(e){
   if(serial!==generation||token()!==t)return
   $('savedGate').hidden=false;const gate=e.status===401||e.status===403;$('savedSignIn').hidden=!gate;$('savedSignIn').textContent=e.status===403?'Open Account':'Sign in';$('savedRetry').hidden=gate
   message(e.name==='AbortError'?'Collections temporarily unavailable. Try again.':e.message)
  }finally{clearTimeout(timer);if(request===controller)request=null}
 }
 $('savedRetry').onclick=load
 addEventListener('aempy:librarytab',e=>{if(e.detail.tab==='collections'&&(!loaded||token()!==activeToken||referenceKey!==JSON.stringify(hub.reference())))load()})
 addEventListener('aempy:librarysaveschanged',()=>{if(hub.active()==='collections')load();else clear()})
 addEventListener('storage',e=>{if(e.key===authKey||e.key===null){if(hub.active()==='collections')load();else clear()}})
 addEventListener('pagehide',e=>{if(e.persisted)clear()})
 addEventListener('pageshow',e=>{if(e.persisted&&hub.active()==='collections')load()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token()!==activeToken&&loaded){if(hub.active()==='collections')load();else clear()}})
 setInterval(()=>{if(loaded&&token()!==activeToken){if(hub.active()==='collections')load();else clear()}},30000)
 if(hub.active()==='collections')load()
})()
