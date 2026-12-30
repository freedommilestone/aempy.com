;(()=>{
 const region=document.getElementById('gameSponsors')
 if(!region)return
 const carousel=document.getElementById('sponsorCarousel'),nav=document.getElementById('sponsorNav'),prev=document.getElementById('sponsorPrev'),next=document.getElementById('sponsorNext'),disclosure=document.getElementById('sponsoredDisclosure')
 if(!carousel||!nav||!prev||!next||!disclosure)return
 let paid=false
 function updateNav(){
  const max=Math.max(0,region.scrollWidth-region.clientWidth)
  nav.hidden=max<4||carousel.hidden
  prev.disabled=region.scrollLeft<4;next.disabled=region.scrollLeft>=max-4
 }
 function scrollByCard(direction){
  const card=region.firstElementChild;if(!card)return
  const gap=parseFloat(getComputedStyle(region).columnGap)||0
  region.scrollBy({left:direction*(card.getBoundingClientRect().width+gap),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
 }
 prev.onclick=()=>scrollByCard(-1);next.onclick=()=>scrollByCard(1)
 region.addEventListener('scroll',updateNav,{passive:true});window.addEventListener('resize',updateNav)
 if(typeof ResizeObserver==='function')new ResizeObserver(updateNav).observe(region)
 for(const img of region.querySelectorAll('img')){const fallback=()=>img.hidden=true;img.addEventListener('error',fallback,{once:true});if(img.complete&&!img.naturalWidth)fallback()}
 requestAnimationFrame(updateNav)
 function mount({ad,...ticket}){
  if(!ad||!['forest','night','sunset'].includes(ad.theme)||![ad.url,ad.sponsor,ad.title,ad.pitch].every(v=>typeof v==='string'&&v.trim()))return
  let url;try{url=new URL(ad.url)}catch{return}
  if(url.protocol!=='https:'||!(url.hostname==='store.steampowered.com'||/^[a-z0-9-]+\.itch\.io$/i.test(url.hostname))||url.username||url.password||url.port)return
  const card=document.createElement('a')
  card.className='gameAd '+ad.theme
  card.href=url.href
  card.target='_blank'
  card.rel='sponsored nofollow noopener noreferrer'
  for(const [tag,text] of [['small','Sponsored · '+ad.sponsor],['strong',ad.title],['div',ad.pitch],['b','View on '+(url.hostname==='store.steampowered.com'?'Steam':'itch.io')+' ↗']]){
   const el=document.createElement(tag)
   el.textContent=text
   card.append(el)
  }
  if(!paid){paid=true;region.replaceChildren();disclosure.textContent='Paid placements · separate from community ratings';carousel.hidden=false}
  region.append(card);requestAnimationFrame(updateNav)
  if(typeof IntersectionObserver!=='function')return
  let visible=false,timer
  const obstructed=()=>!!document.querySelector('dialog[open]')||!!card.closest('[hidden]')||card.getClientRects().length===0
  function check(){
   clearTimeout(timer)
   if(!visible||document.hidden||obstructed())return
   timer=setTimeout(()=>{
    if(!card.isConnected||document.hidden||!visible||obstructed())return
    observer.disconnect();modal.disconnect()
    document.removeEventListener('visibilitychange',check)
    fetch('/boosts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'impression',...ticket}),keepalive:true}).catch(()=>{})
   },2000)
  }
  const observer=new IntersectionObserver(([entry])=>{visible=entry.intersectionRatio>=.5;check()},{threshold:[.5]})
  const modal=new MutationObserver(check)
  for(const dialog of document.querySelectorAll('dialog'))modal.observe(dialog,{attributes:true,attributeFilter:['open']})
  observer.observe(card)
  document.addEventListener('visibilitychange',check)
 }
 // Sample cards are editorial previews, never paid campaigns or impression events.
 // Only server-approved adult-audience paid inventory replaces the previews.
 Promise.resolve(window.aempyMemberReady).catch(()=>{}).then(()=>fetch('/boosts?placement=games',{cache:'no-store'})).then(r=>r.ok?r.json():null).then(data=>{if(Array.isArray(data?.active))data.active.slice(0,3).forEach(mount)}).catch(()=>{})
})()
