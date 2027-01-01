;(()=>{
 const $=id=>document.getElementById(id),session=()=>window.aempyMemberSession?.()||null, money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100)
 const labels={game:'Featured games',entertainment:'Featured entertainment'}
 const states={pending:'Awaiting review',approved:'Approved offer',rejected:'Changes required',withdrawn:'Withdrawn'}
 const root=$('auctionWorkspace')
 let model=null,token=null,owner=null,request=null,busy=false,lot=null,receivedAt=0
 const el=(tag,t,cls)=>{const x=document.createElement(tag);if(t!==undefined)x.textContent=t;if(cls)x.className=cls;return x}
 const status=t=>$('auctionStatus').textContent=t
 const button=(text,fn,cls='adsTextButton')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b}
 const date=ms=>new Date(ms).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
 const serverTime=()=>Number.isFinite(model?.serverNow)?model.serverNow+Math.max(0,Date.now()-receivedAt):Date.now()
 const current=()=>{const s=session();return s?.user?.id===owner&&s?.access_token===token}
 function reset(){
  request?.abort();request=null;model=null;busy=false;lot=null
  root.hidden=true;$('auctionEditor').hidden=true;$('auctionGate').hidden=true;$('auctionRestricted').hidden=true;$('auctionRetry').hidden=true
  $('auctionLots').replaceChildren();$('auctionBids').replaceChildren();$('auctionForm').reset()
 }
 async function call(body){
  if(!current())throw Error('Account changed')
  const controller=new AbortController();request=controller
  const timer=setTimeout(()=>controller.abort(),15000)
  try{
   const r=await fetch('/ads/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),signal:controller.signal,cache:'no-store'})
   const data=await r.json().catch(()=>null)
   if(request!==controller||!current())throw Error('Account changed')
   if(!r.ok){const error=Error(data?.error||'Auction unavailable');error.status=r.status;throw error}
   return data
  }finally{clearTimeout(timer);if(request===controller)request=null}
 }
 function myOffer(kind){return model.bids.find(b=>b.round===model.round.id&&b.lot===kind)}
 function render(){
  if(!model)return
  const r=model.round,open=serverTime()<r.closesAt
  $('auctionDates').textContent=date(r.closesAt)+' – '+date(r.endsAt)
  $('auctionClose').textContent='Offer deadline: '+date(r.closesAt)+' at 00:00 UTC · weekly slot'
  $('auctionLots').replaceChildren()
  for(const item of model.lots){
   const mine=myOffer(item.lot),approved=item.approved
   const card=el('article',undefined,'opportunityCard')
   const label=approved===0?'No approved offers yet':approved<item.slots?'Fewer reviewed offers than slots':'Competitive preview'
   card.append(el('span',label,'opportunityLabel'),el('h3',labels[item.lot]),el('p',item.slots+' provisional placements · '+approved+' approved practice offers'))
   const price=el('div',undefined,'opportunityMetric');price.append(el('strong',money(item.reserve)),el('small','Starting weekly reserve'));card.append(price)
   if(mine&&mine.review!=='withdrawn')card.append(el('p','Your maximum: '+money(mine.maxCents)+' · '+states[mine.review]))
   const b=button(mine&&mine.review!=='withdrawn'?'Edit offer':'Make offer',()=>edit(item.lot),'adsPrimary');b.disabled=!open;card.append(b)
   $('auctionLots').append(card)
  }
  $('auctionBids').replaceChildren()
  for(const row of [...model.bids].sort((a,b)=>b.round.localeCompare(a.round)||b.updatedAt-a.updatedAt)){
   const card=el('article',undefined,'adsRow'),body=el('div'),heading=el('div',undefined,'adsRowTitle')
   const outcome=row.outcome==='provisional-winner'?'Provisional winner':row.outcome==='not-allocated'?'Not allocated':row.outcome==='not-eligible'?'Not eligible':states[row.review]
   heading.append(el('strong',row.creative.title),el('span',outcome,'adsBadge'))
   body.append(heading,el('p',labels[row.lot]+' · '+row.round+' · '+money(row.maxCents)+' maximum'))
   if(row.allocation)body.append(el('p','Provisional rank '+row.allocation.rank+' · estimated clearing price '+money(row.allocation.priceCents)))
   if(row.note)body.append(el('p',row.note))
   if(row.round!==r.id&&!row.outcome)body.append(el('p','Awaiting finalization of the closed round.'))
   const actions=el('div',undefined,'adsRowActions')
   if(open&&row.round===r.id&&row.review!=='withdrawn')actions.append(button('Edit',()=>edit(row.lot)),button('Withdraw',()=>withdraw(row)))
   card.append(body,actions);$('auctionBids').append(card)
  }
  if(!$('auctionBids').children.length)$('auctionBids').append(el('p','You have no offers yet. Choose a placement above.','adsFine'))
  root.hidden=false
 }
 async function load(){
  if(busy)return
  if(!owner||!token){reset();$('auctionGate').hidden=false;status('');return}
  const expected=token;busy=true;status('Loading current auction…');$('auctionRetry').hidden=true
  try{
   const data=await call({action:'auction-read'})
   if(expected!==token||!current())return
   if(data.mode!=='nonbinding-preview'||!Array.isArray(data.lots)||!Array.isArray(data.bids)||!data.round)throw Error('Auction unavailable')
   model=data;receivedAt=Date.now();render();status('')
  }catch(e){
   if(expected!==token||!current())return
   if(e.status===401||e.status===403){reset();$(e.status===401?'auctionGate':'auctionRestricted').hidden=false;status('')}
   else{status(e.message||'Auction unavailable');$('auctionRetry').hidden=false}
  }finally{if(expected===token)busy=false}
 }
 function accountChanged(force=false){
  const s=session(),next=s?.access_token||null,id=s?.user?.id||null
  if(!force&&next===token&&id===owner)return
  reset();token=next;owner=id;load()
 }
 function edit(kind){
  if(busy||!model||serverTime()>=model.round.closesAt)return
  const row=myOffer(kind),d=row?.creative||{}
  lot=kind;$('auctionForm').reset()
  $('auctionEditorTitle').textContent='Offer for '+labels[kind].toLowerCase()
  for(const [id,value] of [['auctionTitle',d.title],['auctionSponsor',d.sponsor],['auctionUrl',d.url],['auctionPitch',d.pitch],['auctionTheme',d.theme||'forest']])$(id).value=value||''
  $('auctionThemeField').hidden=kind!=='game';$('auctionTheme').disabled=kind!=='game'
  $('auctionUrl').placeholder=kind==='game'?'https://store.steampowered.com/app/…':'https://official-title.com/…'
  $('auctionUrlHelp').textContent=kind==='game'?'Use a direct Steam or itch.io game link.':'Use an official public HTTPS title or streaming link.'
  $('auctionMax').min=model.round.reserve/100;$('auctionMax').max=model.round.maxOffer/100;$('auctionMax').step=model.round.increment/100
  $('auctionMax').value=(row?.maxCents||model.round.reserve)/100
  $('auctionConsent').checked=false;$('auctionFormStatus').textContent='';$('auctionEditor').hidden=false;$('auctionEditor').scrollIntoView({block:'start'})
 }
 async function submit(body){
  if(busy||!model)return
  busy=true;$('auctionSave').disabled=true
  const expected=token
  try{
   await call(body)
   if(expected!==token||!current())return
   $('auctionEditor').hidden=true;lot=null;busy=false;await load()
   if(expected===token&&current())status(body.action==='auction-withdraw'?'Offer withdrawn.':'Offer submitted for creative review. No payment collected.')
  }catch(e){if(expected===token&&current()){if($('auctionEditor').hidden)status(e.message);else $('auctionFormStatus').textContent=e.message}}
  finally{if(expected===token){busy=false;$('auctionSave').disabled=false}}
 }
 function withdraw(row){if(confirm('Withdraw your nonbinding offer from this round?'))submit({action:'auction-withdraw',round:row.round,lot:row.lot,version:row.version})}
 $('auctionForm').onsubmit=e=>{
  e.preventDefault();if(!lot||!model)return
  const row=myOffer(lot),creative={title:$('auctionTitle').value.trim(),sponsor:$('auctionSponsor').value.trim(),url:$('auctionUrl').value.trim(),pitch:$('auctionPitch').value.trim(),theme:$('auctionTheme').value}
  submit({action:'auction-submit',round:model.round.id,lot,version:row?.version||0,creative,maxCents:Number($('auctionMax').value)*100,nonbinding:$('auctionConsent').checked})
 }
 $('auctionCancel').onclick=()=>{if(!busy){$('auctionEditor').hidden=true;lot=null}}
 $('auctionRefresh').onclick=$('auctionRetry').onclick=()=>{if(!busy){$('auctionEditor').hidden=true;lot=null;load()}}
 addEventListener('storage',e=>{if(e.key===null||e.key==='sb-fyiygeejsylbthfcddgi-auth-token')accountChanged()})
 addEventListener('pagehide',e=>{if(e.persisted){reset();token=null;owner=null}})
 addEventListener('pageshow',e=>{if(e.persisted)accountChanged(true)})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)Promise.resolve(window.aempyRestoreMember?.()).then(()=>accountChanged())})
 Promise.resolve(window.aempyMemberReady).catch(()=>{}).then(()=>accountChanged(true))
})()
