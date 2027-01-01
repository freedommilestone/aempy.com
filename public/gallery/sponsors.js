;(()=>{
 let games=[]
 try{const snapshot=JSON.parse(document.getElementById('discoverSnapshot')?.textContent||'{}');if(Array.isArray(snapshot.games))games=snapshot.games}catch{}
 function setupRail(ids){
 const [region,carousel,nav,prev,next,disclosure]=ids.map(id=>document.getElementById(id))
 if(!region||!carousel||!nav||!prev||!next||!disclosure)return null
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
 function hideBrokenImage(img){const fallback=()=>img.hidden=true;img.addEventListener('error',fallback,{once:true});if(img.complete&&!img.naturalWidth)fallback()}
 for(const img of region.querySelectorAll('img'))hideBrokenImage(img)
 requestAnimationFrame(updateNav)
 function mount({ad,...ticket}){
  if(!ad||!['forest','night','sunset'].includes(ad.theme)||![ad.url,ad.sponsor,ad.title,ad.pitch].every(v=>typeof v==='string'&&v.trim()))return
  let url;try{url=new URL(ad.url)}catch{return}
  if(url.protocol!=='https:'||!(url.hostname==='store.steampowered.com'||/^[a-z0-9-]+\.itch\.io$/i.test(url.hostname))||url.username||url.password||url.port)return
  const card=document.createElement('a')
  card.className='gameAd featuredGame '+ad.theme
  card.href=url.href
  card.target='_blank'
  card.rel='sponsored nofollow noopener noreferrer'
  // Match official artwork to the exact Steam application ID, never to
  // advertiser-supplied HTML or a similar-looking title.
  const artwork=document.createElement('span');artwork.className='featureArtwork';artwork.setAttribute('aria-hidden','true')
  const steamId=url.hostname==='store.steampowered.com'&&url.pathname.match(/^\/app\/([1-9]\d{0,9})(?:\/|$)/)?.[1]
  const game=steamId&&games.find(g=>String(g.id)===steamId)
  if(game&&typeof game.art==='string'&&/^\/gallery\/games\/[a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i.test(game.art)){
   const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';img.src=game.art;artwork.append(img);hideBrokenImage(img)
  }
  const shade=document.createElement('span');shade.className='featureShade';shade.setAttribute('aria-hidden','true')
  const label=document.createElement('small');label.className='featureDisclosure';label.textContent='Ad · '+ad.sponsor
  const copy=document.createElement('div');copy.className='featureCopy'
  for(const [tag,text,cls] of [['strong',ad.title,''],['span',ad.pitch,'featurePitch'],['b','View on '+(url.hostname==='store.steampowered.com'?'Steam':'itch.io')+' ↗','']]){
   const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;copy.append(el)
  }
  card.append(artwork,shade,label,copy)
  const reportClick=e=>{if(!e.isTrusted)return;fetch('/boosts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'click',...ticket}),keepalive:true}).catch(()=>{})}
  card.addEventListener('click',reportClick);card.addEventListener('auxclick',e=>{if(e.button===1)reportClick(e)})
  if(!paid){paid=true;region.replaceChildren();disclosure.textContent='Includes paid placements';carousel.hidden=false;const section=carousel.closest('section');if(section)section.hidden=false}
  region.append(card);requestAnimationFrame(updateNav)
  if(typeof IntersectionObserver!=='function')return true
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
  return true
 }
 return mount
 }
 const rails=[setupRail(['gameSponsors','sponsorCarousel','sponsorNav','sponsorPrev','sponsorNext','sponsoredDisclosure']),setupRail(['secondaryGameSponsors','secondarySponsorCarousel','secondarySponsorNav','secondarySponsorPrev','secondarySponsorNext','secondarySponsoredDisclosure'])].filter(Boolean)
 if(!rails.length)return
 // Sample cards are editorial previews, never paid campaigns or impression events.
 // Only server-approved adult-audience paid inventory replaces the previews.
 Promise.resolve(window.aempyMemberReady).catch(()=>{}).then(()=>fetch('/boosts?placement=games',{cache:'no-store'})).then(r=>r.ok?r.json():null).then(data=>{if(Array.isArray(data?.active)){let index=0;const seen=new Set();for(const offer of data.active.slice(0,3)){if(!offer?.ad||seen.has(offer.ad.url))continue;if(rails[index%rails.length](offer)){seen.add(offer.ad.url);index++}}}}).catch(()=>{})
})()
