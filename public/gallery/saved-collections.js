;(async()=>{
 await window.aempyMemberReady
 const initialMember=window.aempyMemberSession?.()?.user?.id||null
 addEventListener('storage',e=>{if((e.key==='sb-fyiygeejsylbthfcddgi-auth-token'||e.key===null)&&(window.aempyMemberSession?.()?.user?.id||null)!==initialMember){document.documentElement.style.visibility='hidden';location.reload()}})

 window.setupPostNavigation?.()
 const $=id=>document.getElementById(id),token=()=>{try{return window.memberToken?.()||JSON.parse(localStorage.getItem('sb-fyiygeejsylbthfcddgi-auth-token')||'null')?.access_token}catch{return null}}
 const q=new URLSearchParams(location.search),reference={postId:q.get('post'),key:q.get('key')}
 let all=[],saves=[],reposts=[],candidate=null,current=null,busy=false
 const select=$('savedSelect'),editor=$('savedEditor'),status=$('savedStatus'),edit=$('savedEdit'),library=$('savedLibrary'),publish=$('savedPublish')
 function message(s){status.textContent=s}
 async function api(body){
  const t=token();if(!t)throw Error('Sign in to manage collections.')
  const r=await fetch('/collections/saved-api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify(body),cache:'no-store'})
  const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Could not update the collection. Try again.')
  return d
 }
 const addOption=(target,value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;target.append(o)}
 function render(){
  select.replaceChildren();addOption(select,'','Choose a collection…')
  for(const c of all)addOption(select,c.id,c.name+' · '+c.items.length+' '+(c.items.length===1?'post':'posts')+(c.status==='approved'?' · Public':''))
  if(!all.some(c=>c.id===current))current=all[0]?.id||null
  select.value=current||''
  const c=all.find(x=>x.id===current);editor.hidden=!c;if(!c){$('newCollectionPanel').open=true;return}
  const locked=c.status==='hidden',alwaysPrivate=c.alwaysPrivate===true||c.kind==='saved',automatic=['saved','reposts'].includes(c.kind)
  $('savedAutomatic').hidden=!automatic
  $('savedAutomatic').textContent=automatic?(alwaysPrivate?'Always-private collection · New ':'Automatic collection · New ')+(c.kind==='saved'?'saves':'reposts')+' appear here. Move posts elsewhere to organize without undoing the original action.':''
  $('savedDelete').hidden=automatic
  const labels={private:'Private · Only you',pending:'Pending safety review · Not yet public',approved:'Approved · Public collection',hidden:'Restricted · Not public'}
  $('savedVisibility').textContent=alwaysPrivate?'Always private · Only you':labels[c.status]||'Private'
  edit.elements.namedItem('name').value=c.name;edit.elements.namedItem('description').value=c.description
  for(const f of edit.querySelectorAll('input,textarea,button'))f.disabled=locked
  $('savedPrivate').hidden=alwaysPrivate||!['approved','pending'].includes(c.status)
  $('savedPublic').hidden=alwaysPrivate||!c.href;if(c.href)$('savedPublic').href=c.href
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
   row.className='savedItem';row.append(info,b)
   const targets=all.filter(target=>target.id!==c.id&&target.status!=='hidden')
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
   const source=current
   const d=await api({...body,...(body.action==='create'?{}:{id:source})})
   if(Array.isArray(d.collections)){const changedPublic=d.collections.some(c=>all.some(old=>old.id===c.id&&old.status!=='private'&&c.status==='private'));all=d.collections;current=source;message(success+(changedPublic?' Changed collections are private until resubmitted.':''))}
   else if(d.collection){const before=all.find(c=>c.id===d.collection.id);all=all.filter(c=>c.id!==d.collection.id);all.push(d.collection);all.sort((a,b)=>Number(a.kind==='custom')-Number(b.kind==='custom'));current=d.collection.id;message(success+(body.action!=='private'&&before&&before.status!=='private'&&d.collection.status==='private'?' Collection is private until resubmitted.':''))}
   else if(d.deleted){all=all.filter(c=>c.id!==current);current=null;message(success)}
   render()
  }catch(e){message(e.message)}
  finally{busy=false}
 }
 select.onchange=()=>{current=select.value||null;render()}
 $('savedCreate').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;await mutate({action:'create',name:f.elements.namedItem('name').value,description:f.elements.namedItem('description').value},'Private collection created. Choose posts to add.');$('newCollectionPanel').open=false}
 edit.onsubmit=e=>{e.preventDefault();mutate({action:'edit',name:edit.elements.namedItem('name').value,description:edit.elements.namedItem('description').value},'Collection details saved.')}
 publish.onsubmit=e=>{e.preventDefault();mutate({action:'publish',accept:publish.elements.namedItem('accept').checked,showOnProfile:publish.elements.namedItem('showOnProfile').checked},'Submitted. Public access begins only after safety approval.')}
 $('savedProfileLink').onclick=()=>{const c=all.find(x=>x.id===current);if(c)mutate({action:'profileLink',value:!c.onProfile},c.onProfile?'Removed from your profile.':'Public collection added to your profile.')}
 $('savedPrivate').onclick=()=>mutate({action:'private'},'Collection is private; public links no longer reveal its contents.')
 $('savedDelete').onclick=()=>{if(confirm('Delete this collection? Your private saved posts will not be changed.'))mutate({action:'delete'},'Collection deleted.')}
 $('savedAddCandidate').onclick=()=>candidate&&mutate({action:'add',postId:candidate.id,key:candidate.key},'Post added to collection.')
 $('savedAddLibrary').onclick=()=>{const p=[...(saves||[]),...(reposts||[])].find(p=>p.key===library.value);if(p)mutate({action:'add',postId:p.id,key:p.key},'Post added to collection.')}
 $('savedSignIn').href='/account?returnTo='+encodeURIComponent('/collections/manage'+location.search)
 if(!token()){$('savedGate').hidden=false;message('Sign in to organize your saved and reposted posts.');return}
 api({action:'mine',...reference}).then(d=>{all=d.collections||[];candidate=d.candidate;saves=d.saves;reposts=d.reposts===undefined?[]:d.reposts;render();$('savedWorkspace').hidden=false;message('Your collection library is ready.')}).catch(e=>{message(e.message);$('savedGate').hidden=false})
})()
