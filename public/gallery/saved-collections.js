;(()=>{
 window.setupPostNavigation?.()
 const $=id=>document.getElementById(id),token=()=>{try{return window.memberToken?.()||JSON.parse(localStorage.getItem('sb-fyiygeejsylbthfcddgi-auth-token')||'null')?.access_token}catch{return null}}
 const q=new URLSearchParams(location.search),reference={postId:q.get('post'),key:q.get('key')}
 let all=[],saves=[],candidate=null,current=null,busy=false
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
  for(const c of all)addOption(select,c.id,c.name)
  if(!all.some(c=>c.id===current))current=all[0]?.id||null
  select.value=current||''
  const c=all.find(x=>x.id===current);editor.hidden=!c;if(!c)return
  const locked=c.status==='hidden'
  const labels={private:'Private · Only you',pending:'Pending safety review · Not yet public',approved:'Approved · Public collection',hidden:'Restricted · Not public'}
  $('savedVisibility').textContent=labels[c.status]||'Private'
  edit.elements.namedItem('name').value=c.name;edit.elements.namedItem('description').value=c.description
  for(const f of edit.querySelectorAll('input,textarea,button'))f.disabled=locked
  $('savedPrivate').hidden=!['approved','pending'].includes(c.status)
  $('savedPublic').hidden=!c.href;if(c.href)$('savedPublic').href=c.href
  publish.hidden=c.status!=='private';publish.elements.namedItem('accept').checked=false
  $('savedEligibility').textContent=c.canPublish?'All selected posts are eligible for review.':'Add 3 guest-safe posts from at least 2 creators and remove any unavailable posts.'
  publish.querySelector('button').disabled=!c.canPublish
  const existing=new Set(c.items.map(p=>p.key))
  $('savedCandidate').hidden=locked||!candidate||existing.has(candidate.key)
  $('savedCandidateTitle').textContent=candidate?candidate.title:''
  library.replaceChildren();addOption(library,'','Choose saved post…')
  for(const p of saves||[])if(!existing.has(p.key))addOption(library,p.key,p.title+' · '+p.channel)
  const noOptions=library.options.length<=1
  $('savedAddLibrary').disabled=locked||noOptions;library.disabled=locked||noOptions
  $('savedLibraryHint').textContent=saves===null?'Your private saved list is temporarily unavailable.':noOptions?'No other eligible posts in your private saved list. Use More → Add to collection on any post.':'Only you can see your saved list.'
  $('savedCount').textContent='('+c.items.length+'/50)'
  $('savedItems').replaceChildren()
  for(const p of c.items){
   const row=document.createElement('div'),info=document.createElement('div'),a=document.createElement(p.href?'a':'strong'),small=document.createElement('small'),b=document.createElement('button')
   a.textContent=p.title;if(p.href)a.href=p.href;small.textContent=p.channel;info.append(a,small)
   b.textContent='Remove';b.type='button';b.className='repostSecondary';b.disabled=locked;b.onclick=()=>mutate({action:'remove',postId:p.id,key:p.key},'Post removed.')
   row.append(info,b);$('savedItems').append(row)
  }
 }
 async function mutate(body,success){
  if(busy)return
  busy=true
  try{
   const d=await api({...body,...(body.action==='create'?{}:{id:current})})
   if(d.collection){const before=all.find(c=>c.id===d.collection.id);all=all.filter(c=>c.id!==d.collection.id);all.push(d.collection);current=d.collection.id;message(success+(before&&before.status!=='private'&&d.collection.status==='private'?' Collection is private until resubmitted.':''))}
   else if(d.deleted){all=all.filter(c=>c.id!==current);current=null;message(success)}
   render()
  }catch(e){message(e.message)}
  finally{busy=false}
 }
 select.onchange=()=>{current=select.value||null;render()}
 $('savedCreate').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;await mutate({action:'create',name:f.elements.namedItem('name').value,description:f.elements.namedItem('description').value},'Private collection created. Choose posts to add.')}
 edit.onsubmit=e=>{e.preventDefault();mutate({action:'edit',name:edit.elements.namedItem('name').value,description:edit.elements.namedItem('description').value},'Collection details saved.')}
 publish.onsubmit=e=>{e.preventDefault();mutate({action:'publish',accept:publish.elements.namedItem('accept').checked},'Submitted. Public access begins only after safety approval.')}
 $('savedPrivate').onclick=()=>mutate({action:'private'},'Collection is private; public links no longer reveal its contents.')
 $('savedDelete').onclick=()=>{if(confirm('Delete this collection? Your private saved posts will not be changed.'))mutate({action:'delete'},'Collection deleted.')}
 $('savedAddCandidate').onclick=()=>candidate&&mutate({action:'add',postId:candidate.id,key:candidate.key},'Post added to collection.')
 $('savedAddLibrary').onclick=()=>{const p=saves?.find(p=>p.key===library.value);if(p)mutate({action:'add',postId:p.id,key:p.key},'Post added to collection.')}
 $('savedSignIn').href='/account?returnTo='+encodeURIComponent('/collections/manage'+location.search)
 if(!token()){$('savedGate').hidden=false;message('Sign in to organize your private saved posts.');return}
 api({action:'mine',...reference}).then(d=>{all=d.collections||[];candidate=d.candidate;saves=d.saves;render();$('savedWorkspace').hidden=false;message('Choose or create a collection.')}).catch(e=>{message(e.message);$('savedGate').hidden=false})
})()
