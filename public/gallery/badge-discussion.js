;(async()=>{
 await window.aempyMemberReady
 const root=document.querySelector('[data-badge]');if(!root)return
 const $=id=>document.getElementById(id),key='sb-fyiygeejsylbthfcddgi-auth-token',thread=root.dataset.badge
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n}
 const link=(text,href)=>{const a=node('a',text);a.href=href;return a}
 let generation=0,active=null,controller=null
 function clear(){controller?.abort();$('badgeIdentity').hidden=true;$('badgeDiscussion').hidden=true;$('badgeIdentity').replaceChildren();const box=$('badgeThread');box.replaceChildren();delete box.dataset.thread;delete box.dataset.busy;active=null}
 function token(){return window.memberToken?.()||null}
 async function load(){
  clear();const serial=++generation,t=token();active=t;const request=new AbortController();controller=request
  if(!t){$('badgeStatus').replaceChildren('Sign in to view this interest badge. ',link('Sign in →','/account?returnTo='+encodeURIComponent(location.pathname+location.search)));return}
  $('badgeStatus').textContent='Loading badge…'
  try{
   const r=await fetch('/interests/api?badge='+encodeURIComponent(thread),{headers:{Authorization:'Bearer '+t},cache:'no-store',signal:request.signal}),data=await r.json()
   if(serial!==generation||token()!==t)return
   if(!r.ok)throw Error(data.error||'Badge unavailable.')
   const info=node('div'),art=node('div',data.title.kind==='game'?'GAME':'SHOW','identityAvatar badgeIcon')
   if(data.title.art){try{const u=new URL(data.title.art,location.origin);if(u.origin===location.origin||u.protocol==='https:'&&['static-cdn.jtvnw.net','cdn.cloudflare.steamstatic.com','shared.akamai.steamstatic.com','cdn.akamai.steamstatic.com'].includes(u.hostname)){const img=node('img');img.src=u.href;img.alt='';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();art.append(img)}}catch{}}
   info.append(node('p','SHARED INTEREST BADGE','identityEyebrow'),node('h1',data.title.name),node('p',data.status+' · Self-reported'),link(data.owner.name+' · @'+data.owner.username,'/profile/'+data.id),node('p'),link('Explore title →',data.title.href))
   $('badgeIdentity').append(art,info);$('badgeIdentity').hidden=false;$('badgeDiscussion').hidden=false;$('badgeStatus').textContent=''
   const box=$('badgeThread');box.dataset.thread=thread
   window.mountThreads?.();box.querySelector('.threadToggle')?.click()
  }catch(e){if(serial===generation)$('badgeStatus').textContent=e.message||'Badge unavailable.'}
 }
 window.setupPostNavigation?.()
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null)load()})
 window.addEventListener('pagehide',e=>{generation++;clear()})
 window.addEventListener('pageshow',e=>{if(e.persisted)load()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token()!==active)load()})
 setInterval(()=>{if(token()!==active)load()},30000)
 load()
})()
