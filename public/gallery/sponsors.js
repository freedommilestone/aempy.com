;(()=>{
 const region=document.getElementById('gameSponsors')
 if(!region)return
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
  region.hidden=false;region.append(card)
  if(typeof IntersectionObserver!=='function')return
  let visible=false,timer
  const obstructed=()=>!!document.querySelector('dialog[open]')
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
 // Preserve the server's adult-audience eligibility and verified campaign
 // inventory. No house ads, placeholder sponsors or synthetic impressions.
 Promise.resolve(window.aempyMemberReady).catch(()=>{}).then(()=>fetch('/boosts?placement=games',{cache:'no-store'})).then(r=>r.ok?r.json():null).then(data=>{if(Array.isArray(data?.active))data.active.slice(0,3).forEach(mount)}).catch(()=>{})
})()
