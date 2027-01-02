;(async()=>{
 await window.aempyMemberReady
 const $=id=>document.getElementById(id),sessionKey='sb-fyiygeejsylbthfcddgi-auth-token',showcase=document.querySelector('[data-interest-profile]')
 if(!showcase)return
 const token=()=>{try{const s=JSON.parse(localStorage.getItem(sessionKey)||'null');return s?.user?.id&&typeof s.access_token==='string'&&s.expires_at>Date.now()/1000?s.access_token:null}catch{return null}}
 const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node}
 const anchor=(text,url,cls)=>{const a=el('a',text,cls);a.href=url;return a}
 let active=null,serial=0
 const status=msg=>$('interestPublic').textContent=msg
 const api=async (url,body,t=token())=>{if(!t)throw Error('Sign in to continue.');const res=await fetch(url,{cache:'no-store',headers:{Authorization:'Bearer '+t,...(body?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{} )});const r=await res.json();if(t!==token())throw Error('Account changed.');if(!res.ok)throw Error(r.error||'Could not connect. Try again.');return r}
 const titleLink=key=>'/communities/title/'+encodeURIComponent(key)
 function art(t){
  const cover=el('span',String(t.name||'?').slice(0,2).toUpperCase(),'memberCommunityArtwork')
  try{if(typeof t.art!=='string'||!t.art)return cover;const u=new URL(t.art,location.origin);if(u.protocol==='https:'&&(u.origin===location.origin||['static-cdn.jtvnw.net','cdn.cloudflare.steamstatic.com','shared.akamai.steamstatic.com','cdn.akamai.steamstatic.com','images.squarespace-cdn.com','www.ghibli.jp','lumiere-a.akamaihd.net','dw9to29mmj727.cloudfront.net','www.toei-animation.com'].includes(u.hostname))){const img=el('img');img.src=u.href;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();cover.append(img)}}catch{}
  return cover
 }
 function memberCommunity(t){
  const tile=el('article',null,'memberCommunityRow'),link=anchor('',titleLink(t.key),'memberCommunityIdentity'),info=el('span',null,'memberCommunityText')
  info.append(el('strong',t.name),el('small','Community member'))
  link.append(art(t),info,el('span','›','memberCommunityArrow'));tile.append(link);return tile
 }
 function ownerActions(self,resolved=true){
  const primary=$('profilePrimaryAction'),visitor=$('profileVisitorActions')
  if(visitor){visitor.hidden=self||!resolved;if(visitor.hidden&&$('profileMore'))$('profileMore').open=false}
  if(self&&primary){primary.replaceChildren(anchor('Edit profile','/account?settings=1','memberEdit'))}
  for(const menu of document.querySelectorAll('[data-owner-post-action]')){menu.hidden=!self;if(!self)menu.open=false}
  for(const box of document.querySelectorAll('[data-owner-action]')){
   box.replaceChildren();box.hidden=!self
   if(self){const collections=box.closest('#profileCollections');box.append(anchor(collections?'Manage collections':'Create a post',collections?'/collections/manage':'/create','memberPrimary'))}
  }
 }
 function renderCommunities(d){
  const box=$('interestPublic'),preview=$('profileBadgePreview'),shelf=$('profileFeaturedBadges')
  box.replaceChildren()
  const entries=(Array.isArray(d.entries)?d.entries:[]).filter(t=>t&&/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(t.key)&&t.visible!==false)
  if(d.self)box.append(anchor('Manage communities →','/account?view=profile&section=interests','memberManage'))
  if(entries.length){
   const list=el('div',null,'memberCommunityList');list.append(...entries.map(memberCommunity));box.append(list)
  }else{
   const blank=el('div',null,'profileEmpty');blank.append(el('h3',d.self?'No joined communities yet':'No shared communities yet'),el('p',d.self?'Find a title and join its community.':'Joined title communities will appear here.'));if(d.self)blank.append(anchor('Discover titles','/discover','memberPrimary'));box.append(blank)
  }
  if(preview&&shelf){preview.replaceChildren(...entries.slice(0,4).map(memberCommunity));shelf.hidden=!entries.length}
  ownerActions(d.self)
 }
 function clear(){
  active=null;$('interestPublic').replaceChildren();$('interestInvite').replaceChildren();$('interestInvite').hidden=true;$('profileSocialCounts')?.replaceChildren();$('profilePrimaryAction')?.replaceChildren();$('profileFollowPreference')?.replaceChildren();$('profileBadgePreview')?.replaceChildren();if($('profileFeaturedBadges'))$('profileFeaturedBadges').hidden=true;if($('profileSocialStatus'))$('profileSocialStatus').textContent='';ownerActions(false,false)
 }
 async function load(){
  const n=++serial,t=token();clear()
  if(!t){ownerActions(false);status('Sign in to view joined communities.');const returnTo='/account?returnTo='+encodeURIComponent(location.pathname+location.search+location.hash);$('interestPublic').append(' ',anchor('Sign in →',returnTo));if($('profilePrimaryAction'))$('profilePrimaryAction').append(anchor('Follow',returnTo,'memberFollow'));return}
  active=t;status('Loading…')
  try{
   if(showcase){
    const id=showcase.dataset.interestProfile
    const socialBox=$('profileSocialCounts')
    function renderSocial(s){
     if(n!==serial||!socialBox||t!==token())return
     socialBox.replaceChildren()
     for(const [count,label,view] of [[s.following,'Following','following'],[s.followers,'Followers','followers']]){if(!Number.isSafeInteger(count)||count<0)continue;const card=s.self?anchor('',view==='followers'?'/followers':'/following','profileSocialCount'):el('div',null,'profileSocialCount');card.append(el('strong',(label==='Followers'&&s.followersLowerBound?'≥':'')+Number(count).toLocaleString()),el('small',label));if(s.self)card.setAttribute('aria-label','View '+label.toLowerCase()+' list');socialBox.append(card)}
     const primary=$('profilePrimaryAction')||socialBox,pref=$('profileFollowPreference')||socialBox
     if(primary!==socialBox)primary.replaceChildren()
     if(pref!==socialBox)pref.replaceChildren()
     $('profileSocialStatus').textContent=''
     ownerActions(s.self)
     if(!s.self&&(s.canFollow||s.followed)){const b=el('button',s.followed?'Following':'Follow','memberFollow');b.type='button';b.setAttribute('aria-pressed',String(s.followed));b.onclick=async()=>{b.disabled=true;try{renderSocial(await api('/profiles/social',{profile:id,value:!s.followed},t));window.aempyConnectionsChanged?.()}catch(e){$('profileSocialStatus').textContent=e.message}finally{b.disabled=false}};primary.append(b)}
     if(s.self){
      ownerActions(true)
      if(!s.discoverable||s.enabled){
       const note=el('p',s.enabled?'Your profile accepts followers without posts or community memberships.':'Allow eligible adults to follow your profile before you publish or join a community.')
       const b=el('button',s.enabled?'Turn off follower opt-in':'Allow followers','memberEdit');b.type='button';b.onclick=async()=>{b.disabled=true;try{renderSocial(await api('/profiles/social',{action:'enable',value:!s.enabled},t))}catch(e){$('profileSocialStatus').textContent=e.message}finally{b.disabled=false}}
       pref.append(note,b)
       if(!s.discoverable){const msg=$('profileSocialStatus');const link=anchor('Manage visibility →','#profileAbout');link.dataset.profileAbout='';msg.append('Followers are off. ',link)}
      }
     }
    }
    api('/profiles/social?profile='+encodeURIComponent(id),null,t).then(renderSocial).catch(()=>{})
    const d=await api('/interests/api?profile='+encodeURIComponent(id),null,t);if(n!==serial||t!==token())return
    renderCommunities(d)
    if(d.invites&&!d.self){
     const data=await api('/communities/api',{action:'mine'},t).catch(()=>null);if(n!==serial||!data)return
     const keys=new Set(d.entries.map(t=>t.key));const options=data.communities.filter(c=>['owner','moderator'].includes(c.role)&&(c.review==='approved'||c.visibility==='invite')&&!c.archived&&(!c.titleKey||keys.has(c.titleKey)))
     if(options.length){const wrap=$('interestInvite'),select=el('select'),button=el('button','Send invitation','primary'),msg=el('small');select.setAttribute('aria-label','Choose a party');for(const c of options){const o=el('option',c.name+(c.mode==='paid'?' · paid party':''));o.value=c.slug;select.append(o)}button.onclick=async()=>{button.disabled=true;try{await api('/communities/api',{action:'invite',slug:select.value,target:id},t);if(n===serial)msg.textContent='Invitation sent. They can decide whether to join.'}catch(e){if(n===serial)msg.textContent=e.message}finally{button.disabled=false}};wrap.append(select,button,msg);wrap.hidden=false}
    }
    return
   }
  }catch(e){if(n===serial)status(e.message)}
 }
 window.addEventListener('storage',e=>{if(e.key===sessionKey||e.key===null||['aempy-membership-refresh','aempy-badge-refresh'].includes(e.key))load()})
 window.addEventListener('pagehide',e=>{if(e.persisted){serial++;clear()}})
 window.addEventListener('pageshow',e=>{if(e.persisted)load()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token()!==active)load()})
 setInterval(()=>{if(token()!==active)load()},30000)
 load()
})()
