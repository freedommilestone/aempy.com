;(()=>{
 function mount({ad,...ticket}){
  const card=document.createElement('a')
  card.className='gameAd '+ad.theme
  card.href=ad.url
  card.target='_blank'
  card.rel='sponsored nofollow noopener noreferrer'
  for(const [tag,text] of [['small','Sponsored · '+ad.sponsor],['strong',ad.title],['div',ad.pitch],['b','View on '+(new URL(ad.url).hostname==='store.steampowered.com'?'Steam':'itch.io')+' ↗']]){
   const el=document.createElement(tag)
   el.textContent=text
   card.append(el)
  }
  document.getElementById('gameSponsors').append(card)
  let visible=false,timer
  function check(){
   clearTimeout(timer)
   if(!visible||document.hidden||document.querySelector('dialog[open]'))return
   timer=setTimeout(()=>{
    if(!card.isConnected||document.hidden)return
    observer.disconnect()
    modal.disconnect()
    document.removeEventListener('visibilitychange',check)
    fetch('/boosts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'impression',...ticket}),keepalive:true}).catch(()=>{})
   },2000)
  }
  const observer=new IntersectionObserver(([entry])=>{visible=entry.intersectionRatio>=.5;check()},{threshold:[.5]})
  const modal=new MutationObserver(check)
  modal.observe(document.querySelector('dialog'),{attributes:true,attributeFilter:['open']})
  observer.observe(card)
  document.addEventListener('visibilitychange',check)
 }
 fetch('/boosts?placement=games').then(r=>r.json()).then(data=>data.active.forEach(mount)).catch(()=>{})
})()
