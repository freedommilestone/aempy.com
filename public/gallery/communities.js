;(async()=>{
 await window.aempyMemberReady
 const initialMember=window.aempyMemberSession?.()?.user?.id||null
 addEventListener('storage',e=>{if((e.key==='sb-fyiygeejsylbthfcddgi-auth-token'||e.key===null)&&(window.aempyMemberSession?.()?.user?.id||null)!==initialMember){document.documentElement.style.visibility='hidden';location.reload()}})

 const $=id=>document.getElementById(id),page=document.body.dataset.communityPage,slug=document.body.dataset.communitySlug
 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
 const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100)
 const price=c=>c.mode==='free'?'Free to join':money(c.priceCents)+'/month · checkout not open'
 const token=()=>{try{return JSON.parse(localStorage.getItem('sb-fyiygeejsylbthfcddgi-auth-token')||'null')?.access_token}catch{return null}}
 const status=(msg)=>{$('communityStatus').textContent=msg}
 const api=async body=>{
  const t=token();if(!t)throw Error('Sign in to use communities.')
  const r=await fetch('/communities/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify(body),cache:'no-store'})
  const data=await r.json().catch(()=>null)
  if(!r.ok||!data)throw Error(data?.error||'Could not connect to communities.')
  return data
 }
 window.setupPostNavigation?.()
 document.querySelector('a[href="/communities"]')?.setAttribute('aria-current','page')
 const card=c=>'<article class="communityCard"><a class="communityCardLink" href="/communities/'+esc(c.slug)+'"><div class="communityCardArt"><span aria-hidden="true">◎</span><span class="communityBadge">'+esc(c.category)+'</span></div><div class="communityCardText"><h2>'+esc(c.name)+'</h2><p>'+esc(c.description)+'</p><div class="communityMeta"><span>'+esc(c.role||'Community')+'</span><span>'+esc(price(c))+'</span>'+(c.archived?'<span>Archived</span>':c.review==='hidden'?'<span>Restricted</span>':'')+'</div></div></a></article>'
 if(page==='directory'){
  const filter=()=>{
   const search=$('communitySearch').value.trim().toLowerCase(),category=$('communityCategory').value,mode=$('communityMode').value
   let n=0
   for(const el of document.querySelectorAll('[data-community-card]')){const on=(!search||el.textContent.toLowerCase().includes(search))&&(!category||el.dataset.category===category)&&(!mode||el.dataset.mode===mode);el.hidden=!on;if(on)n++}
   $('communityCount').textContent=n+' listed';$('communityEmpty').hidden=n>0
  }
  $('communitySearch').addEventListener('input',filter);$('communityCategory').onchange=filter;$('communityMode').onchange=filter
  let reveal
  const switchTab=async mine=>{
   if(mine)reveal?.close(false)
   $('communityBrowse').hidden=mine;$('communityMine').hidden=!mine
   $('browseCommunities').setAttribute('aria-pressed',String(!mine));$('myCommunities').setAttribute('aria-pressed',String(mine))
   if(mine){
    $('communityMineCards').textContent='Loading…'
    try{const {communities}=await api({action:'mine'});$('communityMineCards').innerHTML=communities.length?communities.map(card).join(''):'<div class="communityEmpty"><h2>No communities yet</h2><a class="communitySecondary" href="/communities/create">Create your first community</a></div>'}
    catch(e){$('communityMineCards').innerHTML='<div class="communityEmpty"><p>'+esc(e.message)+'</p><a class="communityPrimary" href="/account">Open account</a></div>'}
   }
  }
  $('browseCommunities').onclick=()=>switchTab(false);$('myCommunities').onclick=()=>switchTab(true)
  reveal=window.mountBrowseSearch?.($('communitySearchPanel'),{label:'Search communities',input:$('communitySearch'),beforeOpen:()=>switchTab(false)})
  if(new URLSearchParams(location.search).get('view')==='mine')switchTab(true)
  return
 }
 let info=null,busy=false
 const modeForm=$('communitySettings')
 function showPrice(mode){$('communityPrice').hidden=mode!=='paid';modeForm.elements.price.required=mode==='paid'}
 if(modeForm){
  if(page==='create'){
   const name=modeForm.elements.name,sl=modeForm.elements.slug
   let edited=false;sl.oninput=()=>{edited=true}
   name.oninput=()=>{if(!edited)sl.value=name.value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40).replace(/-$/,'')}
   modeForm.onchange=()=>showPrice(modeForm.elements.mode.value);showPrice('free')
   if(!token())$('communityAuthNote').innerHTML='You need an adult account to create a community. <a href="/account">Sign in or sign up →</a>'
  }
  modeForm.onsubmit=async ev=>{
   ev.preventDefault()
   const f=modeForm.elements,mode=page==='create'?f.mode.value:info?.mode
   const body={action:page==='create'?'create':'settings',slug:page==='create'?f.slug.value:slug,name:f.name.value,category:f.category.value,description:f.description.value,rules:f.rules.value,mode,priceCents:mode==='paid'?Math.round(Number(f.price.value)*100):0,accept:f.accept.checked}
   await act(body,data=>{if(page==='create')location.assign('/communities/'+data.community.slug);else{render(data.community);status('Settings saved. Listing will be reviewed again.')}})
  }
 }
 async function act(body,onSuccess){
  if(busy)return;busy=true
  const buttons=[...document.querySelectorAll('.communityMain button')].filter(b=>!b.disabled);buttons.forEach(b=>b.disabled=true)
  try{const data=await api(body);if(onSuccess)onSuccess(data);else if(data.community)render(data.community);status(body.action==='report'?'Report sent to Aempy.':body.action==='join'?'You have joined.':body.action==='leave'?'You have left the community.':body.action==='post'?'Published to members.':body.action==='archive'?'Community visibility updated.':body.action==='read'?'':'Changes saved.')}
  catch(e){status(e.message)}finally{busy=false;buttons.forEach(b=>b.disabled=false)}
 }
 if(page!=='detail'||!slug)return
 const actions=$('communityJoinActions')
 const reasons=['Spam or scam','Harassment or hate','Copyright concern','Sexual or unsafe content','Threat or violence','Other policy concern']
 const author=p=>'<div class="communityAuthor"><a href="/profile/'+esc(p.author.id)+'"><strong>'+esc(p.author.name)+'</strong> · @'+esc(p.author.username)+'</a> · '+esc(new Date(p.created).toLocaleDateString())+'</div>'
 const postActions=(p,thread=false)=>'<div class="communityActions">'+(thread?'<button class="communitySecondary" data-reply="'+esc(p.id)+'">Reply</button>':'')+(p.canRemove?'<button class="communitySecondary" data-remove="'+esc(p.id)+'">Remove</button>':'')+'<button class="communitySecondary" data-report="'+esc(p.id)+'">Report</button></div>'
 const reportForm=id=>'<form class="communityActions" data-report-form="'+esc(id)+'" hidden><label>Reason<select name="reason">'+reasons.map(r=>'<option>'+esc(r)+'</option>').join('')+'</select></label><button class="communitySecondary">Send report</button></form>'
 function render(c){
  info=c
  const active=!c.archived&&c.review!=='hidden',member=active&&!!c.role,manager=member&&['owner','moderator'].includes(c.role),owner=c.role==='owner'
  $('communityPublicInfo').innerHTML='<div class="communityDetailHero"><div class="communityDetailIcon" aria-hidden="true">◎</div><div><span class="communityEyebrow">'+esc(c.category)+'</span><h1>'+esc(c.name)+'<span>.</span></h1><p class="communityMeta">'+esc(c.memberCount)+' '+(c.memberCount===1?'member':'members')+' · '+esc(price(c))+'</p><p>Created by <a href="/profile/'+esc(c.owner.id)+'">'+esc(c.owner.name)+' (@'+esc(c.owner.username)+')</a></p><p>'+esc(c.description)+'</p></div></div><div class="communityPanel"><h2>Community rules</h2><p class="communityText">'+esc(c.rules)+'</p></div>'
  $('communityJoinMessage').textContent=!active?(c.archived?'This community is archived.':'This community is restricted by Aempy moderation.'):c.banned?'Membership is unavailable.':member?(owner?'You own this community.':c.role==='moderator'?'You are a moderator.':'You are a member.'):(c.mode==='paid'?'Paid memberships are not available yet. No charge can be made.':'Join this community for free to see member discussions.')
  actions.innerHTML=!active||c.banned||owner?'':member?'<button class="communitySecondary" data-action="leave">Leave community</button>':c.mode==='free'?'<button class="communityPrimary" data-action="join">Join for free</button>':'<button class="communitySecondary" disabled>Paid memberships coming later</button>'
  $('communityMemberArea').hidden=!member;$('communityManage').hidden=!manager&&!owner;$('communityOwnerSettings').hidden=!owner;$('communityReport').hidden=!active
  $('communityPosts').innerHTML=member?(c.posts.filter(p=>!p.replyTo).map(p=>'<article class="communityPostCard">'+author(p)+'<h3>'+esc(p.title)+'</h3><p class="communityText">'+esc(p.body)+'</p>'+postActions(p,true)+reportForm(p.id)+c.posts.filter(q=>q.replyTo===p.id).slice().reverse().map(q=>'<div class="communityReply">'+author(q)+'<p class="communityText">'+esc(q.body)+'</p>'+postActions(q)+reportForm(q.id)+'</div>').join('')+'<form data-reply-form="'+esc(p.id)+'" class="communityForm" hidden><label>Your reply<textarea name="body" required minlength="5" maxlength="2500" rows="2"></textarea></label><button class="communitySecondary">Post reply</button></form></article>').join('')||'<div class="communityEmpty"><h2>No discussions yet</h2><p>Start the conversation with your first post.</p></div>'):''
  $('communityReview').textContent=c.review==='pending'?'Listing pending review':c.review==='approved'?'Public listing approved':'Restricted'
  if(owner){
   const f=modeForm.elements;f.name.value=c.name;f.category.value=c.category;f.description.value=c.description;f.rules.value=c.rules;f.price.value=c.priceCents/100;f.accept.checked=false
   $('currentMode').textContent=c.mode==='free'?'Free membership · mode fixed at creation':'Planned paid membership · mode fixed at creation';showPrice(c.mode)
   modeForm.hidden=!active
   $('communityArchive').hidden=c.review==='hidden';$('communityArchive').textContent=c.archived?'Restore community':'Archive community'
  }
  $('communityMembers').innerHTML=manager?c.members.map(m=>'<div class="communityMemberRow"><div><strong>'+esc(m.name)+'</strong><small>@'+esc(m.username)+' · '+esc(m.role)+'</small></div>'+(owner&&m.role!=='owner'?'<div class="communityActions"><button class="communitySecondary" data-role="'+esc(m.id)+'" data-next-role="'+(m.role==='member'?'moderator':'member')+'">'+(m.role==='member'?'Make moderator':'Remove moderator')+'</button><button class="communitySecondary" data-kick="'+esc(m.id)+'">Remove member</button></div>':'')+'</div>').join(''):''
  $('communityReports').innerHTML=manager?(c.reports.map(r=>'<div class="communityMemberRow"><span>'+esc(r.reason)+' · '+(r.postId?'Discussion report':'Community report')+'</span>'+(r.postId&&c.posts.some(p=>p.id===r.postId&&p.canRemove)?'<button class="communitySecondary" data-remove="'+esc(r.postId)+'">Remove reported post</button>':'')+'</div>').join('')||'<p>No open reports.</p>'):''
 }
 $('communityPost').onsubmit=ev=>{ev.preventDefault();const f=ev.target;act({action:'post',slug,title:f.elements.title.value,body:f.elements.body.value},data=>{render(data.community);f.reset()})}
 $('communityReport').onsubmit=ev=>{ev.preventDefault();act({action:'report',slug,reason:ev.target.elements.reason.value})}
 $('communityArchive').onclick=()=>{if(info&&(info.archived||confirm('Archive this space? Members will lose access until you restore it.')))act({action:'archive',slug,value:!info.archived})}
 document.querySelector('.communityMain').addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b||!info)return
  if(b.dataset.action){if(b.dataset.action!=='leave'||confirm('Leave this community?'))act({action:b.dataset.action,slug});return}
  if(b.dataset.remove){if(confirm('Remove this discussion or reply?'))act({action:'removePost',slug,postId:b.dataset.remove});return}
  if(b.dataset.role){act({action:'memberRole',slug,memberId:b.dataset.role,role:b.dataset.nextRole});return}
  if(b.dataset.kick){if(confirm('Remove and block this member from rejoining?'))act({action:'removeMember',slug,memberId:b.dataset.kick});return}
  if(b.dataset.reply){const form=document.querySelector('[data-reply-form="'+CSS.escape(b.dataset.reply)+'"]');form.hidden=!form.hidden;if(!form.hidden)form.elements.body.focus()}
  if(b.dataset.report){const form=document.querySelector('[data-report-form="'+CSS.escape(b.dataset.report)+'"]');form.hidden=!form.hidden;if(!form.hidden)form.elements.reason.focus()}
 })
 $('communityPosts').addEventListener('submit',ev=>{
  const f=ev.target;ev.preventDefault()
  if(f.dataset.replyForm)act({action:'post',slug,replyTo:f.dataset.replyForm,body:f.elements.body.value})
  if(f.dataset.reportForm)act({action:'report',slug,postId:f.dataset.reportForm,reason:f.elements.reason.value},()=>{f.hidden=true})
 })
 if(token())act({action:'read',slug})
 // No member data is cached or included in server HTML; refresh after bfcache navigation.
 addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()})
})()
