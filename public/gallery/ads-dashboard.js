;(()=>{
 const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('en-US'),money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100)
 const kinds={game:'Sponsor a game',boost:'Boost a post',entertainment:'Promote a title',comment:'Paid comment'}
 const locations={game:'Discover · What to play',boost:'Home · For you',entertainment:'Discover · What to watch',comment:'Creator comment section'}
 const descriptions={game:'A labeled game card in the featured Discover shelves. The final placement uses eligible artwork and verified paid inventory.',boost:'A labeled promoted video in the For you feed. Choose an existing Aempy video post; availability is checked before checkout.',entertainment:'A featured entertainment title card. This format is planned; no impression packages or checkout yet.',comment:'Plan a message for a relevant creator. Paid comments use the creator’s displayed price and are subject to moderation; this draft does not post a comment.'}
 const session=()=>window.aempyMemberSession?.()||null
 let model=null,member=null,token=null,controller=null,filter='all',draft=null,kind='game',busy=false
 let opportunities=null,opportunityRequest=null,opportunityTab='placements',opportunityLoading=false,opportunityFailed=false
 const requested=new URLSearchParams(location.search).get('new')
 const initialKind=Object.hasOwn(kinds,requested)?requested:null
 let autoEdit=!!initialKind
 const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node}
 const status=(message='')=>{$('adsStatus').textContent=message}
 function reset(){
  controller?.abort();controller=null;model=null;draft=null;busy=false
  opportunityRequest?.abort();opportunityRequest=null;opportunities=null;opportunityLoading=false;opportunityFailed=false;opportunityTab='placements';$('auctionEntrySummary').textContent='Featured games and entertainment · nonbinding preview';$('oppCards').replaceChildren();$('oppState').textContent=''
  $('adsList').replaceChildren();$('adsWorkspace').hidden=true;$('adsEditor').hidden=true;$('adsGate').hidden=true;$('adsRestricted').hidden=true;$('adsRetry').hidden=true;$('newCampaign').hidden=true
  $('adsForm').reset();$('adFormStatus').textContent='';$('adSave').disabled=false
  for(const id of ['adsPaid','adsImpressions','adsClicks','adsSpend'])$(id).textContent='—'
 }
 const same=(s)=>{const cur=session();return cur?.user?.id===s?.user?.id&&cur?.access_token===s?.access_token}
 async function call(payload){
  const s=session();if(!s||s.user.id!==member)throw Error('Sign in first.')
  const request=new AbortController();controller=request
  const timeout=setTimeout(()=>request.abort(),15000)
  try{
   const response=await fetch('/ads/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.access_token},body:JSON.stringify(payload),cache:'no-store',signal:request.signal})
   const data=await response.json().catch(()=>null)
   if(!same(s)||controller!==request)throw Error('Account changed.')
   if(!response.ok){const error=Error(data?.error||'Could not load campaigns.');error.status=response.status;throw error}
   return data
  }finally{clearTimeout(timeout);if(controller===request)controller=null}
 }

 function opportunityCard(title,label,meta,lines,buttons){
  const article=el('article',undefined,'opportunityCard'),top=el('div',undefined,'opportunityTop')
  top.append(el('span',label,'opportunityLabel'));article.append(top,el('h3',title))
  if(meta)article.append(el('p',meta,'opportunityMeta'))
  for(const [value,caption] of lines){const metric=el('div',undefined,'opportunityMetric');metric.append(el('strong',value),el('small',caption));article.append(metric)}
  const actions=el('div',undefined,'opportunityActions')
  for(const b of buttons)if(b)actions.append(b)
  article.append(actions);$('oppCards').append(article)
 }
 function renderOpportunities(){
  for(const b of document.querySelectorAll('[data-opportunity]'))b.setAttribute('aria-pressed',String(b.dataset.opportunity===opportunityTab))
  $('oppCards').replaceChildren();$('oppState').textContent=''
  if(opportunityLoading){$('oppState').textContent='Checking current pricing and engagement…';return}
  if(!opportunities){$('oppState').textContent=opportunityFailed?'Recommendations temporarily unavailable. Your campaigns still work.':'Looking for opportunities…';return}
  const data=opportunities
  const markets=data.auctions?.lots
  if(Array.isArray(markets)&&markets.length===2&&markets.every(m=>Number.isSafeInteger(m.approved)&&Number.isSafeInteger(m.slots))){
   const game=markets.find(m=>m.lot==='game'),ent=markets.find(m=>m.lot==='entertainment')
   if(game&&ent)$('auctionEntrySummary').textContent=game.approved+'/'+game.slots+' reviewed game · '+ent.approved+'/'+ent.slots+' entertainment preview offers'
  }else $('auctionEntrySummary').textContent='Featured games and entertainment · nonbinding preview'
  if(opportunityTab==='placements'){
   const packages=Array.isArray(data.packages)?data.packages:[]
   const best=packages[0],smallest=[...packages].sort((a,b)=>a.priceCents-b.priceCents)[0]
   if(!best||!smallest){$('oppState').textContent='Package prices are unavailable.';return}
   $('oppState').textContent='Fixed-price opportunities · no bid auction or guaranteed delivery. '+(data.historyComplete?'Recorded active campaigns are a demand signal, not capacity.':'Prior payment history is unreconciled; competition is unknown.')
   for(const row of data.placements||[]){
    if(!['game','boost'].includes(row.kind))continue
    const label=row.checkoutAvailable?'Plan a campaign':'Planning only'
    const demand=Number.isSafeInteger(row.activeCampaigns)?fmt(row.activeCampaigns)+' recorded active campaigns':'Competition unverified'
    const begin=action('Plan '+(row.kind==='game'?'sponsorship':'boost'),()=>openEditor(row.kind,{quantity:String(smallest.quantity)},true));begin.className='adsPrimary'
    opportunityCard(row.label,'Lowest listed cost per 1,000',demand+' · '+label,[[money(best.cpmCents),fmt(best.quantity)+' impressions for '+money(best.priceCents)],[money(smallest.priceCents),'Smallest package · '+fmt(smallest.quantity)+' impressions']],[begin])
   }
   return
  }
  const rows=opportunityTab==='comments'?data.comments:data.videos
  if(!Array.isArray(rows)){$('oppState').textContent='This opportunity data is temporarily unavailable.';return}
  if(opportunityTab==='comments'){
   const sample=Number.isSafeInteger(data.commentSample)?data.commentSample:0
   $('oppState').textContent=rows.length?'Compared '+fmt(sample)+' eligible priced threads'+(data.commentPartial?' in a partial sample':'')+'. Creator payout eligibility is checked before payment.':'No qualifying lower-price threads yet. We need comparable asking prices and demonstrated engagement; no underbid claim is made from missing data.'
  }else $('oppState').textContent=rows.length?'Growth across completed 7-day windows. Trends are observed, not predicted.':'No videos meet the growth threshold yet. New-browser view history is building; insufficient activity is not a trend.'
  for(const row of rows.slice(0,6)){
   const link=postLink(row.href,'View post ↗')
   if(!link)continue
   const isComment=opportunityTab==='comments',format=isComment?'comment':'boost'
   const prepare=action(isComment?'Plan comment':'Plan boost',()=>openEditor(format,{title:row.title.slice(0,60),url:'https://www.aempy.com'+link.pathname,quantity:isComment?null:'250',theme:'night'},true));prepare.className='adsPrimary'
   const lines=isComment?[[money(row.priceCents),'Creator asking price · '+money(row.peerMedianCents)+' peer median'],[fmt(row.recentPaidComments),'Confirmed visible paid comments · last 14 days']]:[['+'+fmt(row.growthPercent)+'%','Compared with preceding 7 days'],[fmt(row.recent)+' vs '+fmt(row.prior),row.signal==='Verified like growth'?'Current verified likes acquired in each window':'First-time recorded browsers in each window']]
   opportunityCard(row.title,row.signal,row.creator+' · '+row.topic,lines,[prepare,link])
  }
 }
 async function loadOpportunities(){
  const s=session();if(!s||s.user.id!==member)return
  opportunityRequest?.abort()
  const request=new AbortController();opportunityRequest=request;opportunityLoading=true;opportunityFailed=false;renderOpportunities()
  const timer=setTimeout(()=>request.abort(),15000)
  try{
   const r=await fetch('/ads/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.access_token},body:JSON.stringify({action:'opportunities'}),cache:'no-store',signal:request.signal})
   const data=await r.json()
   if(!same(s)||opportunityRequest!==request)return
   if(!r.ok||!Array.isArray(data.placements))throw Error('Unavailable')
   opportunities=data
  }catch{if(same(s)&&opportunityRequest===request){opportunities=null;opportunityFailed=true}}
  finally{clearTimeout(timer);if(opportunityRequest===request){opportunityRequest=null;opportunityLoading=false;if(same(s))renderOpportunities()}}
 }
 for(const b of document.querySelectorAll('[data-opportunity]'))b.onclick=()=>{opportunityTab=b.dataset.opportunity;renderOpportunities()}
 $('oppRefresh').onclick=loadOpportunities

 function overview(){
  const rows=model.delivery
  const known=Array.isArray(rows)
  $('adsPaid').textContent=known?fmt(rows.length):'—'
  $('adsImpressions').textContent=known?fmt(rows.reduce((n,r)=>n+r.delivered,0)):'—'
  const games=known?rows.filter(r=>r.kind==='game'):[],clicks=games.filter(r=>Number.isSafeInteger(r.clicks)),paid=known?rows.filter(r=>Number.isSafeInteger(r.paidCents)):[]
  $('adsClicks').textContent=clicks.length?(clicks.length<games.length?'≥ ':'')+fmt(clicks.reduce((n,r)=>n+r.clicks,0)):'—'
  $('adsSpend').textContent=known&&(!rows.length||paid.length)?(paid.length<rows.length?'≥ ':'')+money(paid.reduce((n,r)=>n+r.paidCents,0)):'—'
  $('adsHistoryNote').hidden=model.historyComplete===true&&known
  if(!known)$('adsHistoryNote').textContent='Live campaign history is temporarily unavailable. Drafts are still available.'
  else $('adsHistoryNote').textContent='Historical payments have not been reconciled. Results cover available confirmed live records only; missing values are not assumed to be zero.'
 }
 function action(label,fn){const b=el('button',label,'adsTextButton');b.type='button';b.onclick=fn;return b}
 function recent(row){const date=new Date(row.updatedAt);return Number.isFinite(date.getTime())?date.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):''}
 function postLink(url,label){
  try{const u=new URL(url,location.origin);if(!['aempy.com','www.aempy.com',location.hostname].includes(u.hostname)||!/^\/(watch|articles)\/[-\w]{11}$/.test(u.pathname))return null
   const a=el('a',label,'adsTextButton');a.href=u.pathname;return a
  }catch{return null}
 }
 function renderList(){
  if(!model)return
  overview()
  $('adsList').replaceChildren()
  const active=model.drafts.filter(r=>!r.archived),archived=model.drafts.filter(r=>r.archived),paid=Array.isArray(model.delivery)?model.delivery:[]
  const add=(title,badge,meta,detail,cls='')=>{
   const row=el('article',undefined,'adsRow'),body=el('div'),heading=el('div',undefined,'adsRowTitle')
   heading.append(el('strong',title),el('span',badge,'adsBadge '+cls));body.append(heading,el('p',meta))
   if(detail)body.append(el('p',detail))
   const actions=el('div',undefined,'adsRowActions');row.append(body,actions);$('adsList').append(row)
   return {body,actions}
  }
  if(filter==='all'||filter==='paid')for(const row of paid){
   const finished=row.remaining===0,entry=add(row.title,row.paymentHeld?'Payment under review · delivery paused':finished?'Delivered':row.delivered>0?'Paid · in progress':'Paid · delivery pending',locations[row.kind]||'Paid placement',fmt(row.delivered)+' / '+fmt(row.total)+' qualified impressions',row.paymentHeld?'pending':finished?'delivered':'active')
   const progress=el('progress');progress.max=row.total;progress.value=row.delivered;progress.setAttribute('aria-label','Qualified impression delivery');entry.body.append(progress)
   const metrics=el('div',undefined,'adsMetrics');metrics.append(el('span',row.paidCents===null?'Purchase amount unavailable':money(row.paidCents)+' confirmed purchase'),el('span',row.clicks===null?'Clicks not measured':fmt(row.clicks)+' tracked clicks'));entry.body.append(metrics)
   if(row.postHref){const link=postLink(row.postHref,'Open post ↗');if(link)entry.actions.append(link)}
  }
  const visible=filter==='archived'?archived:filter==='all'||filter==='draft'?active:[]
  for(const row of visible){
   const price=row.quantity&&model.plans[row.quantity]!==undefined?fmt(Number(row.quantity))+' planned impressions · '+money(model.plans[row.quantity])+' estimate':'No package available yet'
   const review=(model.reviews||[]).find(r=>r.draftId===row.id&&r.draftVersion===row.version)
   const entry=add(row.title,row.archived?'Archived':review&&review.status!=='withdrawn'?({pending:'In review',approved:'Approved',rejected:'Changes requested'}[review.status]||'Draft'):'Draft',kinds[row.kind]+' · '+locations[row.kind],price+' · '+recent(row))
   if(row.archived)entry.actions.append(action('Restore',()=>change(row,'restore')))
   else{
    entry.actions.append(action('Edit',()=>openEditor(row.kind,row)))
    if(review?.note&&review.status!=='withdrawn')entry.body.append(el('p',review.note))
    if(review&&['pending','approved'].includes(review.status))entry.actions.append(action('Withdraw review',()=>reviewChange(row,'withdraw-review')))
    else entry.actions.append(action('Request review',()=>reviewChange(row,'request-review')))
    if(row.kind==='game'&&review?.status==='approved'&&model.gameCheckoutAvailable===true){const link=el('a','Review checkout ↗','adsTextButton');link.href='/games/sponsor?draft='+encodeURIComponent(row.id);entry.actions.append(link)}
    if(['boost','comment'].includes(row.kind)){const link=postLink(row.url,'View post ↗');if(link)entry.actions.append(link)}
    entry.actions.append(action('Archive',()=>change(row,'archive')))
   }
  }
  const old=model.legacyDraft
  $('adsLegacy').hidden=!old||!['all','draft'].includes(filter)||model.drafts.some(row=>['kind','title','sponsor','pitch','url','theme','quantity'].every(k=>row[k]===old[k]))
  if(!$('adsLegacy').hidden)$('adsLegacyTitle').textContent=old.title+' · preserved from your previous ad builder'
  const empty=$('adsList').children.length===0
  $('adsEmpty').hidden=!empty
  $('adsEmptyTitle').textContent=filter==='paid'?'No recorded paid campaigns':filter==='archived'?'No archived drafts':'No campaigns yet'
  $('adsEmptyCopy').textContent=filter==='paid'?'Confirmed live purchases and delivery will appear here.':filter==='archived'?'Archived drafts remain private and can be restored.':'Create a private draft to preview your first ad.'
  $('adsEmptyNew').hidden=filter==='paid'||filter==='archived'
 }
 function workspace(){
  $('adsWorkspace').hidden=false;$('adsEditor').hidden=true;$('newCampaign').hidden=false;draft=null;renderList()
 }
 async function load({preserveEditor=false}={}){
  if(!session()){reset();status('');$('adsGate').hidden=false;return}
  if(busy)return
  busy=true;$('adsRetry').hidden=true;status(model?'Refreshing campaign results…':'Loading your campaigns…')
  const expected=member,expectedToken=token
  try{
   const data=await call({action:'read'})
   if(member!==expected||token!==expectedToken)return
   if(!Array.isArray(data.drafts)||!data.plans)throw Error('Campaign data unavailable.')
   model=data;status('');busy=false;void loadOpportunities()
   if(!preserveEditor||$('adsEditor').hidden){workspace();if(autoEdit){autoEdit=false;openEditor(initialKind)}}
  }catch(e){
   if(member!==expected||token!==expectedToken)return
   if(e.status===401){reset();$('adsGate').hidden=false;status('')}
   else if(e.status===403){reset();$('adsRestricted').hidden=false;status('')}
   else{status(e.message||'Could not load campaigns.');$('adsRetry').hidden=false}
  }finally{if(member===expected&&token===expectedToken)busy=false}
 }
 function accountChanged(force=false){
  const s=session(),next=s?.user?.id||null,nextToken=s?.access_token||null
  if(next===member&&nextToken===token&&!force)return
  const changed=next!==member
  if(changed||!next){reset();member=next;token=nextToken}
  else if(nextToken!==token){controller?.abort();controller=null;opportunityRequest?.abort();opportunityRequest=null;opportunities=null;opportunityLoading=false;busy=false;$('adSave').disabled=false;token=nextToken}
  const memberLink=document.querySelector('header .memberLink');if(memberLink)memberLink.textContent=next?'Account':'Sign in'
  if(!next){status('');$('adsGate').hidden=false;return}
  $('adsGate').hidden=true;$('adsRestricted').hidden=true
  load({preserveEditor:!changed&&!!model})
 }
 async function change(row,operation){
  if(busy)return
  busy=true;status('')
  const expected=member,expectedToken=token
  try{
   const r=await call({action:operation,id:row.id,version:row.version})
   if(member!==expected||token!==expectedToken)return
   model.drafts=model.drafts.map(d=>d.id===row.id?r.draft:d)
   renderList();status(operation==='archive'?'Draft archived.':'Draft restored.')
  }catch(e){if(member===expected&&token===expectedToken)status(e.message)}
  finally{if(member===expected&&token===expectedToken)busy=false}
 }
 async function reviewChange(row,operation){
  if(busy)return
  if(operation==='request-review'&&!confirm('Share this saved campaign version with Aempy administrators for review? This does not publish the ad or charge you.'))return
  const expected=member,expectedToken=token
  busy=true;status('')
  try{
   await call({action:operation,id:row.id,version:row.version,consent:operation==='request-review'})
   if(member!==expected||token!==expectedToken)return
   busy=false;await load()
   if(member===expected&&token===expectedToken)status(operation==='request-review'?'Campaign submitted for private review.':'Campaign review withdrawn.')
  }catch(e){if(member===expected&&token===expectedToken)status(e.message)}
  finally{if(member===expected&&token===expectedToken)busy=false}
 }
 function selectedPackage(){return $('adPackages').querySelector('input:checked')?.value||null}
 function preview(){
  $('adPreview').className='adsPreviewCard '+(kind==='game'?$('adTheme').value:'night')
  $('adPreviewLabel').textContent=kind==='game'||kind==='entertainment'?'Ad · '+($('adSponsor').value.trim()||'Your sponsor'):kind==='boost'?'Sponsored · Post boost':'Example · Paid comment'
  $('adPreviewTitle').textContent=$('adTitle').value.trim()||({game:'Your game',boost:'Your promoted video',entertainment:'Your title',comment:'Your sponsored message'})[kind]
  $('adPreviewPitch').textContent=$('adPitchField').hidden?'Your video post appears in the For you feed.':$('adPitch').value.trim()||'Tell your audience why this matters.'
  $('adPreviewCta').textContent=({game:'View game ↗',boost:'Watch video →',entertainment:'Explore title →',comment:'Support creator'})[kind]
  $('adPlacementExplain').textContent=descriptions[kind]
 }
 function applyKind(value,quantity){
  kind=value
  for(const b of $('adsFormatChoices').querySelectorAll('[data-ad-kind]'))b.setAttribute('aria-pressed',String(b.dataset.adKind===kind))
  const visual=['game','entertainment'].includes(kind),packageNeeded=['game','boost'].includes(kind),pitchNeeded=kind!=='boost'
  for(const [id,shown,input] of [['adSponsorField',visual,'adSponsor'],['adPitchField',pitchNeeded,'adPitch'],['adThemeField',kind==='game','adTheme'],['adPackageField',packageNeeded,null]]){
   $(id).hidden=!shown
   if(input){$(input).disabled=!shown;$(input).required=shown}
  }
  $('adUrlLabel').textContent=kind==='game'?'Game store link':kind==='entertainment'?'Official title or streaming link':'Aempy post link'
  $('adUrl').placeholder=kind==='game'?'https://store.steampowered.com/app/…':kind==='entertainment'?'https://your-title-website.com/…':'https://www.aempy.com/watch/…'
  $('adUrlHelp').textContent=kind==='game'?'Direct Steam or itch.io game link, without tracking parameters.':kind==='entertainment'?'A public HTTPS website for your title. Planned placement only.':kind==='boost'?'Link to an existing Aempy video.':'Link to an existing Aempy video or article.'
  $('adPitchLabel').textContent=kind==='comment'?'Proposed comment':'Ad text'
  $('adPlanNote').hidden=packageNeeded;$('adPlanNote').textContent=kind==='comment'?'Creator-set price; no payment or comment is submitted here.':'Entertainment sponsorship prices are not available yet.'
  $('adPackages').replaceChildren()
  if(packageNeeded)for(const [n,cents] of Object.entries(model.plans)){
   const label=el('label'),input=document.createElement('input');input.type='radio';input.name='package';input.value=n;input.checked=n===(quantity||Object.keys(model.plans)[0]);input.required=true
   label.append(input,el('strong',money(cents)),el('span',fmt(Number(n))+' impressions'));$('adPackages').append(label)
  }
  preview()
 }
 function openEditor(value='game',row=null,imported=false){
  if(!model||busy)return
  draft={id:row&&!imported?row.id:crypto.randomUUID(),...(row&&!imported?{version:row.version}:{})}
  $('adsForm').reset();$('adFormStatus').textContent=''
  $('adsEditorTitle').textContent=draft.version?'Edit campaign':'New campaign'
  $('adsWorkspace').hidden=true;$('adsEditor').hidden=false;$('newCampaign').hidden=true
  if(row){for(const [id,v] of [['adTitle',row.title],['adSponsor',row.sponsor],['adPitch',row.pitch],['adUrl',row.url],['adTheme',row.theme]])$(id).value=v||''}
  applyKind(value,row?.quantity)
  $('adsEditorTitle').scrollIntoView({block:'start'})
 }
 function closeEditor(){if(!busy){workspace();window.scrollTo({top:0,behavior:'auto'})}}
 for(const b of $('adsFormatChoices').querySelectorAll('button'))b.onclick=()=>{if(!busy){const changed=kind!==b.dataset.adKind;if(changed){$('adUrl').value='';$('adSponsor').value='';$('adPitch').value=''}applyKind(b.dataset.adKind)}}
 for(const id of ['adTitle','adSponsor','adPitch','adUrl','adTheme'])$(id).addEventListener('input',preview)
 $('adsForm').onsubmit=async e=>{
  e.preventDefault();if(busy||!draft)return
  const value={kind,title:$('adTitle').value.trim(),sponsor:$('adSponsor').value.trim(),pitch:$('adPitch').value.trim(),url:$('adUrl').value.trim(),theme:$('adTheme').value,quantity:selectedPackage()}
  const expected=member,expectedToken=token
  busy=true;$('adSave').disabled=true;$('adFormStatus').textContent='Saving your private draft…'
  try{
   const result=await call({action:draft.version?'edit':'create',id:draft.id,version:draft.version,draft:value})
   if(member!==expected||token!==expectedToken)return
   const row=result.draft;model.drafts=[row,...model.drafts.filter(r=>r.id!==row.id)]
   filter='all';setFilter(filter);workspace();window.scrollTo({top:0,behavior:'auto'});status('Draft saved. No ad has been run and no payment collected.')
  }catch(error){if(member===expected&&token===expectedToken)$('adFormStatus').textContent=error.message}
  finally{if(member===expected&&token===expectedToken){busy=false;$('adSave').disabled=false}}
 }
 function setFilter(value){filter=value;for(const b of document.querySelectorAll('[data-ad-filter]'))b.setAttribute('aria-pressed',String(b.dataset.adFilter===filter));renderList()}
 for(const b of document.querySelectorAll('[data-ad-filter]'))b.onclick=()=>setFilter(b.dataset.adFilter)
 $('newCampaign').onclick=$('adsEmptyNew').onclick=()=>openEditor()
 $('adsImport').onclick=()=>openEditor('game',model?.legacyDraft,true)
 $('adCancel').onclick=$('adsBack').onclick=closeEditor
 $('adsRefresh').onclick=$('adsRetry').onclick=()=>load()
 const returnPath='/ads'+(initialKind?'?new='+initialKind:'')
 $('adsSignIn').href='/account?returnTo='+encodeURIComponent(returnPath)
 $('adsSignUp').href='/account?signup=1&returnTo='+encodeURIComponent(returnPath)
 let initial=true
 addEventListener('storage',e=>{if(e.key===null||e.key==='sb-fyiygeejsylbthfcddgi-auth-token')accountChanged()})
 addEventListener('pageshow',e=>{if(e.persisted){reset();member=null;token=null;accountChanged(true)}})
 addEventListener('pagehide',e=>{if(e.persisted){reset();member=null;token=null}})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){Promise.resolve(window.aempyRestoreMember?.()).then(()=>accountChanged(true))}})
 Promise.resolve(window.aempyMemberReady).catch(()=>{}).then(()=>{if(initial){initial=false;accountChanged(true)}})
})()
