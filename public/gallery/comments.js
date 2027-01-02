;(()=>{
 window.memberToken=()=>{
  try{
   const session=JSON.parse(localStorage.getItem('sb-fyiygeejsylbthfcddgi-auth-token'))
   if(session?.user?.id&&session.expires_at>Date.now()/1000)return session.access_token
  }catch{}
  return null
 }
 window.signInToParticipate=(thread)=>{
  const url=new URL(location.href)
  if(thread)url.searchParams.set('comments',thread)
  location.assign('/account?returnTo='+encodeURIComponent(url.pathname+url.search+url.hash))
 }
 // Direct sponsored links never navigate through a tracking redirect. Only
 // trusted activations are counted, best-effort, without blocking navigation.
 function trackSponsor(e){
  if(!e.isTrusted||(e.type==='auxclick'?e.button!==1:e.button!==0))return
  const link=e.target.closest?.('a[data-sponsor-id][data-sponsor-post]')
  if(!link||!link.href.startsWith('https://')||!(/^[0-9a-f]{32}$/).test(link.dataset.sponsorId))return
  fetch('/comments/click',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:link.dataset.sponsorId,post:link.dataset.sponsorPost}),keepalive:true,credentials:'same-origin'}).catch(()=>{})
 }
 document.addEventListener('click',trackSponsor)
 document.addEventListener('auxclick',trackSponsor)
 const money=cents=>'$'+(cents/100).toFixed(2)
 const recordedAmount=entry=>Number.isInteger(entry.amount)&&entry.amount>=100&&entry.amount<=50000?entry.amount:null
 const homeIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.4 8.4 0 0 1 12.5 3h.5a8.4 8.4 0 0 1 8 8v.5z"/></svg>'
 const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-6 4v-4a2 2 0 0 1-1-2V5a2 2 0 0 1 2-2Z"/></svg>'
 // Only near-viewport posts request a small public summary. At most two requests
 // run concurrently; the full paid-comment thread is loaded only when opened.
 const previewCache=new Map(),previewPending=new Map(),previewQueue=[]
 let previewBusy=0
 const isFeedPreview=box=>box.dataset.preview==='true'
 const isWatchPreview=box=>box.dataset.preview==='watch'
 const iconRow=box=>box.dataset.engagement==='true'
 const fmt=new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1})
 function updateAction(box,data){
  const button=iconRow(box)?box.querySelector('.threadToggle'):isWatchPreview(box)?document.querySelector('.watchCommentAction'):null
  if(!button)return
  const open=box.querySelector('.threadToggle')?.getAttribute('aria-expanded')==='true',metric=button.querySelector('.threadMetric')
  const count=Number.isInteger(data?.count)?data.count:null,paid=data?.enabled===true&&Number.isInteger(data.price)&&data.price>=100
  const label=(open?'Hide comments':'View comments')+(count===null?'':' · '+count.toLocaleString()+' comment'+(count===1?'':'s'))+(paid?' · Support creator':'')
  button.setAttribute('aria-label',label);button.title=label;button.setAttribute('aria-expanded',String(open))
  if(metric&&count!==null){metric.hidden=count===0;metric.textContent=count?fmt.format(count):''}
  if(data)button.dataset.payable=String(paid)
 }
 const canRead=box=>window.AEMPY_AUDIENCE==='adult'||box.dataset.thread?.startsWith('badge:')&&!!window.memberToken()
 const hasFeatured=box=>isFeedPreview(box)||isWatchPreview(box)||box.dataset.preview==='detail'
 function summarize(entries,price,enabled){
  const top=[...entries].filter(e=>e.name&&recordedAmount(e)!==null).sort((a,b)=>recordedAmount(b)-recordedAmount(a)||b.created-a.created)[0]
  const text=top?[...top.message]:[]
  return {count:entries.length,price,enabled,top:top?{name:top.name,username:top.username,profileId:top.profileId,amount:top.amount,message:text.slice(0,180).join('')+(text.length>180?'…':''),hasMedia:!!top.media}:null}
 }
 function renderPreview(box,data){
  if(!hasFeatured(box)||!box.isConnected||!canRead(box))return
  const preview=box.querySelector('.threadPreview'),label=box.querySelector('.threadLabel'),button=box.querySelector('.threadToggle')
  if(!preview||!label||!button||!Number.isInteger(data?.count)||data.count<0)return
  const paid=data.enabled===true&&Number.isInteger(data.price)&&data.price>=100&&data.price<=50000
  const top=data.top&&recordedAmount(data.top)!==null?data.top:null
  button.dataset.payable=String(paid)
  const open=button.getAttribute('aria-expanded')==='true'
  if(isWatchPreview(box)){
   label.textContent='Comments · '+data.count.toLocaleString()
   const cta=button.querySelector('.threadCta')
   cta.textContent=open?'Close':paid?'Comment · '+money(data.price):'View'
  }else label.textContent=open?'Hide comments':paid&&data.count===0?'Be the first to support · '+money(data.price):
   (data.count?'View '+data.count+' comment'+(data.count===1?'':'s'):'View comments')+(paid?' · Support creator':'')
  updateAction(box,data)
  preview.replaceChildren()
  preview.hidden=open&&(isFeedPreview(box)||isWatchPreview(box))||(!top&&!isWatchPreview(box))
  if(!top){
   if(isWatchPreview(box)){
    const hint=document.createElement('p');hint.className='watchCommentHint';hint.textContent=data.count?'Read the conversation':paid?'Be the first to support this creator':'No comments yet'
    preview.append(hint)
   }
   return
  }
  const headline=document.createElement('div');headline.className='featuredHead'
  const kicker=document.createElement('span');kicker.className='featuredKicker';kicker.textContent='TOP PAID COMMENT'
  const amount=document.createElement('span');amount.className='featuredAmount';amount.textContent=money(top.amount);amount.title='Verified payment'
  headline.append(kicker,amount)
  const byline=document.createElement('div');byline.className='featuredByline'
  const name=document.createElement('strong');name.textContent=top.name
  if(/^[a-f0-9]{64}$/.test(top.profileId||'')){const link=document.createElement('a');link.href='/profile/'+top.profileId;link.append(name);byline.append(link)}else byline.append(name)
  if(top.username){const handle=document.createElement('span');handle.textContent=' @'+top.username;byline.append(handle)}
  const message=document.createElement('p');message.className='featuredMessage';message.textContent=top.message||'Media comment'
  preview.append(headline,byline,message)
  if(top.hasMedia&&top.message){const hint=document.createElement('small');hint.className='featuredMedia';hint.textContent='Includes media';preview.append(hint)}
 }
 function cachedPreview(box){
  const item=previewCache.get(box.dataset.thread)
  if(item)renderPreview(box,item.data)
  return item
 }
 function pumpPreviews(){
  while(previewBusy<2&&previewQueue.length){
   const box=previewQueue.shift()
   if(!box.isConnected||!canRead(box))continue
   const rect=box.getBoundingClientRect()
   if(rect.bottom < -250||rect.top > innerHeight+250){previewObserver?.observe(box);continue}
   const id=box.dataset.thread
   const cached=cachedPreview(box)
   if(cached&&Date.now()-cached.at<60000)continue
   const pending=previewPending.get(id)
   if(pending){pending.then(data=>{if(data)renderPreview(box,data)});continue}
   previewBusy++
   const started=Date.now()
   const request=fetch('/comments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action:'preview'})})
    .then(async response=>{
     if(!response.ok)return null
     const data=await response.json()
     if(data?.ageRestricted)return null
     if(!Number.isInteger(data?.count)||data.count<0)return null
     const fresh=previewCache.get(id)
     if(fresh&&fresh.at>=started)return fresh.data
     previewCache.set(id,{at:Date.now(),data})
     return data
    }).catch(()=>null).finally(()=>{previewPending.delete(id);previewBusy--;pumpPreviews()})
   previewPending.set(id,request)
   request.then(data=>{if(data)renderPreview(box,data)})
  }
 }
 const previewObserver=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){
   previewObserver.unobserve(entry.target)
   previewQueue.push(entry.target)
  }
  pumpPreviews()
 },{rootMargin:'180px 0px'})
 function player(video,src){
  const el=document.createElement(video?'video':'img')
  if(video){el.controls=true;el.playsInline=true;el.preload='metadata'}
  else{el.alt='Comment attachment';el.loading='lazy'}
  el.src=src
  return el
 }
 async function load(box,action='read',fields={}){
  const id=box.dataset.thread
  const status=box.querySelector('[role=status]')
  if(!canRead(box)||box.dataset.busy)return
  box.dataset.busy='1'
  status.textContent=action==='read'?'Loading comments…':'Please wait…'
  const body=box.querySelector('.threadBody')
  try{
   await window.aempyRestoreMember?.()
   await window.aempyAgeReady
   if(!canRead(box))return
   const {upload,...values}=fields
   const payload=JSON.stringify({id,action,...values})
   const data=new FormData()
   if(upload){data.append('payload',payload);data.append('upload',upload)}
   const headers=new Headers()
   if(window.memberToken())headers.set('Authorization','Bearer '+window.memberToken())
   if(!upload)headers.set('Content-Type','application/json')
   if(action==='checkout'){
    const token=window.memberToken()
    if(!token)return window.signInToParticipate(id)
    headers.set('Authorization','Bearer '+token)
   }
   const response=await fetch('/comments',{method:'POST',headers,body:upload?data:payload})
   if(response.status===401&&action==='checkout')return window.signInToParticipate(id)
   const result=await response.json()
   if(!response.ok){if(response.status===403&&result.error?.includes('eligible adult account')&&!window.memberToken())return window.signInToParticipate(id);if(result.needsProfile)return window.signInToParticipate(id);throw Error(result.error)}
   if(result.url){location.assign(result.url);return}
   // A server-rendered approved section may still be visible on this detail
   // page; reload its no-store HTML after a successful withdrawal or hide.
   if((action==='search-withdraw'||action==='hide')&&document.getElementById('publicSearchComments')){
    const url=new URL(location.href);url.searchParams.set('comments',id);url.searchParams.delete('paid');location.replace(url.href);return
   }
   const {entries,price,owner,enabled,share,studio,creditsPreview,profile,profileUnavailable,liveCheckout,badge,minimum=100}=result
   const payable=enabled&&Number.isInteger(price)&&price>=minimum
   const toggle=box.querySelector('.threadToggle .threadLabel')
   if(hasFeatured(box)){const data=summarize(entries,price,enabled);previewCache.set(id,{at:Date.now(),data});renderPreview(box,data)}
   else if(toggle)toggle.textContent='Comments ('+entries.length+')'
   status.textContent=action==='price'?'Price saved.':action==='search-withdraw'?'Removed from reviewed discovery and sponsored display.':''
   body.replaceChildren(status)
   function add(tag,text,cls=''){
    const el=document.createElement(tag)
    el.className=cls
    el.textContent=text
    body.append(el)
    return el
   }
   const overview=add('div','','commentOverview')
   const heading=document.createElement('h3');heading.textContent='Support the creator'
   const count=document.createElement('span');count.className='commentCount';count.textContent=entries.length+' comment'+(entries.length===1?'':'s')
   overview.append(heading,count)
   const support=add('div','','commentSupport')
   const supportTitle=document.createElement('strong')
   supportTitle.textContent=payable?money(price)+' per public comment':'Paid comments not open yet'
   const supportNote=document.createElement('p')
   supportNote.textContent=payable?(Number.isInteger(share)?share+'% goes to the creator. ':'')+(badge?'Ask this member a question or share a tip.':'Post a message, image or video to join the conversation.'):'You can read the conversation for free. Checkout is unavailable until the creator sets up paid comments.'
   support.append(supportTitle,supportNote)
   if(owner){
    const ownerSettings=add('details','','commentOwnerSettings')
    const summary=document.createElement('summary');summary.textContent='Creator comment settings'
    ownerSettings.append(summary)
    const form=document.createElement('form')
    form.innerHTML='<label>Price per comment (USD)<input name="amount" type="number" min="'+minimum/100+'" max="500" step="0.01" required placeholder="'+(minimum/100).toFixed(2)+'"></label><button>Save price</button>'
    if(price)form.amount.value=(price/100).toFixed(2)
    form.onsubmit=e=>{e.preventDefault();load(box,'price',{price:Math.round(form.amount.valueAsNumber*100)})}
    const terms=document.createElement('div');terms.className='hint';terms.textContent='You receive 70% of each payment. Aempy keeps 30% and pays Stripe fees.'
    ownerSettings.append(form,terms)
    if(share&&!enabled){const connect=document.createElement('button');connect.type='button';connect.textContent='Set up Stripe payouts →';connect.onclick=()=>load(box,'connect');ownerSettings.append(connect)}
   }
   if(creditsPreview){
    const link=add('a','Try prepaid credits (demo only) →','hint')
    const query=new URLSearchParams({post:id,returnTo:location.pathname+'?comments='+encodeURIComponent(id)})
    link.href='/credits?'+query
   }
   if(!window.memberToken()){
    if(payable||!isWatchPreview(box))add('button','Sign in to comment',payable?'commentPrimary':'commentSecondary').onclick=()=>window.signInToParticipate(id)
   }else if(!profile){
    add('div',profileUnavailable?'Your profile is temporarily unavailable. Try again shortly.':'Choose your unique @username and display name to comment.','hint')
    add('button',profileUnavailable?'Retry':'Complete your profile →','commentPrimary').onclick=()=>profileUnavailable?load(box):window.signInToParticipate(id)
   }else if(badge&&owner){
    add('p','Reply to paid questions for free using the Reply button below.','hint')
   }else if(badge){
    const form=add('form','','commentComposer')
    form.innerHTML='<label>Ask a question<textarea rows="3" name="message" required maxlength="400" placeholder="Ask about their experience, share a tip or say hello…"></textarea></label><button type="submit" class="commentPrimary" '+(payable?'':'disabled')+'>'+(payable?'Pay '+money(price)+' & post comment →':'Checkout unavailable')+'</button>'
    form.onsubmit=e=>{e.preventDefault();if(form.message.value.trim())load(box,'checkout',{message:form.message.value.trim(),price})}
    add('p','Direct USD checkout only. Prepaid credits are not available yet. Your comment is published after payment confirmation.','hint')
   }else{
    const identity=add('div','', 'commentIdentity')
    const name=document.createElement('strong');name.textContent=profile.displayName
    const handle=document.createElement('span');handle.textContent=' @'+profile.username
    identity.append(name,handle)
    const form=add('form','','commentComposer')
    form.innerHTML=`<label>Write your comment<textarea rows="3" name="message" placeholder="Ask a question, share feedback or support this creator…" maxlength="400"></textarea></label>
     <div class="attachments">
      <button type="button" data-pick="image">＋ Image</button>
      <button type="button" data-pick="video">＋ Video</button>
      <button type="button" data-pick="link">YouTube link</button>
     </div>
     <input type="file" name="attachment" hidden>
     <input name="youtube" type="url" placeholder="Paste a YouTube or Shorts link" aria-label="YouTube link" hidden>
     <div class="mediaPreview"></div>
     <button type="button" class="clearMedia" hidden>Remove media</button>
     <div class="hint">One image or video up to 4 MB, or a YouTube link. Captions are optional.</div>
     ${liveCheckout?`<details class="sponsoredCommentOptions"><summary>Add a sponsored website link (optional)</summary>
      <label>Public HTTPS website <input type="url" name="sponsorUrl" maxlength="400" placeholder="https://yourwebsite.com"></label>
      <p class="hint">Use a relevant website and a text-only comment (30+ characters). Your link appears only after Aempy reviews and approves it. No guaranteed approval, ranking, or traffic. You can view estimated outbound clicks here.</p>
     </details>
     <label class="searchConsent"><input type="checkbox" name="searchConsent"><span>Allow Aempy to review my comment text, public display name and @username for discovery among eligible adult members (optional; displayed only if approved). Text-only comments (30+ characters, no links or attachments). External search caches may persist after withdrawal. Sponsored links require this review.</span></label>`:''}
     <button type="submit" class="commentPrimary" ${payable?'':'disabled'}>${payable?'Pay '+money(price)+' & post comment →':'Checkout unavailable'}</button>`
    const file=form.attachment,link=form.youtube,preview=form.querySelector('.mediaPreview'),remove=form.querySelector('.clearMedia')
    function clear(){
     file.value=link.value=status.textContent=''
     link.hidden=remove.hidden=true
     preview.replaceChildren()
    }
    remove.onclick=clear
    form.querySelectorAll('[data-pick]').forEach(btn=>btn.onclick=()=>{
     clear()
     if(btn.dataset.pick==='link'){
      link.hidden=remove.hidden=false
      link.focus()
     }else{
      file.accept=btn.dataset.pick==='image'?'image/png,image/jpeg,image/gif,image/webp':'video/mp4,video/webm'
      file.click()
     }
    })
    file.onchange=()=>{
     const attachment=file.files[0]
     if(!attachment)return
     if(!attachment.size||attachment.size>4000000||!file.accept.split(',').includes(attachment.type)){
      clear()
      status.textContent='Choose a JPEG, PNG, WebP, GIF, MP4 or WebM up to 4 MB.'
      return
     }
     remove.hidden=false
     const reader=new FileReader()
     reader.onload=()=>{
      if(file.files[0]===attachment)preview.replaceChildren(player(attachment.type.startsWith('video/'),reader.result))
     }
     reader.readAsDataURL(attachment)
    }
    form.onsubmit=e=>{
     e.preventDefault()
     const message=form.message.value.trim(),upload=file.files[0]
     let youtube=''
     if(link.value){
      const url=new URL(link.value)
      const host=url.hostname.replace(/^(www|m)\./,'')
      if(host==='youtu.be')youtube=url.pathname.slice(1)
      if(host==='youtube.com')youtube=url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1]
      if(!/^[\w-]{11}$/.test(youtube||'')){status.textContent='Enter a valid YouTube video link.';return}
     }
     if(!message&&!upload&&!youtube){status.textContent='Write a comment or add media first.';return}
     const sponsorUrl=form.sponsorUrl?.value.trim()||'',searchConsent=form.searchConsent?.checked===true
     if(sponsorUrl&&!searchConsent||searchConsent&&(message.length<30||upload||youtube)){status.textContent='Search review needs a meaningful text-only comment. Sponsored links also need your search review consent.';return}
     load(box,'checkout',{message,price,upload,youtube,...(searchConsent?{searchConsent}:{}),...(sponsorUrl?{sponsorUrl}:{})})
    }
    add('div',payable?'Your comment appears under your Aempy display name and @username after Stripe confirms payment.':'Paid comments are not open yet. Drafts stay in this tab.','hint')
   }
   const listHead=add('div','','commentListHead')
   const listTitle=document.createElement('h3');listTitle.textContent='Conversation'
   const order=document.createElement('div');order.className='commentSort';order.setAttribute('aria-label','Sort comments')
   let sortMode=isWatchPreview(box)||badge?'top':'recent'
   for(const [mode,label] of [['recent','Recent'],['top','Top support']]){
    const b=document.createElement('button');b.type='button';b.dataset.commentSort=mode;b.textContent=label;b.title=mode==='top'?'Highest verified single-comment payment first':'Newest comments first';b.setAttribute('aria-pressed',String(mode===sortMode));order.append(b)
   }
   listHead.append(listTitle,order)
   const list=add('div','','commentList')
   function renderEntries(){
    order.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.commentSort===sortMode)))
    let sorted=[...entries].filter(e=>!badge||!e.ownerReply).sort((a,b)=>(sortMode==='top'?(recordedAmount(b)||0)-(recordedAmount(a)||0):0)||b.created-a.created)
    if(badge)sorted=sorted.flatMap(e=>[e,...entries.filter(r=>r.ownerReply&&r.replyTo===e.ref)])
    if(!sorted.length){const empty=document.createElement('p');empty.className='commentEmpty';empty.textContent=payable?'No comments yet. Be the first to support this creator.':'No comments yet.';list.replaceChildren(empty);return}
    list.replaceChildren()
    for(const entry of sorted){
     const reply=document.createElement('div');reply.className='reply'+(entry.ownerReply?' badgeOwnerReply':'')
     const row=document.createElement('div');row.className='commentEntryHead'
     const avatar=document.createElement('span');avatar.className='commentAvatar';avatar.textContent=(entry.name||'A').trim().slice(0,2).toUpperCase()
     const identity=document.createElement('div');identity.className='commentEntryIdentity'
     const title=document.createElement('strong')
     title.textContent=entry.name+(entry.username?' @'+entry.username:'')
     const date=document.createElement('small');date.textContent=new Date(entry.created).toLocaleDateString()
     if(/^[a-f0-9]{64}$/.test(entry.profileId||'')){
      const link=document.createElement('a');link.href='/profile/'+entry.profileId;link.title='View public account and identity history';link.append(title);identity.append(link,date)
      const image=document.createElement('img');image.src='/profile-avatar/'+entry.profileId;image.alt='';image.loading='lazy';image.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:50%';image.onload=()=>avatar.replaceChildren(image)
     }else identity.append(title,date)
     row.append(avatar,identity)
     if(entry.ownerReply){const label=document.createElement('span');label.className='commentCount';label.textContent='Creator reply';row.append(label)}
     const amount=recordedAmount(entry)
     if(amount!==null){const tag=document.createElement('span');tag.className='paidCommentBadge';tag.textContent=money(amount)+' support';tag.title='Verified payment for this comment';row.append(tag)}
     reply.append(row)
     const message=document.createElement('div');message.className='commentMessage';message.textContent=entry.message;reply.append(message)
     if(entry.sponsorUrl&&/^[a-f0-9]{32}$/.test(entry.sponsorId||'')){
      try{
       const url=new URL(entry.sponsorUrl)
       if(url.protocol==='https:'&&!url.username&&!url.password){
        const link=document.createElement('a');link.className='commentSponsorLink';link.href=url.href;link.target='_blank';link.rel='sponsored ugc nofollow noopener noreferrer'
        link.dataset.sponsorId=entry.sponsorId;link.dataset.sponsorPost=id
        link.textContent='Sponsored link · '+url.hostname+' ↗';reply.append(link)
       }
      }catch{}
     }
     if(entry.mine&&entry.sponsorRequested){
      const clicks=document.createElement('div');clicks.className='hint sponsorClicks'
      clicks.textContent=Number.isSafeInteger(entry.sponsorClicks)?'Estimated outbound clicks: '+entry.sponsorClicks.toLocaleString()+' (one per network per day, capped; not conversions).':'Sponsored link click count temporarily unavailable.'
      reply.append(clicks)
     }
     if(entry.mine&&entry.searchStatus){
      const review=document.createElement('div');review.className='commentSearchStatus hint'
      review.textContent=entry.searchStatus==='approved'?'Discovery review approved.':entry.searchStatus==='rejected'?'Not approved for reviewed discovery.':'Pending discovery and link review.'
      const withdraw=document.createElement('button');withdraw.type='button';withdraw.textContent='Withdraw from reviewed discovery'
      withdraw.onclick=()=>{if(confirm('Remove your comment from Aempy’s searchable section and remove any sponsored link? Search engine caches may take time to update.'))load(box,'search-withdraw',{ref:entry.ref})}
      review.append(document.createElement('br'),withdraw);reply.append(review)
     }
     if(entry.media?.startsWith('yt:')){
      const frame=document.createElement('iframe')
      frame.title='YouTube video comment'
      frame.loading='lazy'
      frame.allowFullscreen=true
      frame.src='https://www.youtube-nocookie.com/embed/'+encodeURIComponent(entry.media.slice(3))
      reply.append(frame)
     }else if(entry.media){
      const src='/comments/media?'+new URLSearchParams({id,ref:entry.ref})
      reply.append(player(/\.(mp4|webm)$/.test(entry.media),src))
     }
     const report=document.createElement('a')
     const postPath=badge?location.pathname:box.closest('.clip')?.querySelector('.title')?.getAttribute('href')||(!/^\/(watch|articles)\//.test(location.pathname)?'/watch/'+id:location.pathname)
     report.href='/help?'+new URLSearchParams({topic:'content',location:'https://www.aempy.com'+postPath,reference:entry.ref||''})+'#contact'
     report.className='commentReport';report.textContent='Report or request removal';reply.append(report)
     if(badge&&owner&&!entry.ownerReply&&amount!==null){
      const answer=document.createElement('details'),summary=document.createElement('summary');summary.textContent=entries.some(e=>e.ownerReply&&e.replyTo===entry.ref)?'Edit your reply':'Reply for free'
      const form=document.createElement('form');form.innerHTML='<label>Your reply<textarea name="message" rows="2" required maxlength="400"></textarea></label><button>Post reply</button>'
      form.message.value=entries.find(e=>e.ownerReply&&e.replyTo===entry.ref)?.message||''
      form.onsubmit=e=>{e.preventDefault();if(form.message.value.trim())load(box,'owner-reply',{message:form.message.value.trim(),ref:entry.ref})}
      answer.append(summary,form);reply.append(answer)
     }
     if(studio){const hide=document.createElement('button');hide.type='button';hide.textContent='Hide comment';hide.onclick=()=>load(box,'hide',{ref:entry.ref});reply.append(hide)}
     list.append(reply)
    }
   }
   order.addEventListener('click',e=>{const mode=e.target.closest('[data-comment-sort]')?.dataset.commentSort;if(mode){sortMode=mode;renderEntries()}})
   renderEntries()
   if(entries.some(e=>recordedAmount(e)===null))add('small','Payment amounts appear only for comments with recorded payment totals.','hint')
   const paid=new URLSearchParams(location.search).get('paid')
   if(paid&&new URLSearchParams(location.search).get('comments')===id){
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(paid))),n=>n.toString(16).padStart(2,'0')).join('')
    const ref=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('aempy-comment-ref:'+hash))),n=>n.toString(16).padStart(2,'0')).join('')
    if(entries.some(e=>e.ref===ref)){
     status.textContent='Your comment is live.'
     history.replaceState(null,'',location.pathname)
    }else{
     status.textContent='Waiting for payment confirmation. Refresh comments before paying again.'
     add('button','Refresh comments').onclick=()=>load(box)
    }
   }
  }catch(e){status.textContent=e.message||'Could not load comments.';const retry=document.createElement('button');retry.type='button';retry.textContent='Retry comments';retry.onclick=()=>{retry.remove();load(box)};body.append(retry)}
  finally{delete box.dataset.busy}
 }
 function mount(box){
  const extra=box.querySelector(':scope > template[data-engagement-controls]')
  if(box.firstChild&&!extra)return
  const feed=isFeedPreview(box),watch=isWatchPreview(box),featured=hasFeatured(box)
  box.innerHTML=extra?'<div class="postEngagementRow" role="group" aria-label="Post engagement"><button type="button" class="threadToggle engagementAction" aria-expanded="false" aria-label="View comments" title="View comments">'+(box.closest('.homeClip')?homeIcon:icon)+'<span class="threadLabel engagementSrOnly">View comments</span><span class="threadMetric" hidden></span></button>'+extra.innerHTML+'</div><div class="threadPreview" hidden></div>':watch?'<button type="button" class="threadToggle" aria-expanded="false">'+icon+'<span class="threadLabel">Comments</span><span class="threadCta">View</span><span class="threadArrow" aria-hidden="true">›</span></button><div class="threadPreview" hidden></div>':(featured?'<div class="threadPreview" hidden></div>':'')+'<button type="button" class="threadToggle" aria-expanded="false">'+icon+'<span class="threadLabel">'+(feed?'View comments':'Comments')+'</span>'+(feed?'<span class="threadArrow" aria-hidden="true">›</span>':'')+'</button>'
  const button=box.querySelector('.threadToggle')
  button.onclick=()=>{
   if(box.dataset.busy)return
   const body=box.querySelector('.threadBody')
   button.setAttribute('aria-expanded',String(!body))
   updateAction(box,previewCache.get(box.dataset.thread)?.data)
   if(body){body.remove();if(featured&&!cachedPreview(box)){button.querySelector('.threadLabel').textContent=watch?'Comments':'View comments';if(watch)button.querySelector('.threadCta').textContent='View'}return}
   if(featured){if(feed||watch)box.querySelector('.threadPreview').hidden=true;if(!watch)button.querySelector('.threadLabel').textContent='Hide comments';else button.querySelector('.threadCta').textContent='Close'}
   box.insertAdjacentHTML('beforeend','<div class="threadBody"><div role="status"></div></div>')
   if(!canRead(box)){
    const gate=box.querySelector('.threadBody'),status=gate.querySelector('[role=status]')
    status.textContent=window.AEMPY_AUDIENCE==='teen'?'Comments are unavailable for your age.':'Sign in and confirm your age to view comments.'
    if(window.AEMPY_AUDIENCE!=='teen'){
     const link=document.createElement('a');const target=new URL(location.href);target.searchParams.set('comments',box.dataset.thread);link.href='/account?returnTo='+encodeURIComponent(target.pathname+target.search+target.hash);link.textContent='Sign in to view comments →'
     link.onclick=e=>{e.preventDefault();window.signInToParticipate(box.dataset.thread)}
     gate.append(link)
    }
    return
   }
   load(box)
  }
  if(canRead(box)&&(feed||watch)){const cached=cachedPreview(box);if(!cached||Date.now()-cached.at>=60000)previewObserver?.observe(box)}
 }
 window.openReturnedThread=()=>{
  const id=new URLSearchParams(location.search).get('comments')
  for(const box of document.querySelectorAll('[data-thread]')){
   mount(box)
   if(box.dataset.thread===id&&canRead(box)){
    if(!box.querySelector('.threadBody'))box.querySelector('.threadToggle').onclick()
    box.scrollIntoView({block:'center'})
   }
  }
 }
 if(location.pathname.startsWith('/articles/')&&!document.getElementById('videos')){
  window.openReturnedThread()
  if(window.AEMPY_AUDIENCE==='adult')document.querySelector('.threadToggle[aria-expanded=false]')?.onclick()
 }else{
  window.mountThreads=()=>{previewObserver?.disconnect();document.querySelectorAll('[data-thread]').forEach(box=>{if(!box.firstChild||box.querySelector(':scope > template[data-engagement-controls]'))mount(box);else if(canRead(box)&&(isFeedPreview(box)||isWatchPreview(box))&&!cachedPreview(box))previewObserver?.observe(box)})}
 }
})()
