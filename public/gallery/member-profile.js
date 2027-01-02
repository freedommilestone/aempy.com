;(()=>{
 const root=document.querySelector('[data-member-profile]');if(!root)return
 let reveal
 const tabs=[...root.querySelectorAll('.memberTabs [data-profile-tab]')],panels=[...root.querySelectorAll('[data-profile-panel]')]
 function select(id,update=false){
  if(!panels.some(p=>p.id===id))id='profilePosts'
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
 root.addEventListener('click',e=>{const a=e.target.closest('[data-profile-tab]');if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();select(a.dataset.profileTab,true)}})
 root.querySelector('.memberTabs').addEventListener('keydown',e=>{
  const current=tabs.indexOf(e.target);if(current<0)return
  const next=e.key==='ArrowRight'?(current+1)%tabs.length:e.key==='ArrowLeft'?(current+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:null
  if(next===null)return;e.preventDefault();select(tabs[next].dataset.profileTab,true);tabs[next].focus()
 })
 addEventListener('hashchange',()=>select(location.hash.slice(1)))
 select(location.hash.slice(1))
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
 more?.querySelector('[data-profile-tab]')?.addEventListener('click',()=>closeMore(true))
 document.addEventListener('click',e=>{if(more?.open&&!more.contains(e.target))closeMore()})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&more?.open){e.preventDefault();closeMore(true)}})
})()
