;(()=>{
 const root=document.querySelector('[data-member-profile]');if(!root)return
 let reveal
 const about=root.querySelector('#profileAbout'),commentList=root.querySelector('#profileCommentList'),commentStatus=root.querySelector('#profileCommentStatus'),commentMore=root.querySelector('#profileCommentMore')
 let selected='',commentRows=[],cursor=null,commentLoaded=false,commentBusy=false,commentEpoch=0,aboutTrigger=null
 function closeAbout(){if(about?.open)about.close()}
 function openAbout(trigger){if(!about||about.open)return;aboutTrigger=trigger||document.activeElement;about.showModal();about.querySelector('#profileAboutClose')?.focus({preventScroll:true})}
 about?.querySelector('#profileAboutClose')?.addEventListener('click',closeAbout)
 about?.addEventListener('close',()=>{if(aboutTrigger?.isConnected)aboutTrigger.focus({preventScroll:true});aboutTrigger=null})
 function clearComments(){commentEpoch++;commentRows=[];cursor=null;commentLoaded=false;commentBusy=false;commentList?.replaceChildren();if(commentStatus)commentStatus.textContent='';if(commentMore)commentMore.hidden=true}
 function renderComments(){
  if(!commentList)return
  commentList.replaceChildren()
  for(const row of commentRows.sort((a,b)=>b.created-a.created)){
   if(typeof row.href!=='string'||!/^\/(watch|articles)\/[-\w]+\?comments=[-\w]+$/.test(row.href))continue
   const card=document.createElement('article');card.className='profileCommentCard'
   const meta=document.createElement('div');meta.className='profileCommentMeta'
   const link=document.createElement('a');link.href=row.href;link.textContent=row.postTitle
   const time=document.createElement('time');time.dateTime=new Date(row.created).toISOString();time.textContent=new Date(row.created).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
   meta.append('Commented on ',link,time)
   const message=document.createElement('p');message.textContent=row.message||'Attachment';card.append(meta,message)
   if(row.attachment&&row.message){const attachment=document.createElement('small');attachment.textContent='Includes attachment';card.append(attachment)}
   const discussion=document.createElement('a');discussion.href=row.href;discussion.className='profileCommentDiscussion';discussion.textContent='View discussion →';card.append(discussion)
   commentList.append(card)
  }
 }
 async function loadComments(){
  if(commentBusy||!commentStatus||!commentMore)return
  if(commentLoaded&&!cursor)return
  const epoch=commentEpoch;commentBusy=true;commentMore.hidden=true;commentStatus.textContent='Loading comments…'
  try{
   await window.aempyMemberReady;await window.aempyAgeReady
   if(epoch!==commentEpoch)return
   const session=window.aempyMemberSession?.()
   if(!session?.access_token){commentStatus.textContent='Comments are available to eligible signed-in adults.';return}
   const response=await fetch('/profile/'+encodeURIComponent(root.dataset.memberProfile)+'/comments'+(cursor?'?cursor='+encodeURIComponent(cursor):''),{cache:'no-store',headers:{Authorization:'Bearer '+session.access_token}})
   if(epoch!==commentEpoch||window.aempyMemberSession?.()?.user?.id!==session.user.id)return
   const data=await response.json()
   if(!response.ok){
    commentStatus.textContent=data.error||'Comments temporarily unavailable.'
    if(response.status!==403){commentMore.hidden=false;commentMore.textContent='Try again'}
    return
   }
   if(!Array.isArray(data.entries))throw Error()
   commentLoaded=true;cursor=typeof data.nextCursor==='string'?data.nextCursor:null
   commentRows.push(...data.entries.filter(x=>x&&typeof x.message==='string'&&typeof x.postTitle==='string'&&Number.isSafeInteger(x.created)&&x.created>0&&x.created<=8640000000000000))
   renderComments()
   commentStatus.textContent=commentRows.length?'':cursor?'No comments in this batch.':'No comments yet.'
   commentMore.hidden=!cursor;commentMore.textContent='Load more'
  }catch{if(epoch===commentEpoch){commentStatus.textContent='Comments temporarily unavailable.';commentMore.hidden=false;commentMore.textContent='Try again'}}
  finally{if(epoch===commentEpoch)commentBusy=false}
 }
 commentMore?.addEventListener('click',loadComments)
 addEventListener('storage',e=>{if(e.key===null||e.key===window.AEMPY_AUTH_CONFIG?.storageKey){clearComments();if(selected==='profileComments')loadComments()}})
 addEventListener('pagehide',clearComments)
 addEventListener('pageshow',e=>{if(e.persisted&&selected==='profileComments')loadComments()})
 const tabs=[...root.querySelectorAll('.memberTabs [data-profile-tab]')],panels=[...root.querySelectorAll('[data-profile-panel]')]
 function select(id,update=false){
  if(!panels.some(p=>p.id===id))id='profilePosts'
  selected=id;if(id==='profileComments'&&!commentLoaded)loadComments()
  if(id!=='profilePosts')reveal?.close(false)
  for(const panel of panels){panel.hidden=panel.id!==id;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',panel.id+'Tab')}
  tabs.forEach(a=>{const on=a.dataset.profileTab===id;a.id=a.dataset.profileTab+'Tab';a.setAttribute('role','tab');a.setAttribute('aria-controls',a.dataset.profileTab);a.setAttribute('aria-selected',String(on));a.tabIndex=on?0:-1;if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')})
  if(update&&location.hash!=='#'+id)history.replaceState(null,'',location.pathname+location.search+'#'+id)
  {
   const current=tabs.find(a=>a.dataset.profileTab===id),strip=root.querySelector('.memberTabs')
   if(current&&strip){
    const a=current.getBoundingClientRect(),b=strip.getBoundingClientRect()
    if(a.left<b.left||a.right>b.right)strip.scrollLeft+=a.left<b.left?a.left-b.left:a.right-b.right
   }
  }
 }
 root.querySelector('.memberTabs').setAttribute('role','tablist')
 root.addEventListener('click',e=>{const aAbout=e.target.closest('[data-profile-about]');if(aAbout&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();closeMore();openAbout(aAbout.closest('#profileMore')?root.querySelector('#profileMore summary'):aAbout);return}const a=e.target.closest('[data-profile-tab]');if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();select(a.dataset.profileTab,true)}})
 root.querySelector('.memberTabs').addEventListener('keydown',e=>{
  const current=tabs.indexOf(e.target);if(current<0)return
  const next=e.key==='ArrowRight'?(current+1)%tabs.length:e.key==='ArrowLeft'?(current+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:null
  if(next===null)return;e.preventDefault();select(tabs[next].dataset.profileTab,true);tabs[next].focus()
 })
 function fromHash(){const hash=location.hash.slice(1);if(hash==='profileAbout'){select('profilePosts');openAbout(root.querySelector('.memberJoined'));return}if(hash==='profileMedia'||hash==='profileCollections'){select('profilePosts',true);return}select(hash)}
 addEventListener('hashchange',fromHash)
 fromHash()
 reveal=window.mountBrowseSearch?.(document.getElementById('profilePostsSearchPanel'),{label:'Search profile posts',input:document.getElementById('profileSearch'),beforeOpen:()=>select('profilePosts',true)})
 function accountLabel(){const link=document.querySelector('header .memberLink');if(link)link.textContent=window.aempyMemberSession?.()?'Account':'Sign in'}
 Promise.resolve(window.aempyMemberReady).then(accountLabel)
 addEventListener('storage',accountLabel)
 for(const img of root.querySelectorAll('.memberPostMedia img')){
  const fallback=()=>{img.hidden=true}
  img.addEventListener('error',fallback,{once:true})
  if(img.complete&&!img.naturalWidth)fallback()
 }
 const share=document.getElementById('profileShare'),status=document.getElementById('profileShareStatus'),more=document.getElementById('profileMore')
 const profileUrl=()=>location.origin+location.pathname
 function closeMore(focus=false){if(more?.open){more.open=false;if(focus)more.querySelector('summary')?.focus()}}
 async function copyLink(){
  closeMore(true);const url=profileUrl()
  try{await navigator.clipboard.writeText(url);status.textContent='Profile link copied.'}catch{status.replaceChildren();const input=document.createElement('input');input.value=url;input.readOnly=true;input.setAttribute('aria-label','Profile link');status.append(input);input.select()}
 }
 async function shareProfile(){
  closeMore(true);const url=profileUrl()
  try{if(navigator.share){await navigator.share({title:document.title,url});status.textContent='';return}}catch(e){if(e?.name==='AbortError')return}
  await copyLink()
 }
 share?.addEventListener('click',shareProfile)
 root.querySelector('[data-profile-share]')?.addEventListener('click',shareProfile)
 document.getElementById('profileCopyLink')?.addEventListener('click',copyLink)
 document.addEventListener('click',e=>{if(more?.open&&!more.contains(e.target))closeMore()})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&more?.open){e.preventDefault();closeMore(true)}})
 // An owner can select one pinned post from the Posts timeline. The server
 // verifies current ownership and age eligibility before changing storage.
 let pinBusy=false
 function closePostMenus(except){for(const menu of root.querySelectorAll('.memberPostMore[open]'))if(menu!==except)menu.open=false}
 root.addEventListener('click',async e=>{
  const button=e.target.closest('[data-profile-pin]');if(!button)return
  const menu=button.closest('.memberPostMore')
  if(!menu||menu.hidden||pinBusy)return
  const session=window.aempyMemberSession?.();if(!session?.access_token)return
  pinBusy=true;button.disabled=true;const label=button.querySelector('span'),previous=label.textContent;label.textContent='Saving…'
  const note=document.getElementById('profilePinStatus');if(note){note.hidden=true;note.textContent=''}
  try{
   const response=await fetch('/profile/'+encodeURIComponent(root.dataset.memberProfile)+'/pin',{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:button.dataset.profilePin,postId:button.dataset.postId,created:Number(button.dataset.postCreated)})})
   const data=await response.json().catch(()=>null)
   if(window.aempyMemberSession?.()?.user?.id!==session.user.id)return
   if(!response.ok||!data?.ok)throw Error(data?.error||'Could not update your pinned post.')
   const url=new URL(location.href);for(const key of ['page','type','q','repostPage'])url.searchParams.delete(key);url.hash='profilePosts'
   history.replaceState(history.state,'',url.pathname+url.search+url.hash);location.reload()
  }catch(err){
   if(note){note.textContent=err.message||'Could not update pinned post.';note.hidden=false;note.scrollIntoView({block:'nearest'})}
   menu.open=false
  }finally{pinBusy=false;button.disabled=false;label.textContent=previous}
 })
 document.addEventListener('click',e=>{closePostMenus(e.target.closest('.memberPostMore'))})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){const menu=root.querySelector('.memberPostMore[open]');if(menu){e.preventDefault();closePostMenus();menu.querySelector('summary')?.focus({preventScroll:true})}}})

})()
