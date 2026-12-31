;(async()=>{
 await window.aempyMemberReady
 const $=id=>document.getElementById(id),sessionKey='sb-fyiygeejsylbthfcddgi-auth-token',page=$('interestManage'),showcase=document.querySelector('[data-interest-profile]')
 if(!page&&!showcase)return
 const q=new URLSearchParams(location.search),people=q.get('people'),add=q.get('add')
 const token=()=>{try{const s=JSON.parse(localStorage.getItem(sessionKey)||'null');return s?.user?.id&&typeof s.access_token==='string'&&s.expires_at>Date.now()/1000?s.access_token:null}catch{return null}}
 const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node}
 const anchor=(text,url,cls)=>{const a=el('a',text,cls);a.href=url;return a}
 const statuses={game:['Playing','Played','Completed'],show:['Watching','Watched','Completed']}
 const art=t=>window.aempyActivityEmblem(t,'interestArt')
 let reveal
 let entries=[],catalog=[],canShare=false,invites=false,filter='all',active=null,serial=0,busy=false
 const status=msg=>{if(page)$('interestStatus').textContent=msg;else $('interestPublic').textContent=msg}
 const api=async (url,body,t=token())=>{if(!t)throw Error('Sign in to continue.');const res=await fetch(url,{cache:'no-store',headers:{Authorization:'Bearer '+t,...(body?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{})});const r=await res.json();if(t!==token())throw Error('Account changed.');if(!res.ok)throw Error(r.error||'Could not connect. Try again.');return r}
 function titleRow(t,editable=false){
  const row=el('article',null,editable?'interestEntry':'interestBadge'),info=el('div',null,'interestInfo')
  info.append(anchor(t.name,t.badgeHref||t.href),el('small',[t.label,t.status].filter(Boolean).join(' · ')))
  row.append(art(t),info)
  if(!editable&&t.badgeHref)info.append(anchor('Discussion →',t.badgeHref,'interestBadgeDiscussion'))
  if(editable){
   if(t.visible&&t.badgeHref)info.append(anchor('Open discussion →',t.badgeHref,'interestBadgeDiscussion'))
   const controls=el('div',null,'interestControls'),select=el('select')
   select.setAttribute('aria-label','Status for '+t.name)
   for(const v of statuses[t.kind]){const opt=el('option',v);opt.value=v;select.append(opt)}
   select.value=t.status;select.onchange=()=>change({action:'upsert',key:t.key,status:select.value,visible:t.visible})
   const visibility=el('button',t.visible?'Public · Hide':'Private · Show');visibility.type='button';visibility.disabled=!canShare;visibility.title=canShare?'Change profile visibility':'Public badges are available to adult accounts';visibility.onclick=()=>change({action:'upsert',key:t.key,status:t.status,visible:!t.visible})
   const remove=el('button','Remove');remove.type='button';remove.setAttribute('aria-label','Remove '+t.name);remove.onclick=()=>change({action:'delete',key:t.key})
   controls.append(select,visibility,remove);if(canShare)controls.append(anchor('Find people →','/interests?people='+encodeURIComponent(t.key),'interestLink'));row.append(controls)
  }
  return row
 }
 function memberBadge(t){
  const tile=el('article',null,'memberBadge'),cover=anchor('',t.badgeHref||t.href,'memberBadgeCover'),info=el('div',null,'memberBadgeText')
  cover.setAttribute('aria-label','Open '+t.name+' badge');cover.append(art(t))
  info.append(anchor(t.name,t.badgeHref||t.href,'memberBadgeTitle'),el('small',t.status,'memberBadgeStatus'))
  if(t.badgeHref)info.append(anchor('Discussion →',t.badgeHref,'memberBadgeCTA'))
  tile.append(cover,info);return tile
 }
 function ownerActions(self){
  const primary=$('profilePrimaryAction')
  if(self&&primary){primary.replaceChildren(anchor('Edit profile','/account?settings=1','memberEdit'))}
  for(const box of document.querySelectorAll('[data-owner-action]')){
   box.replaceChildren();box.hidden=!self
   if(self){const collections=box.closest('#profileCollections');box.append(anchor(collections?'Manage collections':'Create a post',collections?'/collections/manage':'/create','memberPrimary'))}
  }
 }
 function renderBadges(d){
  const box=$('interestPublic'),preview=$('profileBadgePreview'),shelf=$('profileFeaturedBadges')
  box.replaceChildren()
  const ownPrivate=d.self&&Array.isArray(d.privateEntries)?d.privateEntries.filter(t=>t.visible===false):[]
  function ownerBadge(t,isPrivate){
   const tile=memberBadge(t),details=tile.querySelector('.memberBadgeText')
   if(isPrivate)details.append(el('small','Private · only you','memberBadgePrivacyLabel'))
   else details.append(el('small','Public','memberBadgePrivacyLabel'))
   if(d.canShare){
    const button=el('button',isPrivate?'Show on profile':'Hide from profile','memberBadgeVisibility'),message=el('small',null,'memberBadgePrivacyLabel')
    button.type='button';button.onclick=async()=>{
     const at=serial,current=token();if(!current||current!==active)return
     button.disabled=true;message.textContent=''
     try{
      await api('/interests/api',{action:'visibility',key:t.key,visible:isPrivate},current)
      if(at===serial&&token()===current)load()
     }catch(e){if(at===serial){message.textContent=e.message;button.disabled=false}}
    }
    details.append(button,message)
   }
   return tile
  }
  if(d.self)box.append(anchor('Manage activity →','/account?view=profile&section=interests','memberManage'))
  function groupBadges(rows,container,isPrivate=false){
   const groups=el('div',null,'memberBadgeGroups')
   if(rows.length===2&&rows.some(t=>t.kind==='game')&&rows.some(t=>t.kind==='show'))groups.classList.add('is-pair')
   for(const [kind,label] of [['game','Games'],['show','Entertainment']]){
    const group=rows.filter(t=>t.kind===kind);if(!group.length)continue
    const section=el('section',null,'memberBadgeGroup'),head=el('div',null,'memberBadgeGroupHeading')
    head.append(el('h3',label),el('span',String(group.length),'memberBadgeGroupCount'));section.append(head)
    const grid=el('div',null,'memberBadgeGrid')
    grid.append(...group.map(t=>d.self?ownerBadge(t,isPrivate):memberBadge(t)));section.append(grid);groups.append(section)
   }
   container.append(groups)
  }
  if(d.entries.length)groupBadges(d.entries,box)
  if(ownPrivate.length){
   const section=el('section',null,'memberPrivateBadges')
   section.append(el('h3','Private badges · only you'),el('p','Only you can see these. Share a badge to let eligible adults join its discussion.'))
   groupBadges(ownPrivate,section,true);box.append(section)
  }
  if(!d.entries.length&&!ownPrivate.length){const blank=el('div',null,'profileEmpty');blank.append(el('h3',d.self?'No badges yet':'No shared badges yet'),el('p',d.self?'Add games or shows to build your badge collection.':'Shared badges will appear here.'));if(d.self)blank.append(anchor('Discover games & shows','/discover','memberPrimary'));box.append(blank)}
  if(preview&&shelf){
   const shown=[...d.entries,...ownPrivate].slice(0,4)
   preview.replaceChildren(...shown.map(t=>{const tile=memberBadge(t);if(t.visible===false)tile.querySelector('.memberBadgeText').append(el('small','Private · only you','memberBadgePrivacyLabel'));return tile}));shelf.hidden=!shown.length
  }
  ownerActions(d.self)
 }

 function render(){
  if(!page||!active)return
  const visible=entries.filter(t=>filter==='all'||t.kind===filter)
  $('interestList').replaceChildren(...(visible.length?visible.map(t=>titleRow(t,true)):[el('p','No titles here yet. Search above to add one.')]))
  $('inviteSetting').hidden=!canShare
  $('allowInvites').checked=invites;$('allowInvites').disabled=!entries.some(t=>t.visible)
  for(const b of $('interestTabs').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.kind===filter))
  renderSearch()
 }
 function renderSearch(){
  const search=$('interestSearch').value.trim().toLowerCase(),result=$('interestResults')
  const found=search?catalog.filter(t=>t.name.toLowerCase().includes(search)&&!entries.some(e=>e.key===t.key)).slice(0,12):[]
  result.replaceChildren(...found.map(t=>{
   const row=el('div',null,'interestEntry'),info=el('div',null,'interestInfo'),button=el('button','＋ Add')
   info.append(el('strong',t.name),el('small',t.label));button.type='button';button.onclick=async()=>{await change({action:'upsert',key:t.key,status:statuses[t.kind][1],visible:false});if(entries.some(e=>e.key===t.key)){$('interestSearch').value='';renderSearch()}};row.append(art(t),info,button);return row
  }))
  if(search&&!found.length)result.append(el('p','No new matching titles.'))
 }
 async function change(body){
  if(busy||!active||token()!==active)return
  busy=true;const at=serial,t=active
  try{const data=await api('/interests/api',body,t);if(at!==serial)return;entries=data.entries;invites=data.invites;canShare=data.canShare;status(body.action==='delete'?'Removed from your activity.':body.action==='invites'?'Invitation preference saved.':'Activity updated.');render()}
  catch(e){if(at===serial){status(e.message);render()}}finally{busy=false}
 }
 function clear(){
  active=null;entries=[];catalog=[];invites=false
  if(page){page.hidden=true;$('interestPeople').hidden=true;$('interestList').replaceChildren();$('interestResults').replaceChildren();$('interestPeopleList').replaceChildren();$('interestSignIn').hidden=true}
  else{$('interestPublic').replaceChildren();$('interestInvite').replaceChildren();$('interestInvite').hidden=true;$('profileSocialCounts')?.replaceChildren();$('profilePrimaryAction')?.replaceChildren();$('profileFollowPreference')?.replaceChildren();$('profileBadgePreview')?.replaceChildren();if($('profileFeaturedBadges'))$('profileFeaturedBadges').hidden=true;if($('profileSocialStatus'))$('profileSocialStatus').textContent='';ownerActions(false)}
 }
 async function load(){
  const n=++serial,t=token();clear()
  if(!t){status(page?'Sign in to manage your activity.':'Sign in to view shared activity badges.');if(page){$('interestSignIn').hidden=false;const a=$('interestSignIn');a.href='/account?returnTo='+encodeURIComponent(location.pathname+location.search)}else{const returnTo='/account?returnTo='+encodeURIComponent(location.pathname+location.search+location.hash);$('interestPublic').append(' ',anchor('Sign in →',returnTo));if($('profilePrimaryAction'))$('profilePrimaryAction').append(anchor('Follow',returnTo,'memberFollow'))}return}
  active=t;status('Loading…')
  try{
   if(showcase){
    const id=showcase.dataset.interestProfile
    const socialBox=$('profileSocialCounts')
    function renderSocial(s){
     if(n!==serial||!socialBox||t!==token())return
     socialBox.replaceChildren()
     for(const [count,label] of [[s.followers,'Followers'],[s.following,'Following']]){if(!Number.isSafeInteger(count)||count<0)continue;const card=el('div',null,'profileSocialCount');card.append(el('strong',(label==='Followers'&&s.followersLowerBound?'≥':'')+Number(count).toLocaleString()),el('small',label));socialBox.append(card)}
     const primary=$('profilePrimaryAction')||socialBox,pref=$('profileFollowPreference')||socialBox
     if(primary!==socialBox)primary.replaceChildren()
     if(pref!==socialBox)pref.replaceChildren()
     $('profileSocialStatus').textContent=''
     if(!s.self&&(s.canFollow||s.followed)){const b=el('button',s.followed?'Following':'+ Follow','memberFollow');b.type='button';b.setAttribute('aria-pressed',String(s.followed));b.onclick=async()=>{b.disabled=true;try{renderSocial(await api('/profiles/social',{profile:id,value:!s.followed},t))}catch(e){$('profileSocialStatus').textContent=e.message}finally{b.disabled=false}};primary.append(b)}
     if(s.self){
      ownerActions(true)
      if(!s.discoverable||s.enabled){
       const note=el('p',s.enabled?'Your profile accepts followers without shared posts or badges.':'Allow eligible adults to follow your profile before you publish or share a badge.')
       const b=el('button',s.enabled?'Turn off follower opt-in':'Allow followers','memberEdit');b.type='button';b.onclick=async()=>{b.disabled=true;try{renderSocial(await api('/profiles/social',{action:'enable',value:!s.enabled},t))}catch(e){$('profileSocialStatus').textContent=e.message}finally{b.disabled=false}}
       pref.append(note,b)
       if(!s.discoverable){const msg=$('profileSocialStatus');const link=anchor('Manage visibility →','#profileAbout');link.dataset.profileTab='profileAbout';msg.append('Followers are off. ',link)}
      }
     }
    }
    api('/profiles/social?profile='+encodeURIComponent(id),null,t).then(renderSocial).catch(()=>{})
    const d=await api('/interests/api?profile='+encodeURIComponent(id),null,t);if(n!==serial||t!==token())return
    renderBadges(d)
    if(d.invites&&!d.self){
     const data=await api('/communities/api',{action:'mine'},t).catch(()=>null);if(n!==serial||!data)return
     const options=data.communities.filter(c=>['owner','moderator'].includes(c.role)&&(c.review==='approved'||c.visibility==='invite')&&!c.archived)
     if(options.length){const wrap=$('interestInvite'),select=el('select'),button=el('button','Send invitation','primary'),msg=el('small');select.setAttribute('aria-label','Choose a party');for(const c of options){const o=el('option',c.name+(c.mode==='paid'?' · paid party':''));o.value=c.slug;select.append(o)}button.onclick=async()=>{button.disabled=true;try{await api('/communities/api',{action:'invite',slug:select.value,target:id},t);if(n===serial)msg.textContent='Invitation sent. They can decide whether to join.'}catch(e){if(n===serial)msg.textContent=e.message}finally{button.disabled=false}};wrap.append(select,button,msg);wrap.hidden=false}
    }
    return
   }
   if(people){
    const d=await api('/interests/api?people='+encodeURIComponent(people),null,t);if(n!==serial)return
    if($('interestCommunityLink'))$('interestCommunityLink').href='/communities/title/'+encodeURIComponent(d.title.key);
    $('interestPeopleTitle').textContent=(d.title.kind==='game'?'Players of ':'Viewers of ')+d.title.name
    const list=$('interestPeopleList');list.replaceChildren(...d.people.map(p=>{const row=el('article',null,'interestEntry'),info=el('div',null,'interestInfo');info.append(anchor(p.name,'/profile/'+p.id),el('small','@'+p.username+' · '+p.status));const face=el('span',p.name.slice(0,1).toUpperCase(),'interestArt interestPersonAvatar');if(typeof p.avatar==='string'&&p.avatar.startsWith('/profile-avatar/'+p.id+'?v=')&&/^\/profile-avatar\/[a-f0-9]{64}\?v=\d+$/.test(p.avatar)){const img=el('img');img.src=p.avatar;img.alt='';img.loading='lazy';img.onerror=()=>img.remove();face.append(img)}row.append(face,info,anchor('View profile →','/profile/'+p.id));return row}));if(!d.people.length)list.append(el('p','No other members have showcased this title yet.'));$('interestPeople').hidden=false;status('');return
   }
   const d=await api('/interests/api',null,t);if(n!==serial)return
   entries=d.entries;catalog=d.catalog;canShare=d.canShare;invites=d.invites;$('interestProfile').href='/profile/'+d.profile;page.hidden=false;status('')
   const chosen=catalog.find(t=>t.key===add);if(chosen){$('interestSearch').value=chosen.name;reveal?.open(false)}
   render()
  }catch(e){if(n===serial){status(e.message);if(page)$('interestSignIn').hidden=false}}
 }
 if(page){
  if(people){document.querySelector('.interestHero h1').textContent='Find people';document.querySelector('.interestHero p:last-child').textContent='Connect through games, anime and movies you enjoy.'}
  window.setupPostNavigation?.()
  reveal=window.mountBrowseSearch?.($('interestSearchPanel'),{label:'Find a game or show',heading:'Find a title',input:$('interestSearch'),extraTrigger:$('interestAdd')})
  $('interestSearch').oninput=renderSearch;$('interestTabs').onclick=e=>{const b=e.target.closest('button[data-kind]');if(b){filter=b.dataset.kind;render()}}
  $('allowInvites').onchange=e=>change({action:'invites',value:e.target.checked})
 }
 window.addEventListener('storage',e=>{if(e.key===sessionKey||e.key===null)load()})
 window.addEventListener('pagehide',e=>{if(e.persisted){serial++;clear()}})
 window.addEventListener('pageshow',e=>{if(e.persisted)load()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token()!==active)load()})
 setInterval(()=>{if(token()!==active)load()},30000)
 load()
})()
