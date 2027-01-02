;(()=>{
 // A shared, server-backed approval widget for every Discover category.
 window.setupDirectoryRatings=({endpoint,scope,readOnly=false,gamePage=false}={endpoint:'/games/ratings'})=>{
 const gameTitlePage=gamePage&&endpoint==='/games/ratings'
 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 const root=document,notice=document.getElementById('gameRatingNotice')
 const defaultNotice=readOnly?'Community ratings':gamePage?'One vote per signed-in member.':'Community ratings · one vote per signed-in member'
 function apiUrl(mine=false){const url=new URL(endpoint,location.origin);if(scope)url.searchParams.set('scope',scope);if(mine)url.searchParams.set('mine','1');return url.pathname+url.search}
 const ratingKey='sb-fyiygeejsylbthfcddgi-auth-token'
 let ratings=Object.create(null),myRatings=Object.create(null),ratingsState='loading',rejectedToken=null,ratingRequest=null,ratingSerial=0,eligible=null,canVote=true,refreshing=false,personalReady=false
 const voting=new Set()
 const thumb='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v10H3V10h4Zm0 1 5-7c1-1 3 0 3 2l-1 4h5a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/></svg>'
 function ratingToken(){
  try{const session=JSON.parse(localStorage.getItem(ratingKey)||'null');if(typeof session?.access_token==='string'&&session.user?.id&&Number.isFinite(session.expires_at)&&session.expires_at>Date.now()/1000)return session.access_token}catch{}
  return null
 }
 function signInToRate(){location.assign('/account?returnTo='+encodeURIComponent(location.pathname+location.search))}
 function validRating(r){return r&&Number.isSafeInteger(r.up)&&r.up>=0&&Number.isSafeInteger(r.down)&&r.down>=0&&Number.isSafeInteger(r.up+r.down)}
 // Only title hubs carry server-verified public totals for their own ID.
 // No private ballot or claimed member identity is present in HTML.
 if(gamePage)for(const node of root.querySelectorAll('[data-rating-id][data-rating-up][data-rating-down]')){
  const r={up:Number(node.dataset.ratingUp),down:Number(node.dataset.ratingDown)}
  if(validRating(r)){ratings[node.dataset.ratingId]=r;ratingsState='ready'}
 }
 function setRatingNotice(message){if(notice){notice.textContent=message;if(gamePage)notice.classList.toggle('gameVoteSrOnly',message===defaultNotice)}}
 function ratingInner(g,compactEmpty=false){
  const id=String(g.id),r=ratings[id],allowed=!eligible||eligible.has(id),known=allowed&&(validRating(r)||ratingsState==='ready'),up=validRating(r)?r.up:0,down=validRating(r)?r.down:0,total=up+down
  const percent=total?Math.round(100*up/total):0
  const label=!known?(ratingsState==='loading'?'Loading rating…':'Rating unavailable'):total?percent+'% positive · '+total.toLocaleString()+(total===1?' vote':' votes'):'No votes yet'
  const description=total?up+' positive, '+down+' negative votes for '+g.name:label+' for '+g.name
  // Discover consumes public aggregate ratings only. No actions, sign-in
  // prompts or personal vote state are produced on directory cards.
  // Individual game pages should show no rating placeholders during a
  // passive load failure. A successful empty aggregate still permits voting.
  if(gamePage&&(!known||ratingsState!=='ready'))return ''
  if(readOnly)return known&&total?'<div class="gameRatingSummary"><div class="gameRatingLabel">'+esc(label)+'</div><div class="gameRatingBar has-votes" role="img" aria-label="'+esc(description)+'"><span style="width:'+percent+'%"></span></div></div>':''
  const selected=myRatings[id]
  const token=ratingToken(),guest=!token||token===rejectedToken,needsAge=!guest&&!canVote
  const pending=gamePage&&refreshing,retry=gamePage&&!refreshing&&!personalReady&&!guest
  const actions=!allowed?'':!pending&&(guest||needsAge)&&!retry?'<a class="gameRatingSignIn" href="/account?returnTo='+encodeURIComponent(location.pathname+location.search)+'" aria-label="'+(needsAge?'Confirm age to vote for ':'Sign in to vote for ')+esc(g.name)+'">'+(needsAge?'Confirm age to vote':compactEmpty?'Rate game':'Sign in to vote')+'</a>':['up','down'].map(direction=>'<button type="button" data-game-vote="'+direction+'" data-game-id="'+esc(id)+'" aria-label="'+(direction==='up'?'Recommend ':'Not recommend ')+esc(g.name)+'" title="'+(retry?'Retry loading your rating':direction==='up'?'Recommend':'Not recommended')+'" aria-pressed="'+(selected===direction)+'" '+(voting.has(id)||ratingsState==='loading'||gamePage&&(refreshing||ratingsState!=='ready')?'disabled':'')+'>'+thumb+'</button>').join('')
  if(gamePage&&!total)return actions?'<div class="gameRatingActions gameRatingUnrated" role="group" aria-label="Rate '+esc(g.name)+'">'+actions+'</div>':''
  if(compactEmpty){
   if(!allowed)return ''
   return (known&&total?'<div class="gameRatingSummary"><div class="gameRatingLabel">'+esc(label)+'</div><div class="gameRatingBar has-votes" role="img" aria-label="'+esc(description)+'"><span style="width:'+percent+'%"></span></div></div>':!guest&&!needsAge?'<span class="gameRatingPrompt">Recommend this game?</span>':'')+(actions?'<div class="gameRatingActions" role="group" aria-label="Rate '+esc(g.name)+'">'+actions+'</div>':'')
  }
  return '<div class="gameRatingSummary"><div class="gameRatingLabel">'+esc(label)+'</div>'+(gamePage&&!total?'':'<div class="gameRatingBar'+(total?' has-votes':'')+'" role="img" aria-label="'+esc(description)+'"><span style="width:'+percent+'%"></span></div>')+'</div><div class="gameRatingActions" role="group" aria-label="Rate '+esc(g.name)+'">'+actions+'</div>'
 }
 function info(node){return {id:node.dataset.ratingId,name:node.dataset.ratingName}}
 function renderRating(node){const compact=node.dataset.ratingCompact==='true';node.innerHTML=ratingInner(info(node),compact);if(gamePage){node.setAttribute('aria-busy',String(refreshing));const row=node.closest('#gameCommunityRating');if(row){row.hidden=!node.innerHTML;if(gameTitlePage){const hasVotes=!!node.querySelector('.gameRatingBar.has-votes');row.classList.toggle('gameRatingHasVotes',hasVotes);const prompt=row.querySelector('.gameRatingIntro p');if(prompt)prompt.hidden=hasVotes}}}if(compact){node.hidden=!node.innerHTML;node.classList.toggle('has-votes',!!node.querySelector('.gameRatingBar.has-votes'))}}
 function updateRating(g,focusDirection,focusedNode){
  for(const node of root.querySelectorAll('[data-rating-id="'+CSS.escape(String(g.id))+'"]')){
   renderRating(node)
   if(focusDirection&&node===focusedNode)node.querySelector('[data-game-vote="'+focusDirection+'"]')?.focus({preventScroll:true})
  }
 }
 function refreshRatingCards(){for(const node of root.querySelectorAll('[data-rating-id][data-rating-name]'))renderRating(node)}
 async function loadRatings(initial=false){
  const serial=++ratingSerial;ratingRequest?.abort()
  const controller=new AbortController();ratingRequest=controller
  const hasSnapshot=gamePage&&ratingsState==='ready'
  // Strip old private selection immediately on auth changes. Preserve the
  // server-confirmed public aggregate and its footprint while auth settles.
  refreshing=true;personalReady=false;myRatings=Object.create(null);eligible=null;canVote=true
  if(!hasSnapshot){ratings=Object.create(null);ratingsState='loading'}
  refreshRatingCards()
  if(!readOnly)await Promise.resolve(window.aempyMemberReady).catch(()=>{})
  if(serial!==ratingSerial)return
  const token=readOnly?null:ratingToken()
  if(initial&&hasSnapshot&&!token){
   refreshing=false;personalReady=true;refreshRatingCards();return
  }
  const timeout=setTimeout(()=>controller.abort(),10000)
  try{
   let response=await fetch(apiUrl(!!token),{headers:token?{Authorization:'Bearer '+token}:{},cache:token||gamePage?'no-store':'default',signal:controller.signal})
   if(response.status===401&&token){rejectedToken=token;response=await fetch(apiUrl(),{cache:gamePage?'no-store':'default',signal:controller.signal})}
   else if(response.ok)rejectedToken=null
   if(!response.ok)throw Error()
   const payload=await response.json()
   if(serial!==ratingSerial||!readOnly&&ratingToken()!==token)return
   if(!payload.ratings||typeof payload.ratings!=='object'||Array.isArray(payload.ratings))throw Error()
   ratings=Object.create(null);eligible=Array.isArray(payload.eligible)?new Set(payload.eligible):null;canVote=payload.canVote!==false
   for(const [id,r] of Object.entries(payload.ratings))if(validRating(r))ratings[id]=r
   if(token&&token!==rejectedToken)for(const [id,vote] of Object.entries(payload.mine||{}))if(vote==='up'||vote==='down')myRatings[id]=vote
   ratingsState='ready';personalReady=true
   setRatingNotice(defaultNotice)
  }catch{if(serial===ratingSerial){if(!hasSnapshot)ratingsState='unavailable';setRatingNotice(gamePage?defaultNotice:'Community ratings are temporarily unavailable. Try again shortly.')}}
  finally{clearTimeout(timeout);if(serial===ratingSerial){refreshing=false;refreshRatingCards()}}
 }
 async function voteGame(button){
  const node=button.closest('[data-rating-id][data-rating-name]'),g=node&&info(node),id=g?.id,direction=button.dataset.gameVote
  if(readOnly||!g||!['up','down'].includes(direction)||voting.has(id)||eligible&&!eligible.has(id))return
  const token=ratingToken()
  if(!token||token===rejectedToken||!canVote){signInToRate();return}
  if(gamePage&&!personalReady){if(!refreshing)loadRatings();return}
  const vote=myRatings[id]===direction?null:direction
  voting.add(id);updateRating(g)
  try{
   const response=await fetch(apiUrl(),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({id,vote}),cache:'no-store'})
   if(response.status===401){signInToRate();return}
   const result=await response.json()
   if(!response.ok||result.id!==id||!validRating(result.rating)||result.vote!==vote)throw Error()
   if(ratingToken()!==token)return
   ratings[id]=result.rating
   if(result.vote)myRatings[id]=result.vote;else delete myRatings[id]
   setRatingNotice(gameTitlePage?defaultNotice:vote?'Your rating was saved for '+g.name+'.':'Your rating was removed for '+g.name+'.')
   if(endpoint==='/games/ratings')window.dispatchEvent(new CustomEvent('aempy-game-rating',{detail:{id,up:result.rating.up}}))
  }catch{setRatingNotice('Your rating could not be saved. Please try again.')}
  finally{voting.delete(id);updateRating(g,direction,node)}
 }

 if(!readOnly)root.addEventListener('click',e=>{
  const link=e.target.closest('.gameRatingSignIn')
  if(link&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();signInToRate();return}
  const button=e.target.closest('[data-game-vote]')
  if(button)voteGame(button)
 })
 if(!readOnly)window.addEventListener('storage',e=>{if(e.key===ratingKey||e.key===null)loadRatings()})
 window.addEventListener('pageshow',e=>{if(e.persisted)loadRatings()})
 if(root.querySelector('[data-rating-id][data-rating-name]'))loadRatings(true)
 return {refresh:refreshRatingCards}
 }
})()
