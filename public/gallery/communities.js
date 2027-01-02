;(async()=>{
 const authKey=window.AEMPY_AUTH_CONFIG?.storageKey||'sb-fyiygeejsylbthfcddgi-auth-token'
 const savedSession=()=>{try{return JSON.parse(localStorage.getItem(authKey)||'null')}catch{return null}}
 // Stored identity is only a loading/change hint; the API verifies every request.
 const identity=()=>savedSession()?.user?.id||null
 const initialMember=identity()
 let switching=false
 addEventListener('storage',e=>{if((e.key===authKey||e.key===null)&&identity()!==initialMember){switching=true;document.documentElement.style.visibility='hidden';location.reload()}})
 await Promise.resolve(window.aempyMemberReady).catch(()=>{})

 const $=id=>document.getElementById(id),page=document.body.dataset.communityPage,slug=document.body.dataset.communitySlug
 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
 const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100)
 const notifyPartyChange=()=>{try{localStorage.setItem('aempy-party-refresh',String(Date.now()))}catch{}}
 const unreadBadge=n=>Number.isInteger(n)&&n>0?'<span class="partyUnread" aria-label="'+n+' unread discussions">'+(n>99?'99+':n)+'</span>':''
 const calendarTime=start=>new Date(start).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
 const price=c=>c.mode==='free'?'Free to join':money(c.priceCents)+'/month · checkout not open'
 const token=()=>{const session=savedSession();return session?.user?.id&&session?.expires_at>Date.now()/1000&&typeof session.access_token==='string'?session.access_token:null}
 let statusTimer;const status=(msg)=>{clearTimeout(statusTimer);$('communityStatus').textContent=msg;if(/^(Joined the community|Invitation sent|You have joined|You have left|Published to members|Changes saved|Report sent|Play date scheduled|Play date updated|Play date cancelled|RSVP saved)/.test(msg))statusTimer=setTimeout(()=>{$('communityStatus').textContent=''},4000)}
 const api=async(body,retry=true)=>{
  const t=token(),user=identity();if(!t||switching)throw Object.assign(Error('Sign in to use communities.'),{status:401})
  const r=await fetch('/communities/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify(body),cache:'no-store',signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(12000):undefined})
  const data=await r.json().catch(()=>null)
  if(switching||identity()!==user)throw Object.assign(Error('Account changed. Refresh to continue.'),{status:401})
  // A read for the same signed-in account can survive token renewal. Never
  // automatically replay a membership mutation or accept a different user.
  if(body.action==='mine'&&r.status===401&&retry){
   await window.aempyRestoreMember?.().catch(()=>{})
   if(!switching&&identity()===user&&token()&&token()!==t)return api(body,false)
  }
  if(body.action!=='mine'&&token()!==t)throw Error('Session renewed. Try again.')
  if(!r.ok||!data)throw Object.assign(Error(data?.error||'Could not connect to communities.'),{status:r.status})
  return data
 }
 window.setupPostNavigation?.()
 addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()})
 document.querySelector('a[href="/communities"]')?.setAttribute('aria-current','page')
 const card=(c,parent='')=>'<article class="communityCard"><a class="communityCardLink" href="/communities/'+esc(c.slug)+'"><div class="communityCardArt"><span aria-hidden="true">◎</span><span class="communityBadge">'+esc(c.category)+'</span></div><div class="communityCardText"><h2>'+esc(c.name)+'</h2>'+(parent?'<small class="partyTitleLabel">'+esc(parent)+'</small>':'')+'<p>'+esc(c.description)+'</p>'+(c.nextPlayDate?'<small class="partyDateNext">Next: '+esc(calendarTime(c.nextPlayDate.start))+'</small>':'')+'<div class="communityMeta"><span>'+esc(Number.isInteger(c.memberCount)?c.memberCount+' '+(c.memberCount===1?'member':'members'):c.role||'Party')+'</span><span>'+esc(price(c))+'</span>'+(c.role?'<span>'+esc(c.role)+'</span>':'')+(c.visibility==='invite'?'<span>Invite-only</span>':'')+(c.invited?'<span>Invited</span>':'')+(c.archived?'<span>Archived</span>':c.review==='hidden'?'<span>Restricted</span>':'')+'</div></div></a></article>'
 const titleHref=key=>'/communities/title/'+encodeURIComponent(key)
 const validTitle=t=>t&&/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(t.key)&&typeof t.name==='string'
 const art=t=>{try{const u=new URL(t.art,location.origin);if(u.protocol==='https:'&&(u.origin===location.origin||['static-cdn.jtvnw.net','cdn.cloudflare.steamstatic.com','shared.akamai.steamstatic.com','cdn.akamai.steamstatic.com','images.squarespace-cdn.com','www.ghibli.jp','lumiere-a.akamaihd.net','dw9to29mmj727.cloudfront.net','www.toei-animation.com'].includes(u.hostname)))return '<img src="'+esc(t.art)+'" loading="lazy" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">'}catch{}return ''}
 if(page==='directory'){
  const panel=$('communitySearchPanel'),input=$('communitySearch'),suggestions=$('communitySuggestions'),results=$('communitySearchResults')
  const groups=$('communityMineCards'),parties=$('partyMineCards'),invites=$('partyInvitations'),state=$('groupState')
  const data=JSON.parse($('communityDirectoryData').textContent||'[]')
  const validEntry=t=>t&&typeof t.name==='string'&&typeof t.key==='string'&&typeof t.label==='string'&&typeof t.href==='string'&&(t.kind==='community'&&/^\/communities\/title\/(game|show)%3A[a-z0-9][a-z0-9-]{0,99}$/i.test(t.href)||t.kind==='party'&&/^\/communities\/[a-z0-9][a-z0-9-]{2,39}$/.test(t.href))
  const directory=data.filter(validEntry),parentNames=new Map(directory.filter(t=>t.kind==='community').map(t=>[t.key,t.name]))
  const entry=t=>({key:t.key,name:t.name,kind:'community',label:t.label+' · Community',href:titleHref(t.key),art:t.art,search:t.name+' '+t.label})
  const partyEntry=c=>({key:'party:'+c.slug,name:c.name,kind:'party',label:(parentNames.get(c.titleKey)||c.category||'Party')+' · Party',href:'/communities/'+c.slug,art:directory.find(t=>t.key===c.titleKey)?.art,search:c.name+' '+(parentNames.get(c.titleKey)||c.category||''),unread:c.unreadDiscussions,next:c.nextPlayDate&&Number.isFinite(c.nextPlayDate.start)?calendarTime(c.nextPlayDate.start):'',extra:[c.role,c.visibility==='invite'?'Invite-only':'',c.archived?'Archived':c.review==='hidden'?'Restricted':''].filter(Boolean).join(' · ')})
  const row=t=>'<article class="titleCommunityCard"><a href="'+esc(t.href)+'"><span class="titleCommunityArt">'+art(t)+'<b>'+esc(t.name.slice(0,1).toUpperCase())+'</b></span><span class="titleCommunityText"><strong>'+esc(t.name)+'</strong><small>'+esc(t.label)+(t.extra?' · '+esc(t.extra):'')+'</small>'+(t.next?'<small class="partyDateNext">Next: '+esc(t.next)+'</small>':'')+'</span>'+unreadBadge(t.unread)+'<span class="partyChevron" aria-hidden="true">›</span></a></article>'
  const validPerson=p=>p&&typeof p.name==='string'&&typeof p.username==='string'&&/^[a-f0-9]{64}$/.test(p.id)
  const memberFace=p=>'<span class="communityMemberFace" aria-hidden="true">'+esc(p.name.slice(0,1).toUpperCase())+(typeof p.avatar==='string'&&p.avatar.startsWith('/profile-avatar/'+p.id+'?v=')&&/^\/profile-avatar\/[a-f0-9]{64}\?v=\d+$/.test(p.avatar)?'<img src="'+esc(p.avatar)+'" loading="lazy" alt="" onerror="this.hidden=true">':'')+'</span>'
  const joinedRow=t=>{
   const people=(t.memberPreview?.people||[]).filter(validPerson).slice(0,4),n=t.memberPreview?.memberCount,count=Number.isInteger(n)&&n>=0?(n===0?'No other members yet':n+' '+(n===1?'other member':'other members')):'View members'
   // A confirmed empty roster is informational, not a navigation target.
   // If the optional preview is unavailable, don't invent a count or link.
   const members=t.privateMembership||n===0?'<div class="communityInviteRow"><small class="communityMemberEmpty">'+(t.privateMembership?'Private membership':'No other members yet')+'</small><button type="button" class="communityInviteButton" data-community-invite="'+esc(t.key)+'" aria-label="Invite friends to '+esc(t.name)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m-4 4 4-4 4 4M6 12H4v9h16v-9h-2"/></svg>Invite</button></div>':Number.isInteger(n)&&n>0||people.length?'<button type="button" class="communityMemberStack" data-community-members="'+esc(t.key)+'" aria-label="View members of '+esc(t.name)+'" aria-haspopup="dialog">'+(people.length?'<span class="communityMemberFaces">'+people.map(memberFace).join('')+'</span>':'')+'<small>'+esc(count)+'</small></button>':''
   return '<article class="joinedCommunityRow" data-joined-key="'+esc(t.key)+'"><a class="joinedCommunityCover" href="'+esc(t.href)+'" aria-label="Open '+esc(t.name)+' community"><span class="titleCommunityArt">'+art(t)+'<b>'+esc(t.name.slice(0,1).toUpperCase())+'</b></span></a><div class="joinedCommunityText"><a class="joinedCommunityTitle" href="'+esc(t.href)+'"><strong>'+esc(t.name)+'</strong><span aria-hidden="true">›</span></a>'+members+'</div></article>'
  }
  const inviteDialog=$('communityInviteDialog'),inviteInput=$('communityInviteUrl'),inviteStatus=$('communityInviteStatus')
  let inviteOpener=null
  inviteDialog.addEventListener('close',()=>{inviteOpener?.focus({preventScroll:true});inviteOpener=null;inviteInput.value='';inviteStatus.textContent=''})
  $('communityInviteClose').onclick=()=>inviteDialog.close()
  $('communityInviteCopy').onclick=async()=>{
   try{await navigator.clipboard.writeText(inviteInput.value);inviteStatus.textContent='Link copied.'}
   catch{inviteInput.focus();inviteInput.select();inviteStatus.textContent='Select and copy the link to share.'}
  }
  groups.addEventListener('click',async event=>{
   const button=event.target.closest('[data-community-invite]');if(!button)return
   const t=personal.find(t=>t.kind==='community'&&t.key===button.dataset.communityInvite&&(t.privateMembership||t.memberPreview?.memberCount===0))
   if(!t||!token()||switching)return
   const url=new URL(titleHref(t.key),location.origin);url.searchParams.set('invite','1')
   if(navigator.share){
    try{await navigator.share({title:'Join '+t.name+' on Aempy',text:'Come join the '+t.name+' community on Aempy.',url:url.href});return}catch(error){if(error?.name==='AbortError')return}
   }
   if(switching||!token())return
   inviteOpener=button;$('communityInviteHeading').textContent='Invite to '+t.name;inviteInput.value=url.href;inviteStatus.textContent='';inviteDialog.showModal()
  })
  const roster=$('communityMembersDialog'),rosterList=$('communityMembersList'),rosterMore=$('communityMembersMore'),rosterStatus=$('communityMembersStatus')
  let rosterKey=null,rosterCursor=null,rosterGeneration=0,rosterBusy=false,rosterPeople=new Set(),rosterOpener=null
  function resetRoster(){
   rosterGeneration++;rosterKey=null;rosterCursor=null;rosterBusy=false;rosterPeople.clear();rosterList.replaceChildren();rosterStatus.textContent='';rosterMore.hidden=true
  }
  roster.addEventListener('close',()=>{const key=rosterKey,opener=rosterOpener;resetRoster();rosterOpener=null;const focus=opener?.isConnected?opener:key?groups.querySelector('[data-community-members="'+CSS.escape(key)+'"]'):null;focus?.focus({preventScroll:true})})
  $('communityMembersClose').onclick=()=>roster.close()
  async function loadRoster(append=false){
   if(rosterBusy||!rosterKey||!roster.open)return
   const at=rosterGeneration,key=rosterKey;rosterBusy=true;rosterMore.disabled=true;rosterStatus.textContent='Loading members…'
   try{
    const d=await api({action:'roster',titleKey:key,...(append&&rosterCursor?{after:rosterCursor}:{})})
    if(at!==rosterGeneration||!roster.open)return
    const records=(d.people||[]).filter(validPerson).filter(p=>!rosterPeople.has(p.id))
    if(!append)rosterList.replaceChildren()
    for(const p of records){if(rosterPeople.has(p.id))continue;rosterPeople.add(p.id);rosterList.insertAdjacentHTML('beforeend','<a class="communityMemberListRow" href="/profile/'+esc(p.id)+'">'+memberFace(p)+'<span class="communityMemberListName"><strong>'+esc(p.name)+'</strong><small>@'+esc(p.username)+'</small></span><span aria-hidden="true">›</span></a>')}
    const n=d.memberCount;$('communityMembersCount').textContent=Number.isInteger(n)&&n>0?n+' '+(n===1?'other member':'other members'):''
    rosterCursor=typeof d.nextCursor==='string'&&/^[a-f0-9]{64}$/.test(d.nextCursor)?d.nextCursor:null
    rosterMore.hidden=!rosterCursor;rosterMore.textContent='Show more members';rosterStatus.textContent=rosterPeople.size||rosterCursor?'':n===0?'No other members yet.':'No available member profiles.'
   }catch(e){
    if(at!==rosterGeneration||!roster.open)return
    if([401,403,404].includes(e.status)){rosterList.replaceChildren();rosterPeople.clear();$('communityMembersCount').textContent='';rosterMore.hidden=true}
    else{rosterMore.hidden=false;rosterMore.textContent='Try again'}
    rosterStatus.textContent=e.message
   }finally{if(at===rosterGeneration){rosterBusy=false;rosterMore.disabled=false}}
  }
  rosterMore.onclick=()=>loadRoster(!!rosterCursor)
  groups.addEventListener('click',e=>{
   const button=e.target.closest('[data-community-members]');if(!button)return
   const t=personal.find(t=>t.key===button.dataset.communityMembers&&t.kind==='community');if(!t)return
   resetRoster();rosterKey=t.key;rosterOpener=button;$('communityMembersHeading').textContent=t.name+' members';$('communityMembersCount').textContent='';roster.showModal();loadRoster()
  })
  let personal=[],generation=0,mineReady=false,mineBusy=false,searchRows=[],selected=-1,limit=24,allResults=false
  const normalize=v=>String(v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
  function matched(){
   const q=normalize(input.value);if(!q)return []
   const tokens=q.split(' '),unique=new Map([...directory,...personal].filter(validEntry).map(t=>[t.key,t]))
   return [...unique.values()].map(t=>{
    const n=normalize(t.name),hay=normalize(t.search||t.name+' '+t.label),initials=n.split(' ').map(w=>w[0]).join('')
    const score=n===q?0:n.startsWith(q)?1:(initials===q||q.length>=2&&initials.startsWith(q))?2:n.includes(q)?3:tokens.every(w=>hay.includes(w))?4:9
    return {t,score}
   }).filter(x=>x.score<9).sort((a,b)=>a.score-b.score||a.t.name.localeCompare(b.t.name)).map(x=>x.t)
  }
  function activate(i){
   const options=[...suggestions.querySelectorAll('[role=option]')]
   selected=Math.max(-1,Math.min(options.length-1,i))
   options.forEach((el,n)=>el.setAttribute('aria-selected',String(n===selected)))
   if(selected<0)input.removeAttribute('aria-activedescendant')
   else{input.setAttribute('aria-activedescendant',options[selected].id);options[selected].scrollIntoView({block:'nearest'})}
  }
  function renderSearch(){
   const active=!panel.hidden&&!!input.value.trim()
   $('communityBrowse').hidden=active;$('communityMine').hidden=active
   $('communitySearchPrompt').hidden=active
   searchRows=active?matched():[];selected=-1;input.removeAttribute('aria-activedescendant')
   const showSuggestions=active&&!allResults&&searchRows.length>0
   suggestions.hidden=!showSuggestions;input.setAttribute('aria-expanded',String(showSuggestions))
   suggestions.innerHTML=showSuggestions?searchRows.slice(0,6).map((t,i)=>'<a href="'+esc(t.href)+'" role="option" aria-selected="false" id="communitySuggest'+i+'"><span>'+esc(t.name)+'</span><small>'+esc(t.label)+'</small></a>').join(''):''
   $('communitySeeAll').hidden=!showSuggestions||searchRows.length<=6; $('communitySeeAll').textContent='See all '+searchRows.length+' results'
   results.hidden=!active||(!allResults&&searchRows.length>0)
   $('communityResultCount').textContent=searchRows.length+' '+(searchRows.length===1?'result':'results')
   $('communityResultCards').innerHTML=active&&allResults?searchRows.slice(0,limit).map(row).join(''):''
   $('communityNoResults').hidden=searchRows.length>0
   $('communityMoreResults').hidden=searchRows.length<=limit
  }
  input.addEventListener('input',()=>{limit=24;allResults=false;renderSearch()})
  input.addEventListener('keydown',ev=>{
   if(['ArrowDown','ArrowUp'].includes(ev.key)&&!suggestions.hidden){ev.preventDefault();activate(ev.key==='ArrowDown'?selected+1:selected<0?searchRows.slice(0,6).length-1:selected-1)}
   if(ev.key==='Enter'&&input.value.trim()){
    ev.preventDefault()
    if(selected>=0&&searchRows[selected])location.assign(searchRows[selected].href)
    else{allResults=true;renderSearch()}
   }
  })
  $('communitySeeAll').onclick=()=>{allResults=true;renderSearch()}
  $('communityMoreResults').onclick=()=>{limit+=24;renderSearch()}
  window.mountBrowseSearch?.(panel,{label:'Search communities and parties',heading:'Search communities and parties',input})
  new MutationObserver(()=>{if(panel.hidden){input.value='';allResults=false}renderSearch()}).observe(panel,{attributes:true,attributeFilter:['hidden']})
  for(const shelf of document.querySelectorAll('.communityFeatureShelf')){
   const rail=shelf.querySelector('.communityFeatureRail'),nav=shelf.querySelector('.communityShelfNav'),buttons=[...nav.querySelectorAll('button')]
   const sync=()=>{const max=rail.scrollWidth-rail.clientWidth;nav.hidden=max<4;buttons[0].disabled=rail.scrollLeft<4;buttons[1].disabled=rail.scrollLeft>=max-4}
   buttons.forEach(btn=>btn.onclick=()=>rail.scrollBy({left:Number(btn.dataset.carouselDir)*(rail.querySelector('a').getBoundingClientRect().width+12),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}))
   rail.addEventListener('scroll',sync,{passive:true});new ResizeObserver(sync).observe(rail);sync()
  }
  let queuedMine=false
  function clearMine(){
   if(roster.open)roster.close()
   if(inviteDialog.open)inviteDialog.close()
   mineReady=false;groups.replaceChildren();parties.replaceChildren();invites.replaceChildren();invites.hidden=true;$('partyMine').hidden=true;personal=[];renderSearch()
  }
  function retryState(message,account=false){
   state.innerHTML='<p>'+esc(message)+'</p><button type="button" class="communitySecondary" data-retry-mine>Try again</button>'+(account?' <a class="communityBack" href="/account?returnTo=%2Fcommunities">Open account →</a>':'')
  }
  state.addEventListener('click',e=>{if(e.target.closest('[data-retry-mine]'))refreshMine()})
  async function refreshMine(){
   if(switching||document.hidden)return
   if(mineBusy){queuedMine=true;return}
   mineBusy=true;const at=++generation,user=identity()
   if(!mineReady)state.textContent='Loading your communities…'
   state.setAttribute('aria-busy','true')
   try{
    if(!token()&&savedSession()?.refresh_token)await window.aempyRestoreMember?.().catch(()=>{})
    if(switching||identity()!==user||at!==generation)return
    if(!token()){
     clearMine()
     if(savedSession()?.refresh_token)retryState('Still connecting to your account. Please try again.')
     else state.innerHTML='<p>Sign in to see your communities and parties.</p><a class="communityBack" href="/account?returnTo=%2Fcommunities">Sign in →</a>'
     return
    }
    const d=await api({action:'mine',withMemberPreviews:true})
    if(at!==generation||switching||identity()!==user)return
    if(!Array.isArray(d.titleCommunities)||!Array.isArray(d.communities)||!Array.isArray(d.invitations))throw Error('Community response unavailable.')
    const joined=d.titleCommunities.filter(validTitle).map(t=>({...entry(t),memberPreview:d.memberPreviews?.[t.key],privateMembership:d.privateMembership===true})).filter(validEntry),owned=d.communities.map(partyEntry).filter(validEntry),pending=d.invitations.map(c=>partyEntry({...c,role:'Invited'})).filter(validEntry)
    const changed=JSON.stringify(personal)!==JSON.stringify([...joined,...owned,...pending]);personal=[...joined,...owned,...pending];mineReady=true
    state.innerHTML=joined.length?'':'<p>No communities joined yet. Explore a community above or search for one.</p>'
    if(roster.open&&!joined.some(t=>t.key===rosterKey))roster.close()
    if(changed||!groups.children.length)groups.innerHTML=joined.map(joinedRow).join('')
    $('partyMine').hidden=!owned.length
    parties.innerHTML=owned.map(row).join('')
    invites.hidden=!pending.length
    invites.innerHTML=pending.length?'<h2>Invitations</h2>'+pending.map(row).join(''):''
    if(changed||panel.hidden)renderSearch()
   }catch(e){
    if(at!==generation||switching||identity()!==user)return
    if([401,403].includes(e.status)){clearMine();retryState(e.message,true)}
    else retryState(mineReady?'Could not refresh your communities. Showing your last loaded list.':'Could not load your communities. Please try again.')
   }finally{
    if(at===generation){mineBusy=false;state.removeAttribute('aria-busy');if(queuedMine&&!switching){queuedMine=false;setTimeout(refreshMine,0)}}
   }
  }
  window.addEventListener('storage',event=>{if(['aempy-membership-refresh','aempy-badge-refresh','aempy-party-refresh'].includes(event.key)||event.key===authKey||event.key===null)refreshMine()})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshMine()})
  window.addEventListener('online',refreshMine)
  setInterval(()=>{if(!document.hidden&&(token()||savedSession()?.refresh_token))refreshMine()},60000)
  window.addEventListener('aempy:membership-changed',refreshMine)
  const view=new URLSearchParams(location.search).get('view')
  refreshMine().then(()=>{if(view==='mine'||view==='parties')$(view==='parties'&&!$('partyMine').hidden?'partyMine':'communityMine').scrollIntoView({block:'start'})})
  return
 }
 if(page==='title'&&/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(slug)){
  let finishInvite=()=>{}
  let data=null,titleGeneration=0,rosterCursor=null,rosterGeneration=0,rosterBusy=false,rosterSeen=new Set(),peopleById=new Map()
  const roster=$('titleMembersDialog'),list=$('titlePeopleCards'),more=$('titleRosterMore'),rosterStatus=$('titleRosterStatus'),opener=$('titlePeople')
  const validPerson=p=>p&&typeof p.name==='string'&&typeof p.username==='string'&&/^[a-f0-9]{64}$/.test(p.id)
  const face=p=>'<span class="communityMemberFace" aria-hidden="true">'+esc(p.name.slice(0,1).toUpperCase())+(typeof p.avatar==='string'&&p.avatar.startsWith('/profile-avatar/'+p.id+'?v=')&&/^\/profile-avatar\/[a-f0-9]{64}\?v=\d+$/.test(p.avatar)?'<img src="'+esc(p.avatar)+'" alt="" loading="lazy" onerror="this.hidden=true">':'')+'</span>'
  const countOther=d=>Math.max(0,(Number.isInteger(d?.memberCount)?d.memberCount:0)-(d?.joined===true?1:0))
  const countLabel=n=>n===0?'No other members yet':n+' '+(n===1?'other member':'other members')
  function membershipCopy(joined){
   $('titleMembershipText').textContent=joined?'You’re in this community.':'Join this community to meet members and create parties.'
   $('createTitleParty').hidden=!joined
  }
  function appendPeople(records){
   const manageable=(data?.parties||[]).filter(c=>['owner','moderator'].includes(c.role)&&(c.review==='approved'||c.visibility==='invite')&&!c.archived)
   for(const raw of records.filter(validPerson)){
    if(rosterSeen.has(raw.id))continue
    const p=peopleById.get(raw.id)||raw;peopleById.set(p.id,p);rosterSeen.add(p.id)
    list.insertAdjacentHTML('beforeend','<article class="titlePersonCard"><a class="communityMemberListRow" href="/profile/'+esc(p.id)+'">'+face(p)+'<span class="communityMemberListName"><strong>'+esc(p.name)+'</strong><small>@'+esc(p.username)+'</small></span><span aria-hidden="true">›</span></a>'+(p.invites&&manageable.length?'<details class="partyInvite"><summary>Invite to party</summary><select aria-label="Select party" data-invite-select="'+esc(p.id)+'">'+manageable.map(c=>'<option value="'+esc(c.slug)+'">'+esc(c.name)+'</option>').join('')+'</select><button class="communitySecondary" data-title-invite="'+esc(p.id)+'">Send invite</button></details>':'')+'</article>')
   }
  }
  function resetRoster(){
   rosterGeneration++;rosterBusy=false;rosterCursor=null;rosterSeen.clear();list.replaceChildren();rosterStatus.textContent='';more.hidden=true;more.disabled=false
  }
  async function loadRoster(){
   if(rosterBusy||!roster.open||!data?.joined)return
   const at=rosterGeneration;rosterBusy=true;more.disabled=true;rosterStatus.textContent='Loading members…'
   try{
    const d=await api({action:'roster',titleKey:slug,...(rosterCursor?{after:rosterCursor}:{})})
    if(at!==rosterGeneration||!roster.open)return
    appendPeople(d.people||[])
    $('titleRosterCount').textContent=countLabel(d.memberCount)
    rosterCursor=typeof d.nextCursor==='string'&&/^[a-f0-9]{64}$/.test(d.nextCursor)?d.nextCursor:null
    more.hidden=!rosterCursor;more.textContent='Show more members';rosterStatus.textContent=rosterSeen.size?'':'No other members yet.'
   }catch(e){
    if(at!==rosterGeneration||!roster.open)return
    if([401,403,404].includes(e.status)){list.replaceChildren();rosterSeen.clear();more.hidden=true;$('titleRosterCount').textContent=''}
    else{more.hidden=false;more.textContent='Try again'}
    rosterStatus.textContent=e.message
   }finally{if(at===rosterGeneration){rosterBusy=false;more.disabled=false}}
  }
  opener.onclick=()=>{
   if(!data)return
   resetRoster();$('titleRosterCount').textContent=countLabel(countOther(data));appendPeople(data.people||[])
   rosterStatus.textContent=rosterSeen.size?'':'No other members yet.'
   more.hidden=!data.joined||countOther(data)<=rosterSeen.size;more.textContent='Show more members'
   roster.showModal()
  }
  $('closeTitleMembers').onclick=()=>roster.close()
  roster.addEventListener('close',()=>{resetRoster();if(!opener.hidden)opener.focus({preventScroll:true})})
  more.onclick=loadRoster
  function renderTitle(d){
   if(roster.open)roster.close()
   data=d;const partyList=(d.parties||[]).slice().sort((a,b)=>Number(!!b.role)-Number(!!a.role)||Number(!!b.invited)-Number(!!a.invited)),joined=d.joined===true
   peopleById=new Map((d.people||[]).filter(validPerson).map(p=>[p.id,p]))
   $('titleMemberCount').textContent=countLabel(countOther(d));$('titleMemberFaces').innerHTML=[...peopleById.values()].slice(0,4).map(face).join('')
   $('titleMemberFaces').hidden=!peopleById.size;opener.hidden=d.privateMembership===true||!Number.isInteger(d.memberCount)
   membershipCopy(joined)
   if(joined)finishInvite()
   $('titleParties').innerHTML=partyList.map(c=>card(c)).join('')
   $('titlePartyHeading').hidden=!partyList.length
  }
  const initialParties=$('titleParties').innerHTML
  const initialEmpty=$('titlePartyHeading').hidden
  async function refreshTitle(){
   const at=++titleGeneration
   try{const d=await api({action:'title',titleKey:slug});if(at===titleGeneration)renderTitle(d)}
   catch(e){if(at===titleGeneration){
    if([401,403].includes(e.status)){if(roster.open)roster.close();data=null;peopleById.clear();opener.hidden=true;membershipCopy(false);$('titleParties').innerHTML=initialParties;$('titlePartyHeading').hidden=initialEmpty}
    status(e.message)
   }}
  }
  window.addEventListener('aempy:membership-changed',event=>{
   if(event.detail?.key!==slug)return
   if(roster.open)roster.close()
   membershipCopy(event.detail.joined)
   refreshTitle()
  })
  window.addEventListener('storage',event=>{if(['aempy-membership-refresh','aempy-badge-refresh','aempy-party-refresh'].includes(event.key)&&token())refreshTitle()})
  list.addEventListener('click',async ev=>{
   const b=ev.target.closest('[data-title-invite]');if(!b||b.disabled||!data)return
   const id=b.dataset.titleInvite,p=peopleById.get(id),select=list.querySelector('[data-invite-select="'+CSS.escape(id)+'"]');if(!p||!p.invites||!select)return
   b.disabled=true;try{await api({action:'invite',slug:select.value,target:p.id});rosterStatus.textContent='Invitation sent.'}catch(e){rosterStatus.textContent=e.message}finally{b.disabled=false}
  })
  $('createTitleParty').hidden=true
  // A public invitation links to a title, not an account or private party.
  // Merely opening or previewing it never writes membership. Acceptance
  // survives account creation using a short-lived, browser-local intent.
  const invitation=$('titleInvitation'),query=new URLSearchParams(location.search),intentKey='aempy-title-invite:'+slug
  if(invitation&&(query.get('invite')==='1'||query.has('accept'))){
   const accept=$('acceptTitleInvite'),message=$('titleInviteMessage'),account=$('titleInviteAccount')
   invitation.hidden=false
   const currentPath=titleHref(slug)
   const storedIntent=()=>{try{return JSON.parse(localStorage.getItem(intentKey)||'null')}catch{return null}}
   const clearIntent=()=>{try{localStorage.removeItem(intentKey)}catch{}}
   const saveIntent=()=>{
    const nonce=crypto.randomUUID()
    try{localStorage.setItem(intentKey,JSON.stringify({nonce,expires:Date.now()+86400000}))}catch{}
    return nonce
   }
   const accountPath=nonce=>'/account?returnTo='+encodeURIComponent(currentPath+'?accept='+nonce)
   const cleanUrl=()=>history.replaceState(null,'',currentPath)
   finishInvite=()=>{clearIntent();cleanUrl();accept.hidden=true;account.hidden=true;message.textContent='You’re in! Welcome to the community.'}
   const confirmJoin=async(nonce)=>{
    if(accept.disabled||switching)return
    if(!token()){location.assign(accountPath(nonce));return}
    accept.disabled=true;account.hidden=true;message.textContent='Joining community…'
    try{
     const d=await api({action:'joinTitle',titleKey:slug,summary:true,confirm:true})
     if(d.joined!==true||d.title?.key!==slug)throw Error('Could not join. Try again.')
     finishInvite()
     membershipCopy(true)
     window.dispatchEvent(new CustomEvent('aempy:membership-changed',{detail:{key:slug,joined:true}}))
     try{localStorage.setItem('aempy-membership-refresh',String(Date.now())+':'+Math.random())}catch{}
    }catch(e){
     if(switching)return
     message.textContent=e.message||'Could not join. Please try again.'
     if([401,403].includes(e.status)){account.href=accountPath(nonce);account.hidden=false}
    }finally{accept.disabled=false}
   }
   accept.onclick=()=>confirmJoin(saveIntent())
   const pending=storedIntent(),nonce=query.get('accept')
   if(nonce&&pending?.nonce===nonce&&Number.isFinite(pending.expires)&&pending.expires>Date.now()&&/^[a-f0-9-]{36}$/.test(nonce)&&token()){
    confirmJoin(nonce)
   }else if(!token()){
    accept.textContent='Sign in or sign up to join'
   }
  }
  if(token())refreshTitle()
  return
 }
 let info=null,busy=false
 const modeForm=$('communitySettings')
 function showPrice(mode){$('communityPrice').hidden=mode!=='paid';modeForm.elements.price.required=mode==='paid'}
 if(modeForm){
  if(page==='create'){
   const selector=$('partyTitle'),field=$('partyTitleField'),submit=modeForm.querySelector('[type=submit]'),hint=$('partyTitleHint'),authNote=$('communityAuthNote')
   submit.disabled=true
   const query=new URLSearchParams(location.search),raw=query.get('title'),requested=/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(raw||'')?raw:null
   let joinedTitles=[]
   const category=modeForm.elements.category
   const syncCategory=()=>{const t=joinedTitles.find(row=>row.key===selector.value);category.value=t?.kind==='game'?'Gaming':/anime/i.test(t?.label||'')?'Anime':/movie/i.test(t?.label||'')?'Movies':'Other';submit.disabled=!t}
   selector.addEventListener('change',syncCategory)
   if(token())api({action:'mine'}).then(d=>{
    joinedTitles=(d.titleCommunities||[]).filter(validTitle)
    selector.replaceChildren(new Option('Choose a community',''),...joinedTitles.map(t=>new Option(t.name,t.key)))
    const chosen=requested&&joinedTitles.find(t=>t.key===requested)
    if(chosen){selector.value=chosen.key;field.hidden=true}
    else{field.hidden=false;if(!requested&&joinedTitles.length===1)selector.value=joinedTitles[0].key}
    if(!joinedTitles.length){hint.hidden=false;hint.innerHTML='Join a community first. <a href="/discover">Discover titles →</a>'}
    else if(requested&&!chosen){hint.hidden=false;hint.innerHTML='Join this community first. <a href="'+titleHref(requested)+'">View community →</a>'}
    if(d.partyAccess==='teen'){$('partyVisibility').hidden=true;$('partyPayment').hidden=true;modeForm.elements.visibility.value='public';modeForm.elements.mode.value='free'}
    syncCategory()
   }).catch(e=>{hint.hidden=false;hint.textContent=e.message})
   else{authNote.hidden=false;authNote.innerHTML='<a class="communityPrimary" href="/account?returnTo='+encodeURIComponent(location.pathname+location.search)+'">Sign in to create a party</a>'}
   modeForm.onchange=()=>showPrice(modeForm.elements.mode.value);showPrice('free')
  }
  modeForm.onsubmit=async ev=>{
   ev.preventDefault()
   const f=modeForm.elements,mode=page==='create'?f.mode.value:info?.mode
   const body={action:page==='create'?'createParty':'settings',...(page==='detail'?{slug}:{}),...(page==='create'?{titleKey:f.titleKey.value,visibility:f.visibility.value}:{}),name:f.name.value,category:f.category.value,description:f.description.value,rules:f.rules.value,maxMembers:f.maxMembers.value===''?null:Number(f.maxMembers.value),mode,priceCents:mode==='paid'?Math.round(Number(f.price.value)*100):0,accept:f.accept.checked}
   await act(body,data=>{if(page==='create'){notifyPartyChange();location.assign('/communities/'+data.community.slug)}else{render(data.community);status('Settings saved. Listing will be reviewed again.')}})
  }
 }
 async function act(body,onSuccess){
  if(busy)return;busy=true
  const buttons=[...document.querySelectorAll('.communityMain button')].filter(b=>!b.disabled);buttons.forEach(b=>b.disabled=true)
  try{const data=await api(body);if(onSuccess)onSuccess(data);else if(data.community)render(data.community);if(['post','join','leave','archive','removePost','removeMember','settings','schedulePlayDate','editPlayDate','cancelPlayDate'].includes(body.action))notifyPartyChange();status(body.action==='schedulePlayDate'?'Play date scheduled.':body.action==='editPlayDate'?'Play date updated.':body.action==='cancelPlayDate'?'Play date cancelled.':body.action==='respondPlayDate'?'RSVP saved.':body.action==='report'?'Report sent to Aempy.':body.action==='join'?'You have joined.':body.action==='leave'?'You have left the community.':body.action==='post'?'Published to members.':body.action==='archive'?'Community visibility updated.':body.action==='read'?'':'Changes saved.')}
  catch(e){status(e.message)}finally{busy=false;buttons.forEach(b=>b.disabled=false)}
 }
 if(page!=='detail'||!slug)return
 const actions=$('communityJoinActions')
 let markedDiscussion=null,marking=false
 async function markDiscussions(){
  const cursor=info?.discussionCursor
  if(!info?.role||info.archived||info.review==='hidden'||typeof cursor!=='string'||cursor===markedDiscussion||marking||document.hidden)return
  marking=true
  try{await api({action:'readDiscussions',slug,through:cursor});markedDiscussion=cursor;notifyPartyChange()}catch{/* Do not clear unread state if acknowledgement fails. */}finally{marking=false;if(info?.discussionCursor!==cursor)markDiscussions()}
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)markDiscussions()})
 const reasons=['Spam or scam','Harassment or hate','Copyright concern','Sexual or unsafe content','Threat or violence','Other policy concern']
 const author=p=>'<div class="communityAuthor"><a href="/profile/'+esc(p.author.id)+'"><strong>'+esc(p.author.name)+'</strong> · @'+esc(p.author.username)+'</a> · '+esc(new Date(p.created).toLocaleDateString())+'</div>'
 const postActions=(p,thread=false)=>'<div class="communityActions">'+(thread?'<button class="communitySecondary" data-reply="'+esc(p.id)+'">Reply</button>':'')+(p.canRemove?'<button class="communitySecondary" data-remove="'+esc(p.id)+'">Remove</button>':'')+'<button class="communitySecondary" data-report="'+esc(p.id)+'">Report</button></div>'
 const reportForm=id=>'<form class="communityActions" data-report-form="'+esc(id)+'" hidden><label>Reason<select name="reason">'+reasons.map(r=>'<option>'+esc(r)+'</option>').join('')+'</select></label><button class="communitySecondary">Send report</button></form>'
 const dateForm=$('playDateForm'),dateList=$('playDateList'),dateButton=$('newPlayDate')
 let editingDate=null
 const dateLocal=value=>{
  const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)
 }
 function openDate(d=null){
  editingDate=d;dateForm.reset();dateForm.hidden=false;dateButton.setAttribute('aria-expanded','true')
  $('playDateFormHeading').textContent=d?'Edit play date':'Schedule a play date'
  $('savePlayDate').textContent=d?'Save changes':'Schedule play date'
  $('playDateEditNote').hidden=!d
  dateForm.elements.start.min=dateLocal(Date.now()+60000)
  dateForm.elements.start.max=dateLocal(Date.now()+180*86400000)
  const nextHour=Math.ceil((Date.now()+60000)/3600000)*3600000
  dateForm.elements.name.value=d?.name||(info?.titleKey?.startsWith('show:')?'Watch party':'Game night')
  dateForm.elements.start.value=dateLocal(d?.start||nextHour);dateForm.elements.duration.value=String(d?.duration||60);dateForm.elements.format.value=d?.format||'online'
  $('playDateZone').textContent='Your local time · '+Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_',' ')
  ;(info?.onlineOnly?dateForm.elements.start:dateForm.elements.name).focus()
 }
 function closeDate(){editingDate=null;dateForm.hidden=true;dateButton.setAttribute('aria-expanded','false')}
 function renderDates(c,member){
  if(!member){closeDate();dateList.replaceChildren();return}
  const dates=Array.isArray(c.playDates)?c.playDates:[]
  dateList.innerHTML=dates.length?dates.map(d=>{
   const start=new Date(d.start),month=start.toLocaleString(undefined,{month:'short'}),day=start.getDate()
   const when=calendarTime(d.start),duration=d.duration<60?d.duration+' min':d.duration/60+' hr'
   const rsvp=[['going','Going'],['maybe','Maybe'],['declined','Can’t go']].map(([value,label])=>'<button type="button" class="partyRsvp" data-date-rsvp="'+value+'" aria-pressed="'+String(d.response===value)+'">'+label+(value==='going'&&d.going?' · '+d.going:value==='maybe'&&d.maybe?' · '+d.maybe:'')+'</button>').join('')
   const faces=d.attendees?.length?'<p class="partyGoingNames">Going: '+d.attendees.slice(0,3).map(p=>c.onlineOnly?esc(p.name):'<a href="/profile/'+esc(p.id)+'">'+esc(p.name)+'</a>').join(', ')+(d.going>d.attendees.slice(0,3).length?' +'+(d.going-d.attendees.slice(0,3).length)+' more':'')+'</p>':''
   return '<article class="partyDateRow'+(d.cancelled?' cancelled':'')+'" data-play-date="'+esc(d.id)+'"><div class="partyDateTile" aria-hidden="true"><small>'+esc(month)+'</small><strong>'+esc(day)+'</strong></div><div class="partyDateInfo"><h3>'+esc(d.name)+'</h3><p>'+esc(when)+' · '+esc(duration)+' · '+(d.format==='in-person'?'In person':'Online')+'</p><small>Hosted by '+esc(d.organizer)+'</small>'+(d.cancelled?'<p class="partyDateCancelled">Cancelled</p>':(d.canRespond?'<div class="partyRsvpRow" role="group" aria-label="Your RSVP">'+rsvp+'</div>':'<small>In progress</small>')+faces)+'<details class="partyDateMenu"><summary>Options</summary><div class="communityActions">'+(!d.cancelled?'<button class="communitySecondary" type="button" data-date-calendar>Add to calendar</button>':'')+(d.canManage?'<button class="communitySecondary" type="button" data-date-edit>Edit</button><button class="communitySecondary" type="button" data-date-cancel>Cancel play date</button>':'')+'<button class="communitySecondary" type="button" data-date-report>Report</button></div><form class="communityForm partyDateReport" hidden><label>Report reason<select name="reason">'+reasons.map(r=>'<option>'+esc(r)+'</option>').join('')+'</select></label><button class="communitySecondary" type="submit">Send report</button></form></details></div></article>'
  }).join(''):'<p class="partyDateEmpty">No upcoming play dates. Schedule one to get your party together.</p>'
 }
 function downloadDate(d){
  const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')
  const escape=v=>String(v).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,m=>'\\'+m)
  const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Aempy//Play dates//EN','BEGIN:VEVENT','UID:'+d.id+'@aempy.com','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(d.start),'DTEND:'+stamp(d.start+d.duration*60000),'SUMMARY:'+escape(d.name),'DESCRIPTION:'+escape('Aempy party play date. Open '+location.origin+'/communities/'+slug+' for updates.'),'END:VEVENT','END:VCALENDAR',''].join('\r\n')
  const url=URL.createObjectURL(new Blob([body],{type:'text/calendar;charset=utf-8'})),a=document.createElement('a')
  a.href=url;a.download='aempy-play-date.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)
 }
 dateButton.onclick=()=>dateForm.hidden?openDate():closeDate()
 $('closePlayDate').onclick=closeDate
 dateForm.onsubmit=ev=>{
  ev.preventDefault()
  const fields=dateForm.elements,d=editingDate,start=new Date(fields.start.value).getTime()
  if(!Number.isFinite(start)||start<=Date.now()){status('Select a future date and time.');return}
  act({action:d?'editPlayDate':'schedulePlayDate',slug,...(d?{playDateId:d.id,updated:d.updated}:{}),name:fields.name.value,start,duration:Number(fields.duration.value),format:fields.format.value},data=>{closeDate();render(data.community)})
 }
 dateList.addEventListener('click',ev=>{
  const b=ev.target.closest('button'),row=b?.closest('[data-play-date]');if(!row||!info)return
  const d=info.playDates?.find(x=>x.id===row.dataset.playDate);if(!d)return
  if(b.hasAttribute('data-date-edit'))openDate(d)
  else if(b.hasAttribute('data-date-cancel')){if(confirm('Cancel this play date for everyone in the party?'))act({action:'cancelPlayDate',slug,playDateId:d.id,updated:d.updated,confirm:true})}
  else if(b.hasAttribute('data-date-calendar')&&!d.cancelled)downloadDate(d)
  else if(b.hasAttribute('data-date-report')){const f=row.querySelector('.partyDateReport');f.hidden=!f.hidden}
  else if(b.dataset.dateRsvp)act({action:'respondPlayDate',slug,playDateId:d.id,updated:d.updated,choice:d.response===b.dataset.dateRsvp?null:b.dataset.dateRsvp})
 })
 dateList.addEventListener('submit',ev=>{
  const f=ev.target.closest('.partyDateReport'),row=f?.closest('[data-play-date]');if(!row)return
  ev.preventDefault();act({action:'report',slug,playDateId:row.dataset.playDate,reason:f.elements.reason.value},()=>{f.hidden=true})
 })
 function render(c){
  info=c
  if(c.onlineOnly===true){const form=$('playDateForm'),format=form?.elements.format;format?.querySelector('option[value=in-person]')?.remove();if(form){form.elements.name.value='Online session';form.elements.name.closest('label').hidden=true}}
  $('partyDiscussions').hidden=c.discussionEnabled===false
  const active=!c.archived&&c.review!=='hidden',member=active&&!!c.role,manager=member&&['owner','moderator'].includes(c.role),owner=c.role==='owner'
  $('communityPublicInfo').innerHTML='<div class="communityDetailHero"><div class="communityDetailIcon" aria-hidden="true">◎</div><div><span class="communityEyebrow">'+esc(c.category)+' · Party</span><h1>'+esc(c.name)+'<span>.</span></h1><p class="communityMeta">'+esc(c.memberCount)+(Number.isInteger(c.maxMembers)?'/'+esc(c.maxMembers):'')+' '+(c.memberCount===1?'member':'members')+' · '+esc(price(c))+'</p><p>Created by '+(c.onlineOnly?esc(c.owner.name):'<a href="/profile/'+esc(c.owner.id)+'">'+esc(c.owner.name)+' (@'+esc(c.owner.username)+')</a>')+'</p><p>'+esc(c.description)+'</p>'+(c.titleKey?'<a class="communityBack" href="'+titleHref(c.titleKey)+'">View title community →</a>':'')+'</div></div><details class="partyRules"><summary>Party rules</summary><p class="communityText">'+esc(c.rules)+'</p></details>'
  $('communityJoinMessage').textContent=!active?(c.archived?'This community is archived.':'This community is restricted by Aempy moderation.'):c.banned?'Membership is unavailable.':member?(owner?'You own this party.':c.role==='moderator'?'You are a moderator.':'You are a member.'):(c.full?'This party is full.':c.mode==='paid'?'Paid memberships are not available yet. No charge can be made.':c.visibility==='invite'?'You have been invited. Members can see your public profile.':c.onlineOnly?'Join this free online party.':'Join this party for free. Members can see each other’s public profiles.')
  $('communityMembership').classList.toggle('membershipActive',member)
  actions.innerHTML=!active||c.banned||owner?'':member?'<button class="communitySecondary" data-action="leave">Leave party</button>':c.full?'<button class="communitySecondary" disabled>Party full</button>':c.mode==='free'?'<button class="communityPrimary" data-action="join">Join for free</button>':'<button class="communitySecondary" disabled>Paid memberships coming later</button>'
  $('communityMemberArea').hidden=!member;renderDates(c,member);if($('partyRoster')){$('partyRoster').hidden=!member||manager||!c.titleKey;$('partyRosterMembers').innerHTML=member&&!manager&&c.titleKey?c.members.map(m=>'<div class="communityMemberRow">'+(c.onlineOnly?'<div>':'<a href="/profile/'+esc(m.id)+'">')+'<strong>'+esc(m.name)+'</strong><small>@'+esc(m.username)+' · '+esc(m.role)+'</small>'+(c.onlineOnly?'</div>':'</a>')+'</div>').join(''):''};$('communityManage').hidden=!manager&&!owner;$('communityOwnerSettings').hidden=!owner;$('communityReport').hidden=!active
  $('communityPosts').innerHTML=member?(c.posts.filter(p=>!p.replyTo).map(p=>'<article class="communityPostCard">'+author(p)+'<h3>'+esc(p.title)+'</h3><p class="communityText">'+esc(p.body)+'</p>'+postActions(p,true)+reportForm(p.id)+c.posts.filter(q=>q.replyTo===p.id).slice().reverse().map(q=>'<div class="communityReply">'+author(q)+'<p class="communityText">'+esc(q.body)+'</p>'+postActions(q)+reportForm(q.id)+'</div>').join('')+'<form data-reply-form="'+esc(p.id)+'" class="communityForm" hidden><label>Your reply<textarea name="body" required minlength="5" maxlength="2500" rows="2"></textarea></label><button class="communitySecondary">Post reply</button></form></article>').join('')||'<div class="communityEmpty"><h2>No discussions yet</h2><p>Start the conversation with your first post.</p></div>'):''
  if(member&&c.discussionEnabled!==false)markDiscussions()
  $('communityReview').textContent=c.visibility==='invite'?'Invite-only · not publicly listed':c.review==='pending'?'Listing pending review':c.review==='approved'?(c.onlineOnly?'Party approved':'Public listing approved'):'Restricted'
  if($('partyInviteLink'))$('partyInviteLink').innerHTML=manager&&c.titleKey&&!c.onlineOnly?'<a class="communitySecondary" href="'+titleHref(c.titleKey)+'">Invite members from the community →</a>':''
  if(owner){
   const f=modeForm.elements;f.name.value=c.name;f.category.value=c.category;f.description.value=c.description;f.rules.value=c.rules;f.price.value=c.priceCents/100;f.maxMembers.value=Number.isInteger(c.maxMembers)?String(c.maxMembers):'';f.accept.checked=false
   $('currentMode').textContent=c.mode==='free'?'Free membership · mode fixed at creation':'Planned paid membership · mode fixed at creation';showPrice(c.mode)
   modeForm.hidden=!active
   $('communityArchive').hidden=c.review==='hidden';$('communityArchive').textContent=c.archived?'Restore party':'Archive party'
  }
  $('communityMembers').innerHTML=manager?c.members.map(m=>'<div class="communityMemberRow"><div><strong>'+esc(m.name)+'</strong><small>@'+esc(m.username)+' · '+esc(m.role)+'</small></div>'+(owner&&m.role!=='owner'?'<div class="communityActions"><button class="communitySecondary" data-role="'+esc(m.id)+'" data-next-role="'+(m.role==='member'?'moderator':'member')+'">'+(m.role==='member'?'Make moderator':'Remove moderator')+'</button><button class="communitySecondary" data-kick="'+esc(m.id)+'">Remove member</button></div>':'')+'</div>').join(''):''
  $('communityReports').innerHTML=manager?(c.reports.map(r=>'<div class="communityMemberRow"><span>'+esc(r.reason)+' · '+(r.playDateId?'Play date report':r.postId?'Discussion report':'Community report')+'</span>'+(r.postId&&c.posts.some(p=>p.id===r.postId&&p.canRemove)?'<button class="communitySecondary" data-remove="'+esc(r.postId)+'">Remove reported post</button>':'')+'</div>').join('')||'<p>No open reports.</p>'):''
 }
 $('communityPost').onsubmit=ev=>{ev.preventDefault();const f=ev.target;act({action:'post',slug,title:f.elements.title.value,body:f.elements.body.value},data=>{render(data.community);f.reset()})}
 $('communityReport').onsubmit=ev=>{ev.preventDefault();act({action:'report',slug,reason:ev.target.elements.reason.value})}
 $('communityArchive').onclick=()=>{if(info&&(info.archived||confirm('Archive this space? Members will lose access until you restore it.')))act({action:'archive',slug,value:!info.archived})}
 document.querySelector('.communityMain').addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b||!info)return
  if(b.dataset.action){if(b.dataset.action!=='leave'||confirm('Leave this party?'))act({action:b.dataset.action,slug});return}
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

})()
