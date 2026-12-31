(async()=>{
 await window.aempyMemberReady
 const $=id=>document.getElementById(id),query=new URLSearchParams(location.search)
 const videoForm=$('videoForm'),articleForm=$('articleForm')
 const token=()=>window.memberToken()
 const eligible=()=>!!token()&&window.AEMPY_AUDIENCE==='adult'
 const textFormat=format=>format==='article'||format==='link'
 const returnPath=(format)=>'/create?type='+format+(!textFormat(format)&&videoLink($('videoUrl').value)?'&url='+encodeURIComponent('https://www.youtube.com/'+(format==='short'?'shorts/':'watch?v=')+videoLink($('videoUrl').value).id):'')+(topic==='ai'?'&topic=ai':topic==='entertainment'?'&topic=entertainment'+(mediaSelect(format).value?'&title='+encodeURIComponent(mediaSelect(format).value):''):textFormat(format)&&$('articleGame').value?'&game='+encodeURIComponent($('articleGame').value):'')
 const signIn=()=>'/account?returnTo='+encodeURIComponent(returnPath(textFormat(type)?type:'article'))
 const mediaSelect=format=>$(textFormat(format)?'articleMedia':'videoMedia')
 let type='video',topic='gaming',busy=false,previewId='',metaId='',source=null,metadataTimer,metadataRequest=null,suggestionRequest=null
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
  const article=textFormat(type),parsed=article?null:videoLink($('videoUrl').value)
  if(parsed){
   if(parsed.id!==previewId){previewId=parsed.id;img.src='https://i.ytimg.com/vi/'+parsed.id+'/hqdefault.jpg';img.hidden=false;mini.src=img.src;$('mobileLinkPreview').hidden=false}
   $('videoLinkHint').textContent=source&&metaId===parsed.id?'Original YouTube source credited.':'Link looks good. Availability is checked before posting.'
  }else{previewId='';img.hidden=true;img.removeAttribute('src');mini.removeAttribute('src');$('mobileLinkPreview').hidden=true;$('videoLinkHint').textContent=$('videoUrl').value?'Use a public YouTube video or Shorts URL.':'YouTube videos, Shorts and public recordings are supported.'}
  $('mediaPreview').classList.toggle('shortPreview',type==='short')
  $('mediaPreview').classList.toggle('articlePreview',article)
  $('previewTitle').textContent=article?$('articleTitle').value.trim()||(type==='link'?'Your link':'Your article'):$('videoPostTitle').value.trim()||(source&&metaId===parsed?.id?source.title:type==='short'?'Your Short':'Your video')
  $('previewMeta').textContent=article?$('articleContent').value.trim().slice(0,180)||'Your article preview appears here.':parsed?(topic==='ai'?['Original production',$('aiType').selectedOptions[0]?.textContent].filter(Boolean).join(' · '):[topic==='entertainment'?$('videoMedia').selectedOptions[0]?.textContent:$('videoGame').value.trim(),$('videoCategory').value].filter(Boolean).join(' · ')):'Paste a link to preview its thumbnail.'
  $('previewNote').textContent=article?(type==='link'?'Link post · links open at the original source.':'Preview only. Articles are published as text.'):source&&metaId===parsed?.id?'YouTube source: '+source.channel:'Source is verified before posting.'
  $('mobileSourceTitle').textContent=$('videoPostTitle').value.trim()||(source&&metaId===parsed?.id?source.title:'Video preview')
  $('mobileSourceChannel').textContent=source&&metaId===parsed?.id?'YouTube: '+source.channel:'Source is verified before posting.'
  $('articleCount').textContent=$('articleContent').value.length.toLocaleString()+' / '+(type==='link'?'5,000':'20,000')+' characters'
  renderTagChoices('video');renderTagChoices('article')
 }
 function select(next){
  if(busy)return
  if(!['video','short','article','link'].includes(next)||topic==='ai'&&textFormat(next))next='video'
  if(textFormat(next)&&!$('articleGame').value)$('articleGame').value=$('videoGame').value
  if(!textFormat(next)&&!$('videoGame').value)$('videoGame').value=$('articleGame').value
  if(topic==='entertainment'){const previous=mediaSelect(type).value;if(previous)mediaSelect(next).value=previous}
  type=next
  for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.createType===type))
  const article=textFormat(type),link=type==='link'
  $('articleHeading').textContent=link?'Share a link':'Write an article'
  $('articleContentLabel').textContent=link?'Your commentary':'Article'
  $('articleContent').placeholder=link?'Tell people why this is worth checking out…':'Share your guide, review, story or experience…'
  $('articleContent').minLength=link?20:0
  $('articleContent').maxLength=link?5000:20000
  $('articleContent').rows=link?4:10
  $('linkSourceFields').hidden=!link
  for(const id of ['externalUrl','linkRights']){$(id).disabled=!link;$(id).required=link}
  $('articleForm').querySelector('[type=submit]').textContent=link?'Post link →':'Post article →'
  $('articleGate').querySelector('h3').textContent=link?'Sign in to share links':'Sign in to publish articles'
  $('videoEditor').hidden=article
  $('articleEditor').hidden=!article
  const ai=topic==='ai',ent=topic==='entertainment'
  $('originalProductionRow').hidden=topic==='gaming'||article
  $('originalProduction').checked=ai;$('originalProduction').disabled=topic==='gaming'||article
  gamingFields.hidden=ai;aiFields.hidden=!ai
  for(const el of gamingFields.querySelectorAll('input,select'))el.disabled=ai
  for(const el of aiFields.querySelectorAll('input,select'))el.disabled=!ai
  $('videoGameInput').hidden=ent;$('videoGame').disabled=ai||ent;$('videoGame').required=false
  $('videoMediaInput').hidden=!ent;$('videoMedia').disabled=!ent;$('videoMedia').required=ent
  $('videoMediaRightsRow').hidden=!ent;$('videoMediaRights').disabled=!ent;$('videoMediaRights').required=ent
  $('articleGameInput').hidden=ent;$('articleGame').disabled=ent;$('articleGame').required=!ent&&!link;$('articleGameRequirement').textContent=link?'Optional':'Required'
  $('articleMediaInput').hidden=!ent;$('articleMedia').disabled=!ent;$('articleMedia').required=ent;$('articleMediaRights').disabled=!ent;$('articleMediaRights').required=ent
  const categories=ent?['Other','Reviews','Guides','Highlights','Trailers']:['Other','Gameplay','Highlights','Guides','Speedruns','Reviews','Trailers']
  const category=$('videoCategory'),chosen=category.value
  category.replaceChildren(...categories.map(c=>new Option(c,c)));if(categories.includes(chosen))category.value=chosen
  $('videoGame').required=false;$('aiUse').required=ai;$('aiType').required=ai;$('aiRights').required=ai
  $('aiGate').hidden=eligible();videoForm.hidden=!eligible()
  if(window.AEMPY_AUDIENCE==='teen'){$('aiGate').querySelector('h3').textContent='Publishing is not available for this account';$('aiGate').querySelector('p').textContent='Browse content appropriate for your age. Publishing is available to eligible adults.'}
  const nextSignIn='/account?returnTo='+encodeURIComponent(returnPath(type))
  $('aiSignIn').href=nextSignIn;$('aiSignUp').href=nextSignIn+'&signup=1'
  $('videoOwnership').textContent='Only post content you own or have permission to share. The original YouTube source stays credited.'
  choices.filter(b=>textFormat(b.dataset.createType)).forEach(b=>b.hidden=ai)
  topicChoices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.createTopic===(ai?'entertainment':topic))))
  $('articleGate').hidden=eligible()
  articleForm.hidden=!eligible()
  if(window.AEMPY_AUDIENCE==='teen'){$('articleGate').querySelector('h3').textContent='Publishing is not available for this account';$('articleGate').querySelector('p').textContent='Browse content appropriate for your age. Publishing is available to eligible adults.'}
  $('articleSignIn').href=signIn()
  $('articleSignUp').href=signIn()+'&signup=1'
  $('videoTitle').textContent=type==='short'?'Share a Short':'Share a video'
  $('publishVideo').textContent=type==='short'?'Post Short →':'Post video →'
  const url=new URL(location.href);url.searchParams.set('type',type);if(topic!=='gaming')url.searchParams.set('topic',topic);else url.searchParams.delete('topic');if(ent&&mediaSelect(type).value)url.searchParams.set('title',mediaSelect(type).value);else url.searchParams.delete('title');history.replaceState(null,'',url.pathname+url.search)
  refreshPreview();scheduleMetadata()
 }
 function errorFor(tags){
  const values=[...new Set(tags.split(',').map(s=>s.trim().replace(/^#+/,'').trim()).filter(Boolean))]
  return values.length>12||values.some(t=>t.length>40)?'Use up to 12 tags, each 40 characters or fewer.':''
 }
 const activeFormat=()=>textFormat(type)?'article':'video'
 function draft(format){
  const article=format==='article',game=article?$('articleGame').value:$('videoGame').value
  const subject=topic==='gaming'?game.trim():topic==='entertainment'?(mediaSelect(format).value?mediaSelect(format).selectedOptions[0]?.textContent?.split(' · ')[0]||'':''):$('aiSeries').value.trim()||'AI Entertainment'
  return {format:article?'article':type==='short'?'short':'video',topic,subject,category:article?(type==='link'?'Link':'Article'):topic==='ai'?$('aiType').selectedOptions[0]?.textContent||'':$('videoCategory').value,title:(article?$('articleTitle'):$('videoPostTitle')).value.trim(),content:(article?$('articleContent'):$('videoDescription')).value.trim().slice(0,6000),summary:article?$('articleSummary').value.trim():'',...(!article?{videoId:videoLink($('videoUrl').value)?.id}:{})}
 }
 function tagList(value){return [...new Map(value.split(',').map(t=>t.trim().replace(/^#+/,'')).filter(Boolean).map(t=>[t.toLowerCase(),t])).values()]}
 function renderTagChoices(format){
  const d=draft(format),field=$(format+'Tags'),current=tagList(field.value)
  const all=[d.subject,d.category==='Article'?'':d.category,d.format==='short'?'Shorts':'',d.topic==='ai'?'AI entertainment':''].filter(t=>t&&t.length<=40)
  const tags=[...new Map(all.map(t=>[t.toLowerCase(),t])).values()].filter(t=>!current.some(c=>c.toLowerCase()===t.toLowerCase()))
  const box=$(format+'TagChoices');box.replaceChildren()
  for(const tag of tags){
   const b=document.createElement('button');b.type='button';b.textContent='+ '+tag;b.disabled=current.length>=12
   b.onclick=()=>{const now=tagList(field.value);if(now.length<12&&!now.some(t=>t.toLowerCase()===tag.toLowerCase()))field.value=[...now,tag].join(', ');renderTagChoices(format)}
   box.append(b)
  }
 }
 function clearSuggestion(format){
  $(format+'Suggestions').replaceChildren();$(format+'Suggestions').hidden=true;$(format+'SuggestStatus').textContent=''
 }
 function applySuggestion(format,data){
  const s=data.suggestions,article=format==='article'
  if(s.title)(article?$('articleTitle'):$('videoPostTitle')).value=s.title.slice(0,150)
  if(s.description)(article?$('articleSummary'):$('videoDescription')).value=s.description
  if(Array.isArray(s.tags)&&s.tags.length)$(format+'Tags').value=s.tags.join(', ')
  $(format+'Details').open=true
  clearSuggestion(format);$(format+'SuggestStatus').textContent='Suggestions added. You can edit them before posting.';refreshPreview()
 }
 function displaySuggestions(format,data){
  const box=$(format+'Suggestions'),s=data.suggestions,snapshot=JSON.stringify(draft(format));box.replaceChildren()
  if(!s||typeof s.title!=='string'||typeof s.description!=='string'||!Array.isArray(s.tags))return
  const h=document.createElement('strong');h.textContent=data.mode==='ai'?'AI recommendations':'Draft-based recommendations';box.append(h)
  for(const [label,value] of [['Title',s.title],['Description',s.description],['Tags',s.tags.join(', ')]])if(value){const row=document.createElement('div'),heading=document.createElement('small'),text=document.createElement('p');heading.textContent=label;text.textContent=value;row.append(heading,text);box.append(row)}
  const apply=document.createElement('button');apply.type='button';apply.className='createPrimary';apply.textContent='Use suggestions';apply.onclick=()=>{if(snapshot!==JSON.stringify(draft(format))){clearSuggestion(format);$(format+'SuggestStatus').textContent='Your draft changed. Generate suggestions again.';return}applySuggestion(format,data)};box.append(apply);box.hidden=false
 }
 async function suggestionApi(payload,controller){
  const accessToken=token();if(!accessToken)throw Error('Sign in first.')
  const response=await fetch('/create/suggestions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},body:JSON.stringify(payload),signal:controller.signal,cache:'no-store'})
  const data=await response.json();if(accessToken!==token())throw Error('Session changed.')
  if(!response.ok)throw Error(data.error||'Suggestions unavailable. Continue manually.')
  return data
 }
 function scheduleMetadata(){
  const parsed=textFormat(type)?null:videoLink($('videoUrl').value)
  if(!parsed){clearTimeout(metadataTimer);metadataRequest?.abort();if(metaId)clearSuggestion('video');metaId='';source=null;$('videoBasic').hidden=true;return}
  if(parsed.id===metaId||!eligible())return
  clearTimeout(metadataTimer);metadataRequest?.abort();metaId=parsed.id;source=null;$('videoBasic').hidden=true;clearSuggestion('video')
  metadataTimer=setTimeout(async()=>{
   if(textFormat(type)||videoLink($('videoUrl').value)?.id!==parsed.id||!eligible())return
   const controller=new AbortController();metadataRequest=controller
   try{const result=await suggestionApi({...draft('video'),videoId:parsed.id,action:'preview'},controller);if(controller.signal.aborted||metaId!==parsed.id)return;source=result.source||null;$('videoBasic').hidden=!source;if(source&&topic==='gaming'&&!$('videoGame').value){const words=v=>' '+v.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ',text=words(source.title),matches=[...$('createGames').options].map(o=>o.value).filter(name=>words(name).trim().length>=6&&text.includes(words(name)));if(matches.length===1)$('videoGame').value=matches[0]}refreshPreview()}
   catch{if(!controller.signal.aborted&&metaId===parsed.id)$('videoLinkHint').textContent='Preview unavailable. You can still post a valid public link.'}
   finally{if(metadataRequest===controller)metadataRequest=null}
  },500)
 }
 async function suggest(format){
  if(!eligible()||busy||suggestionRequest)return
  const d=draft(format),status=$(format+'SuggestStatus'),button=$(format+'Suggest')
  clearSuggestion(format)
  if(format==='article'&&!d.content)return status.textContent='Write a little of your article first.'
  if(format==='video'&&!d.videoId)return status.textContent='Paste a public YouTube link first.'
  if(!d.subject&&type!=='link')return status.textContent='Choose a game, show or topic first.'
  const controller=new AbortController();suggestionRequest=controller;button.disabled=true;status.textContent='Preparing suggestions…'
  const snapshot=JSON.stringify(d)
  try{
   const result=await suggestionApi({...d,action:'suggest'},controller)
   if(controller.signal.aborted||activeFormat()!==format||snapshot!==JSON.stringify(draft(format))){status.textContent='Draft changed. Request suggestions again when ready.';return}
   if(format==='video'&&result.source){source=result.source;metaId=d.videoId;refreshPreview()}
   displaySuggestions(format,result);status.textContent=result.notice||'Review the suggested metadata before using it.'
  }catch(error){if(!controller.signal.aborted)status.textContent=error.message||'Suggestions unavailable. You can still post manually.'}
  finally{if(suggestionRequest===controller)suggestionRequest=null;button.disabled=false}
 }
 $('videoBasic').addEventListener('click',()=>{
  const d=draft('video');if(!source||metaId!==d.videoId)return
  const base=d.title||source.title,subject=d.subject
  const title=subject&&!base.toLowerCase().includes(subject.toLowerCase())&&base.length+subject.length<140?base+' | '+subject:base
  const description=(d.content||source.title).replace(/[<>]/g,'').slice(0,200)
  const tags=[...new Set([subject,d.category,d.format==='short'?'Shorts':'',d.topic==='ai'?'AI entertainment':''].filter(t=>t&&t.length<=40&&!t.includes(',')))]
  clearSuggestion('video');displaySuggestions('video',{mode:'basic',suggestions:{title:title.replace(/[<>]/g,'').slice(0,150),description,tags}})
 })
 $('videoSuggest').addEventListener('click',()=>suggest('video'))
 $('articleSuggest').addEventListener('click',()=>suggest('article'))
 // Invalidate old suggestions when the creator changes the source or topic.
 function invalidateSuggestions(){suggestionRequest?.abort();suggestionRequest=null;clearSuggestion('video');clearSuggestion('article')}
 async function publish(form,body,headers,status){
  if(busy)return
  suggestionRequest?.abort();suggestionRequest=null;busy=true;form.querySelector('button[type=submit]').disabled=true;[...choices,...topicChoices].forEach(b=>b.disabled=true);$('originalProduction').disabled=true
  status.textContent='Publishing…';status.classList.remove('createError')
  try{
   const response=await fetch('/videos',{method:'POST',headers,body:JSON.stringify(body)})
   const result=await response.json()
   if(!response.ok)throw Error(result.message||'Could not publish. Try again.')
   if(!Array.isArray(result))throw Error('Could not confirm publication. Check your posts before trying again.')
   const created=body.action==='post'?result.find(p=>p.id===body.id&&p.mine):result[0]?.article&&result[0]?.mine?result[0]:null
   const link=created&&/^[-_a-zA-Z0-9]{11}$/.test(created.id)?(created.article?'/articles/':'/watch/')+created.id:'/'
   $('successTitle').textContent=body.externalUrl?'Link published!':body.action==='article'?'Article published!':body.short?'Short published!':'Video published!'
   $('successText').textContent=created?.title?created.title+' is published on Aempy, subject to age and moderation rules.':'Your post was published. Visit Home to see it.'
   const seriesId=created?.ai?.seriesId;const seriesLink=$('successSeries');seriesLink.hidden=!(seriesId&&/^[a-z0-9][a-z0-9-]{0,59}-[a-f0-9]{16}$/.test(seriesId));if(!seriesLink.hidden)seriesLink.href='/series/'+seriesId;
   $('successLink').href=link;$('successLink').textContent=link==='/'?'Browse Home →':'View your post →'
   $('createLayout').hidden=true;$('createSuccess').hidden=false;$('createSuccess').focus()
   window.scrollTo({top:0,behavior:'auto'})
   form.reset();invalidateSuggestions();$('videoBasic').hidden=true;status.textContent=''
  }catch(error){status.textContent=error.message||'Could not publish. Try again.';status.classList.add('createError')}
  finally{busy=false;form.querySelector('button[type=submit]').disabled=false;[...choices,...topicChoices].forEach(b=>b.disabled=false);$('originalProduction').disabled=topic==='gaming'||textFormat(type)}
 }
 function fail(status,message){status.textContent=message;status.classList.add('createError')}
 videoForm.addEventListener('submit',event=>{
  event.preventDefault()
  const values=Object.fromEntries(new FormData(videoForm)),parsed=videoLink(values.url)
  const status=$('videoStatus')
  if(!eligible())return fail(status,'Sign in and confirm your age to publish.')
  if(!parsed)return fail(status,'Enter a valid public YouTube video or Shorts link.')

  const tagError=errorFor(values.tags);if(tagError)return fail(status,tagError)
  const body={action:'post',id:parsed.id,short:type==='short',game:values.game?.trim()||'General',category:values.category,description:values.description,tags:values.tags,...(values.title?.trim()?{title:values.title.trim()}:{}),...(values.relatedUrl?.trim()?{relatedUrl:values.relatedUrl.trim()}:{})}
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
  const values=Object.fromEntries(new FormData(articleForm)),link=type==='link'
  if(link&&(!values.externalUrl?.trim()||!values.linkRights||values.description.trim().length<20))return fail(status,'Enter a public link, your own commentary, and confirm your rights.')
  if(!values.title.trim()||!(topic==='entertainment'?values.mediaTitleId&&values.mediaRights:link||values.game?.trim())||!values.description.trim())return fail(status,'Enter a title, game and article text.')
  const tagError=errorFor(values.tags);if(tagError)return fail(status,tagError)
  publish(articleForm,{action:'article',title:values.title,...(topic==='entertainment'?{mediaTitleId:values.mediaTitleId,rightsConfirmed:true}:{game:values.game?.trim()||'General'}),...(link?{externalUrl:values.externalUrl.trim(),rightsConfirmed:true}:{}),...(values.relatedUrl?.trim()?{relatedUrl:values.relatedUrl.trim()}:{}),description:values.description,tags:values.tags,...(values.summary?.trim()?{summary:values.summary.trim()}:{})},{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},status)
 })
 choices.forEach(button=>button.addEventListener('click',()=>{if(type!==button.dataset.createType)invalidateSuggestions();select(button.dataset.createType)}))
 topicChoices.forEach(button=>button.addEventListener('click',()=>{
  if(busy)return
  const next=button.dataset.createTopic
  // An original production is part of Entertainment, not another tab.
  // Re-selecting its tab keeps the creator's chosen disclosure and fields.
  if(topic==='ai'&&next==='entertainment')return
  if(topic!==next)invalidateSuggestions()
  topic=next;select(type)
 }))
 $('originalProduction').addEventListener('change',()=>{
  if(busy||topic==='gaming'||textFormat(type))return
  invalidateSuggestions();topic=$('originalProduction').checked?'ai':'entertainment';select(type)
 })
 $('videoUrl').addEventListener('input',()=>{const parsed=videoLink($('videoUrl').value);if(parsed?.short&&type==='video')select('short');else{refreshPreview();scheduleMetadata()}})
 $('externalUrl').addEventListener('input',()=>{try{const u=new URL($('externalUrl').value);$('linkHostHint').textContent=u.protocol==='https:'?'Destination: '+u.hostname+' · Aempy does not copy or verify this content.':'Use a public HTTPS link.'}catch{$('linkHostHint').textContent='Paste a public HTTPS link.'}refreshPreview()})
 for(const id of ['videoGame','videoCategory','articleTitle','articleContent','aiType','aiUse','aiSeries','aiEpisode','videoPostTitle','videoDescription','videoTags','articleSummary','articleTags'])$(id).addEventListener('input',refreshPreview)
 $('createAnother').addEventListener('click',()=>{invalidateSuggestions();source=null;metaId='';$('createSuccess').hidden=true;$('createLayout').hidden=false;select('video');choices[0].focus()})
 if(query.get('topic')==='ai')topic='ai'
 if(query.get('topic')==='entertainment'){topic='entertainment';const title=query.get('title')||'';$('videoMedia').value=title;$('articleMedia').value=title}
 for(const format of ['video','article'])mediaSelect(format).addEventListener('change',()=>{const url=new URL(location.href);mediaSelect(format).value?url.searchParams.set('title',mediaSelect(format).value):url.searchParams.delete('title');history.replaceState(null,'',url.pathname+url.search);$('aiSignIn').href='/account?returnTo='+encodeURIComponent(returnPath(type));$('aiSignUp').href=$('aiSignIn').href+'&signup=1';$('articleSignIn').href=signIn();$('articleSignUp').href=signIn()+'&signup=1';refreshPreview()})
 const game=query.get('game');if(game&&game.length<=65){$('videoGame').value=game;$('articleGame').value=game}
 const prefill=query.get('url'),prefillLink=prefill&&videoLink(prefill);if(prefillLink&&query.get('type')!=='link')$('videoUrl').value=prefill;else if(prefill&&query.get('type')==='link')$('externalUrl').value=prefill;
 select(query.get('type')||(prefillLink?.short?'short':'video'))
})()
