(()=>{
 const $=id=>document.getElementById(id),query=new URLSearchParams(location.search)
 const videoForm=$('videoForm'),articleForm=$('articleForm')
 const token=()=>window.memberToken()
 const signIn=()=>'/account?returnTo='+encodeURIComponent('/create?type=article'+($('articleGame').value?'&game='+encodeURIComponent($('articleGame').value):''))
 let type='video',busy=false,previewId=''
 window.setupPostNavigation()
 for(const link of document.querySelectorAll('.postBottomNav .postMobileCreate,header .postCreate')){link.setAttribute('aria-current','page');link.addEventListener('click',e=>e.preventDefault())}
 if(token())document.querySelector('.memberLink').textContent='Account'
 const choices=[...document.querySelectorAll('[data-create-type]')]
 const img=$('previewThumb'),mini=$('mobileThumb')
 function videoLink(value){
  try{
   const url=new URL(value.trim())
   if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return null
   const host=url.hostname.replace(/^(www|m)\./,'')
   const id=host==='youtu.be'?url.pathname.split('/')[1]:host==='youtube.com'?(url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1]):null
   return id&&/^[-_a-zA-Z0-9]{11}$/.test(id)?{id,short:host==='youtube.com'&&url.pathname.startsWith('/shorts/')}:null
  }catch{return null}
 }
 img.onerror=()=>{img.hidden=true}
 mini.onerror=()=>{$('mobileLinkPreview').hidden=true}
 function refreshPreview(){
  const article=type==='article',parsed=article?null:videoLink($('videoUrl').value)
  if(parsed){
   if(parsed.id!==previewId){previewId=parsed.id;img.src='https://i.ytimg.com/vi/'+parsed.id+'/hqdefault.jpg';img.hidden=false;mini.src=img.src;$('mobileLinkPreview').hidden=false}
   $('videoLinkHint').textContent='Link format looks good. Availability is checked when you publish.'
  }else{previewId='';img.hidden=true;img.removeAttribute('src');mini.removeAttribute('src');$('mobileLinkPreview').hidden=true;$('videoLinkHint').textContent=$('videoUrl').value?'Use a public YouTube video or Shorts URL.':'YouTube videos, Shorts and public recordings are supported.'}
  $('mediaPreview').classList.toggle('shortPreview',type==='short')
  $('mediaPreview').classList.toggle('articlePreview',article)
  $('previewTitle').textContent=article?$('articleTitle').value.trim()||'Your article':type==='short'?'Your Short':'Your video'
  $('previewMeta').textContent=article?$('articleContent').value.trim().slice(0,180)||'Your article preview appears here.':parsed?[$('videoGame').value.trim(),$('videoCategory').value].filter(Boolean).join(' · '):'Paste a link to preview its thumbnail.'
  $('previewNote').textContent=article?'Preview only. Articles are published as text.':'Video title and channel are verified during publishing.'
  $('articleCount').textContent=$('articleContent').value.length.toLocaleString()+' / 20,000 characters'
 }
 function select(next){
  if(busy)return
  if(!['video','short','article'].includes(next))next='video'
  if(next==='article'&&!$('articleGame').value)$('articleGame').value=$('videoGame').value
  if(next!=='article'&&!$('videoGame').value)$('videoGame').value=$('articleGame').value
  type=next
  for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.createType===type))
  const article=type==='article'
  $('videoEditor').hidden=article
  $('articleEditor').hidden=!article
  $('articleGate').hidden=!!token()
  articleForm.hidden=!token()
  $('articleSignIn').href=signIn()
  $('articleSignUp').href=signIn()+'&signup=1'
  $('videoTitle').textContent=type==='short'?'Share a Short':'Share a video'
  $('publishVideo').textContent=type==='short'?'Publish Short →':'Publish video →'
  const url=new URL(location.href);url.searchParams.set('type',type);history.replaceState(null,'',url.pathname+url.search)
  refreshPreview()
 }
 function errorFor(tags){
  const values=[...new Set(tags.split(',').map(s=>s.trim().replace(/^#+/,'').trim()).filter(Boolean))]
  return values.length>12||values.some(t=>t.length>40)?'Use up to 12 tags, each 40 characters or fewer.':''
 }
 async function publish(form,body,headers,status){
  if(busy)return
  busy=true;form.querySelector('button[type=submit]').disabled=true;choices.forEach(b=>b.disabled=true)
  status.textContent='Publishing…';status.classList.remove('createError')
  try{
   const response=await fetch('/videos',{method:'POST',headers,body:JSON.stringify(body)})
   const result=await response.json()
   if(!response.ok)throw Error(result.message||'Could not publish. Try again.')
   if(!Array.isArray(result))throw Error('Could not confirm publication. Check your posts before trying again.')
   const created=body.action==='post'?result.find(p=>p.id===body.id&&p.mine):result[0]?.article&&result[0]?.mine?result[0]:null
   const link=created&&/^[-_a-zA-Z0-9]{11}$/.test(created.id)?(created.article?'/articles/':'/watch/')+created.id:'/'
   $('successTitle').textContent=body.action==='article'?'Article published!':body.short?'Short published!':'Video published!'
   $('successText').textContent=created?.title?created.title+' is now public on Aempy.':'Your post was published. Visit Home to see it.'
   $('successLink').href=link;$('successLink').textContent=link==='/'?'Browse Home →':'View your post →'
   $('createLayout').hidden=true;$('createSuccess').hidden=false;$('createSuccess').focus()
   window.scrollTo({top:0,behavior:'auto'})
   form.reset();status.textContent=''
  }catch(error){status.textContent=error.message||'Could not publish. Try again.';status.classList.add('createError')}
  finally{busy=false;form.querySelector('button[type=submit]').disabled=false;choices.forEach(b=>b.disabled=false)}
 }
 function fail(status,message){status.textContent=message;status.classList.add('createError')}
 videoForm.addEventListener('submit',event=>{
  event.preventDefault()
  const values=Object.fromEntries(new FormData(videoForm)),parsed=videoLink(values.url)
  const status=$('videoStatus')
  if(!parsed)return fail(status,'Enter a valid public YouTube video or Shorts link.')
  if(!values.game.trim())return fail(status,'Enter a game title.')
  const tagError=errorFor(values.tags);if(tagError)return fail(status,tagError)
  publish(videoForm,{action:'post',id:parsed.id,short:type==='short',game:values.game,category:values.category,description:values.description,tags:values.tags},{'Content-Type':'application/json'},status)
 })
 articleForm.addEventListener('submit',event=>{
  event.preventDefault();const status=$('articleStatus')
  const accessToken=token()
  if(!accessToken)return fail(status,'Your sign-in has expired. Sign in again before publishing.')
  const values=Object.fromEntries(new FormData(articleForm))
  if(!values.title.trim()||!values.game.trim()||!values.description.trim())return fail(status,'Enter a title, game and article text.')
  const tagError=errorFor(values.tags);if(tagError)return fail(status,tagError)
  publish(articleForm,{action:'article',title:values.title,game:values.game,description:values.description,tags:values.tags},{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},status)
 })
 choices.forEach(button=>button.addEventListener('click',()=>select(button.dataset.createType)))
 $('videoUrl').addEventListener('input',()=>{const parsed=videoLink($('videoUrl').value);if(parsed?.short&&type==='video')select('short');else refreshPreview()})
 for(const id of ['videoGame','videoCategory','articleTitle','articleContent'])$(id).addEventListener('input',refreshPreview)
 $('createAnother').addEventListener('click',()=>{$('createSuccess').hidden=true;$('createLayout').hidden=false;select('video');choices[0].focus()})
 const game=query.get('game');if(game&&game.length<=65){$('videoGame').value=game;$('articleGame').value=game}
 select(query.get('type')||'video')
})()
