// DOM counterpart of the shared title emblem. Use only catalog-supplied artwork.
window.aempyActivityEmblem=(title,classes='')=>{
 const badge=document.createElement('span');badge.className=classes+' activityEmblem';badge.dataset.emblemKey=title.key;badge.setAttribute('aria-hidden','true')
 let hash=2166136261;const key=String(title.key||'')
 for(let i=0;i<key.length;i++)hash=Math.imul(hash^key.charCodeAt(i),16777619)
 badge.style.setProperty('--badge-hue',String((hash>>>0)%360))
 const face=document.createElement('span');face.className='activityEmblemFace'
 const initials=document.createElement('strong');initials.textContent=String(title.name||'').trim().split(/\s+/).slice(0,3).map(part=>Array.from(part)[0]||'').join('').toUpperCase()||'•';face.append(initials)
 if(title.art)try{
  const raw=String(title.art),u=new URL(raw,location.origin)
  const local=/^\/gallery\/[a-zA-Z0-9/_\-.]+$/.test(raw)&&!raw.includes('..')
  const hosts=['static-cdn.jtvnw.net','cdn.cloudflare.steamstatic.com','shared.akamai.steamstatic.com','cdn.akamai.steamstatic.com','images.squarespace-cdn.com','www.ghibli.jp','lumiere-a.akamaihd.net','dw9to29mmj727.cloudfront.net','www.toei-animation.com']
  if(local||u.protocol==='https:'&&!u.username&&!u.password&&hosts.includes(u.hostname)){
   const img=document.createElement('img');img.src=u.href;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.hidden=true;face.append(img)
  }
 }catch{}
 badge.append(face);return badge
}
