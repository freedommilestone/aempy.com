const stories=[
['5 AI tools every indie|game developer|should know','AI Tools','Use ChatGPT to brainstorm quest branches, Copilot to draft unit tests, Blender’s AI-assisted denoiser to clean up renders, ElevenLabs to prototype dialogue, and Whisper to caption playtests. Check licensing before shipping generated assets.'],
['How a solo dev|built a world|with AI','Creator Spotlight','Start with a hand-drawn map and a few rules for how the world works. A solo developer can use a language model to sketch competing histories for each village, then turn the contradictions into clues for players.'],
['10 indie games|worth watching','Indie Games','Explore ten distinct approaches to worldbuilding with Animal Well, Tunic, Cocoon, A Short Hike, Sable, Dredge, Chants of Sennaar, Jusant, Webbed and Tiny Glade.'],
['From sketch to|playable village','AI Tools','Block out a single route through the village. Use generated variations to explore rooflines and colors, then test whether players can still find their way to the windmill.'],
['Designing a hero|with a story','Creator Spotlight','The rolled blanket, oversized goggles and scuffed boots all suggest a journey. Start with a silhouette and choose three objects that tell players where the hero has been.'],
['The quiet magic|of a campfire','Indie Games','A campfire gives players a landmark and a reason to pause. Try dropping the music as the player approaches and letting the crackle of wood carry the scene.']
]
const panel=document.querySelector('dialog'), content=document.querySelector('article'), cards=document.querySelectorAll('.card')
let active=0
function show(html){
 document.querySelector('nav').classList.remove('open')
 content.innerHTML=html
 panel.showModal()
}
function read(i){
 if(i===0){location.href='/articles/ai-tools-for-indie-game-developers';return}
 const [title,category,body]=stories[i]
 show('<span>'+category+'</span><h2>'+title.replaceAll('|',' ')+'</h2><p>'+body+'</p><button onclick="browse(\''+category+'\')">More in '+category+' →</button>')
}
function browse(category){
 show('<h2>'+category+'</h2><input type="search" placeholder="Search stories" aria-label="Search stories"><div></div>')
 if(category==='Discover') content.insertAdjacentHTML('beforeend','<p><a href="/login">Log in</a> · <a href="/studio#waitlist">Studio waitlist</a></p>')
 const input=content.querySelector('input')
 function filter(){
 content.querySelector('div').innerHTML=stories.map(([name,tag],i)=>{
 const title=name.replaceAll('|',' ')
 return (['Discover','Search'].includes(category)||category===tag)&&(title+' '+tag).toLowerCase().includes(input.value.toLowerCase())?'<button onclick="read('+i+')">'+title+'</button>':''
 }).join('')||'<p>No matching stories</p>'
 }
 input.oninput=filter
 filter()
}
const emailField=document.querySelector('#email')
function newsletter(focus=false){
 if(!emailField){
  location.href='/newsletter'+(focus?'#email':'')
  return
 }
 document.querySelector('nav').classList.remove('open')
 emailField.focus()
}
function sponsor(){show('<h2>Sponsor an exhibit</h2><p>Sponsorship requests aren’t open yet.</p>')}
document.addEventListener('submit',event=>{
 if(event.target.id==="shareForm"||event.target.closest(".discussion"))return
 event.preventDefault()
 if(!emailField){
  try {sessionStorage.setItem('newsletterDraft',event.target.querySelector('input').value)} catch {}
  newsletter(true)
  return
 }
 show('<h2>Signups open soon</h2><p>Your address hasn’t been saved. You can read the sample issues below.</p>')
})
if(location.hash==='#waitlist') location.replace('/studio#waitlist')
if(document.getElementById("track")) stories.forEach(([title],i)=>{
 const dot=document.createElement('button')
 dot.ariaLabel=title.replaceAll('|',' ')
 dot.onclick=()=>moveToStory(i)
 track.append(dot)
})
function moveToStory(i){
 active=(i+6)%6
 hall.style.setProperty('--shift',[-92,-185,-273][active%3]+'vw')
 track.style.setProperty('--end',(10.4+active*15.84)+'%')
 Array.from(track.children).forEach((dot,j)=>dot.setAttribute('aria-current',j===active))
 cards.forEach((card,j)=>{
 const n=j+(active>=3?3:0)
 const [title,tag]=stories[n]
 card.innerHTML='<strong>'+title.replaceAll('|','\n')+'</strong><small>'+(tag==='AI Tools'?'AI & GAME DEVELOPMENT':tag.toUpperCase())+' <b>→</b></small>'
 card.onclick=()=>read(n)
 card.style.color=i!==0&&j===active%3?'var(--lime)':''
 })
}
if(document.getElementById("track")) moveToStory(0)

function updateMemberLink(){
  const link=document.querySelector('.memberLink')
  if(link) link.textContent=localStorage.getItem('aempy-member') ? 'Account' : 'Sign in'
}
window.addEventListener('pageshow',updateMemberLink)
window.addEventListener('storage',updateMemberLink)
