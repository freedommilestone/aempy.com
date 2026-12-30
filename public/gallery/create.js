(async()=>{
 await window.aempyMemberReady
 const $=id=>document.getElementById(id),query=new URLSearchParams(location.search)
 const videoForm=$('videoForm'),articleForm=$('articleForm')
 const token=()=>window.memberToken()
 const eligible=()=>!!token()&&window.AEMPY_AUDIENCE==='adult'
 const returnPath=(format)=>'/create?type='+format+(topic==='ai'?'&topic=ai':topic==='entertainment'?'&topic=entertainment'+(mediaSelect(format).value?'&title='+encodeURIComponent(mediaSelect(format).value):''):format==='article'&&$('articleGame').value?'&game='+encodeURIComponent($('articleGame').value):'')
 const signIn=()=>'/account?returnTo='+encodeURIComponent(returnPath('article'))
 const mediaSelect=format=>$(format==='article'?'articleMedia':'videoMedia')
 let type='video',topic='gaming',busy=false,previewId=''
 window.setupPostNavigation()
 for(const link of document.querySelectorAll('.postBottomNav .postMobileCreate,header .postCreate')){link.setAttribute('aria-current','page');link.addEventListener('click',e=>e.preventDefault())}
 if(token())document.querySelector('.memberLink').textContent='Account'
 const choices=[...document.querySelectorAll('[data-create-type]')]
 const topicChoices=[...document.querySelectorAll('[data-create-topic]')]
 const gamingFields=$('videoGameFields'),aiFields=$('videoAIFields')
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
  $('previewMeta').textContent=article?$('articleContent').value.trim().slice(0,180)||'Your article preview appears here.':parsed?(topic==='ai'?['AI Entertainment',$('aiType').selectedOptions[0]?.textContent].filter(Boolean).join(' · '):[topic==='entertainment'?$('videoMedia').selectedOptions[0]?.textContent:$('videoGame').value.trim(),$('videoCategory').value].filter(Boolean).join(' · ')):'Paste a link to preview its thumbnail.'
  $('previewNote').textContent=article?'Preview only. Articles are published as text.':'Video title and channel are verified during publishing.'
  $('articleCount').textContent=$('articleContent').value.length.toLocaleString()+' / 20,000 characters'
 }
 function select(next){
  if(busy)return
  if(!['video','short','article'].includes(next)||topic==='ai'&&next==='article')next='video'
  if(next==='article'&&!$('articleGame').value)$('articleGame').value=$('videoGame').value
  if(next!=='article'&&!$('videoGame').value)$('videoGame').value=$('articleGame').value
  if(topic==='entertainment'){const previous=mediaSelect(type).value;if(previous)mediaSelect(next).value=previous}
  type=next
  for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.createType===type))
  const article=type==='article'
  $('videoEditor').hidden=article
  $('articleEditor').hidden=!article
  const ai=topic==='ai',ent=topic==='entertainment'
  gamingFields.hidden=ai;aiFields.hidden=!ai
  for(const el of gamingFields.querySelectorAll('input,select'))el.disabled=ai
  for(const el of aiFields.querySelectorAll('input,select'))el.disabled=!ai
  $('videoGameInput').hidden=ent;$('videoGame').disabled=ai||ent;$('videoGame').required=!ai&&!ent
  $('videoMediaInput').hidden=!ent;$('videoMedia').disabled=!ent;$('videoMedia').required=ent
  $('videoMediaRightsRow').hidden=!ent;$('videoMediaRights').disabled=!ent;$('videoMediaRights').required=ent
  $('articleGameInput').hidden=ent;$('articleGame').disabled=ent;$('articleGame').required=!ent
  $('articleMediaInput').hidden=!ent;$('articleMedia').disabled=!ent;$('articleMedia').required=ent;$('articleMediaRights').disabled=!ent;$('articleMediaRights').required=ent
  const categories=ent?['Reviews','Guides','Highlights','Trailers']:['Gameplay','Highlights','Guides','Speedruns','Reviews','Trailers']
  const category=$('videoCategory'),chosen=category.value
  category.replaceChildren(...categories.map(c=>new Option(c,c)));if(categories.includes(chosen))category.value=chosen
  $('videoGame').required=!ai&&!ent;$('aiUse').required=ai;$('aiType').required=ai;$('aiRights').required=ai
  $('aiGate').hidden=eligible();videoForm.hidden=!eligible()
  if(window.AEMPY_AUDIENCE==='teen'){$('aiGate').querySelector('h3').textContent='Publishing is not available for this account';$('aiGate').querySelector('p').textContent='Browse content appropriate for your age. Publishing is available to eligible adults.'}
  const nextSignIn='/account?returnTo='+encodeURIComponent(returnPath(type))
  $('aiSignIn').href=nextSignIn;$('aiSignUp').href=nextSignIn+'&signup=1'
  $('videoOwnership').textContent=ai?'Your Aempy account owns this listing. The original YouTube channel is credited; payout eligibility and rights still apply.':'Shared YouTube posts retain their source channel; management is tied to this browser.'
  choices.find(b=>b.dataset.createType==='article').hidden=ai
  topicChoices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.createTopic===topic)))
  $('articleGate').hidden=eligible()
  articleForm.hidden=!eligible()
  if(window.AEMPY_AUDIENCE==='teen'){$('articleGate').querySelector('h3').textContent='Publishing is not available for this account';$('articleGate').querySelector('p').textContent='Browse content appropriate for your age. Publishing is available to eligible adults.'}
  $('articleSignIn').href=signIn()
  $('articleSignUp').href=signIn()+'&signup=1'
  $('videoTitle').textContent=type==='short'?'Share a Short':'Share a video'
  $('publishVideo').textContent=type==='short'?'Publish Short →':'Publish video →'
  const url=new URL(location.href);url.searchParams.set('type',type);if(topic!=='gaming')url.searchParams.set('topic',topic);else url.searchParams.delete('topic');if(ent&&mediaSelect(type).value)url.searchParams.set('title',mediaSelect(type).value);else url.searchParams.delete('title');history.replaceState(null,'',url.pathname+url.search)
  refreshPreview()
 }
 function errorFor(tags){
  const values=[...new Set(tags.split(',').map(s=>s.trim().replace(/^#+/,'').trim()).filter(Boolean))]
  return values.length>12||values.some(t=>t.length>40)?'Use up to 12 tags, each 40 characters or fewer.':''
 }
 async function publish(form,body,headers,status){
  if(busy)return
  busy=true;form.querySelector('button[type=submit]').disabled=true;[...choices,...topicChoices].forEach(b=>b.disabled=true)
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
   const seriesId=created?.ai?.seriesId;const seriesLink=$('successSeries');seriesLink.hidden=!(seriesId&&/^[a-z0-9][a-z0-9-]{0,59}-[a-f0-9]{16}$/.test(seriesId));if(!seriesLink.hidden)seriesLink.href='/series/'+seriesId;
   $('successLink').href=link;$('successLink').textContent=link==='/'?'Browse Home →':'View your post →'
   $('createLayout').hidden=true;$('createSuccess').hidden=false;$('createSuccess').focus()
   window.scrollTo({top:0,behavior:'auto'})
   form.reset();status.textContent=''
  }catch(error){status.textContent=error.message||'Could not publish. Try again.';status.classList.add('createError')}
  finally{busy=false;form.querySelector('button[type=submit]').disabled=false;[...choices,...topicChoices].forEach(b=>b.disabled=false)}
 }
 function fail(status,message){status.textContent=message;status.classList.add('createError')}
 videoForm.addEventListener('submit',event=>{
  event.preventDefault()
  const values=Object.fromEntries(new FormData(videoForm)),parsed=videoLink(values.url)
  const status=$('videoStatus')
  if(!eligible())return fail(status,'Sign in and confirm your age to publish.')
  if(!parsed)return fail(status,'Enter a valid public YouTube video or Shorts link.')
  if(topic==='gaming'&&!values.game?.trim())return fail(status,'Enter a game title.')
  const tagError=errorFor(values.tags);if(tagError)return fail(status,tagError)
  const body={action:'post',id:parsed.id,short:type==='short',game:values.game,category:values.category,description:values.description,tags:values.tags}
  const headers={'Content-Type':'application/json',...(token()?{Authorization:'Bearer '+token()}:{})}
  if(topic==='entertainment'){if(!values.mediaTitleId||!values.mediaRights)return fail(status,'Choose a title and confirm your rights.');body.mediaTitleId=values.mediaTitleId;body.rightsConfirmed=true;delete body.game}
  if(topic==='ai'){
   const accessToken=token();if(!accessToken)return fail(status,'Sign in to publish AI entertainment.')
   const seriesTitle=values.aiSeries?.trim()||'',episode=values.aiEpisode?Number(values.aiEpisode):undefined
   if((seriesTitle&&!Number.isInteger(episode))||(!seriesTitle&&episode!==undefined))return fail(status,'Enter both a series title and an episode number, or leave both blank.')
   if(!values.aiUse||!values.aiRights)return fail(status,'Choose AI disclosure and confirm your content rights.')
   headers.Authorization='Bearer '+accessToken
   body.ai={type:values.aiType,aiUse:values.aiUse,rightsConfirmed:true,...(seriesTitle?{seriesTitle,episode}:{})}
   body.game='AI Entertainment';delete body.category
  }
  publish(videoForm,body,headers,status)
 })
 articleForm.addEventListener('submit',event=>{
  event.preventDefault();const status=$('articleStatus')
  const accessToken=token()
  if(!accessToken)return fail(status,'Your sign-in has expired. Sign in again before publishing.')
  const values=Object.fromEntries(new FormData(articleForm))
  if(!values.title.trim()||!(topic==='entertainment'?values.mediaTitleId&&values.mediaRights:values.game?.trim())||!values.description.trim())return fail(status,'Enter a title, game and article text.')
  const tagError=errorFor(values.tags);if(tagError)return fail(status,tagError)
  publish(articleForm,{action:'article',title:values.title,...(topic==='entertainment'?{mediaTitleId:values.mediaTitleId,rightsConfirmed:true}:{game:values.game}),description:values.description,tags:values.tags},{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},status)
 })
 choices.forEach(button=>button.addEventListener('click',()=>select(button.dataset.createType)))
 topicChoices.forEach(button=>button.addEventListener('click',()=>{if(busy)return;topic=button.dataset.createTopic;select(type)}))
 $('videoUrl').addEventListener('input',()=>{const parsed=videoLink($('videoUrl').value);if(parsed?.short&&type==='video')select('short');else refreshPreview()})
 for(const id of ['videoGame','videoCategory','articleTitle','articleContent','aiType','aiUse','aiSeries','aiEpisode'])$(id).addEventListener('input',refreshPreview)
 $('createAnother').addEventListener('click',()=>{$('createSuccess').hidden=true;$('createLayout').hidden=false;select('video');choices[0].focus()})
 if(query.get('topic')==='ai')topic='ai'
 if(query.get('topic')==='entertainment'){topic='entertainment';const title=query.get('title')||'';$('videoMedia').value=title;$('articleMedia').value=title}
 for(const format of ['video','article'])mediaSelect(format).addEventListener('change',()=>{const url=new URL(location.href);mediaSelect(format).value?url.searchParams.set('title',mediaSelect(format).value):url.searchParams.delete('title');history.replaceState(null,'',url.pathname+url.search);$('aiSignIn').href='/account?returnTo='+encodeURIComponent(returnPath(type));$('aiSignUp').href=$('aiSignIn').href+'&signup=1';$('articleSignIn').href=signIn();$('articleSignUp').href=signIn()+'&signup=1';refreshPreview()})
 const game=query.get('game');if(game&&game.length<=65){$('videoGame').value=game;$('articleGame').value=game}
 select(query.get('type')||'video')
})()
