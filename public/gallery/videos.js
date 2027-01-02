(async()=>{
 await window.aempyMemberReady
const $=id=>document.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const counts=new Map()
const label=(n,showZero=false)=>n==null||!n&&!showZero?'':n.toLocaleString()+' view'+(n===1?'':'s')
function viewCount(v,showZero=false){return `<div data-viewers="${v.id}" ${showZero?'data-show-zero':''} title="Distinct browsers that started playback on Aempy">${label(counts.get(v.id)??(loaded?0:null),showZero)}</div>`}
const relativeTime=new Intl.RelativeTimeFormat('en')
function postAge(date){
 const seconds=(Date.now()-date.getTime())/1000
 for(const [unit,size] of [['year',31536000],['month',2592000],['week',604800],['day',86400],['hour',3600],['minute',60]]){
  if(seconds>=size)return relativeTime.format(-Math.floor(seconds/size),unit)
 }
 return 'Just now'
}
setInterval(()=>{
 document.querySelectorAll('.audience time').forEach(el=>{el.textContent=postAge(new Date(el.dateTime))})
},60000)
function audience(v,dateOnly=false,showZero=false){
 const date=new Date(v.created)
 return `<div class="audience">${dateOnly?"":viewCount(v,showZero)}<time datetime="${date.toISOString()}" title="Posted on Aempy · ${esc(date.toLocaleString())}">${postAge(date)}</time></div>`
}
function refreshCounts(){
 document.querySelectorAll('[data-viewers]').forEach(el=>{
  el.textContent=label(counts.get(el.dataset.viewers)??(loaded?0:null),el.hasAttribute('data-show-zero'))
 })
}
let loaded=false
const readTimeout=()=>typeof AbortSignal.timeout==='function'?AbortSignal.timeout(8000):undefined
const ready=fetch('/viewers',{signal:readTimeout()}).then(async r=>{
 if(!r.ok)return
 for(const [id,n] of Object.entries(await r.json()))counts.set(id,n)
 loaded=true
 refreshCounts()
}).catch(()=>{})
let api
function track(frame,id,events={}){
 if(!api)api=new Promise(resolve=>{
  if(window.YT?.Player)return resolve()
  window.onYouTubeIframeAPIReady=resolve
  const script=document.createElement('script')
  script.src='https://www.youtube.com/iframe_api'
  script.onerror=()=>resolve()
  document.head.append(script)
 })
 api.then(()=>{
  if(!window.YT?.Player){events.onError?.();return}
  if(!frame.isConnected)return
  let sent=false
  async function record(player){
   if(sent||!frame.isConnected||player.getPlayerState()!==1)return
   sent=true
   remember('watched',id)
   await ready
   try{
    const r=await fetch('/viewers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id}),keepalive:true})
    if(!r.ok)throw Error()
    counts.set(id,await r.json())
    refreshCounts()
   }catch{sent=false}
  }
  let dwell
  new YT.Player(frame,{events:{...events,
   onReady:e=>events.onReady?events.onReady(e):record(e.target),
   onStateChange:e=>{
    events.onStateChange?.(e)
    clearTimeout(dwell)
    if(e.data===1)dwell=setTimeout(()=>record(e.target),events.onReady?3000:0)
   }
  }})
 })
}
let picks=window.AEMPY_PICKS||[]
const topics=['Gameplay','Highlights','Guides','Speedruns','Reviews','Trailers']
const paths={
 discover:'M3 9l2-3h14l2 3 1 9-3 2-4-4H9l-4 4-3-2 1-9zM7 10v4M5 12h4m5 0h1m2 0h1',
 create:'M12 5v14M5 12h14',
 account:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-2a8 8 0 0 1 8-6 8 8 0 0 1 8 6v2',
 comment:'M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-6 4v-4a2 2 0 0 1-1-2V5a2 2 0 0 1 2-2Z',
 report:'M5 21V4m0 1c5-4 9 3 14-1v10c-5 4-9-3-14 1',
 boost:'M13 2L4 14h7l-1 8 10-13h-8z',
 reposts:'M3 10V7a2 2 0 0 1 2-2h14l-3-3m3 3-3 3M21 14v3a2 2 0 0 1-2 2H5l3-3m-3 3 3 3',
 all:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
 trending:'M3 18l6-6 4 4 7-9M14 7h6v6',
 following:'M14 21v-2a6 6 0 0 0-12 0v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M15 11l2 2 5-5',
 community:'M16 21v-2a6 6 0 0 0-6-6H8a6 6 0 0 0-6 6v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4q6 4 0 7M18 14q4 1 4 7',
 saved:'M5 3h14v18l-7-5-7 5z',
 liked:'M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5z',
 mine:'M2 4h20v16H2zM10 9v6l5-3z',
 link:'M9 15 15 9M10 6l2-2a5.65 5.65 0 0 1 8 8l-2 2M14 18l-2 2a5.65 5.65 0 0 1-8-8l2-2',
 list:'M3 4h18v6H3zM3 14h18v6H3z',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
// Rounded, optically balanced home feed glyphs. Other surfaces retain their
// existing visual language; all buttons still use the same reaction handlers.
const homeEngagementPaths={
 liked:'M20.8 8.6c0 3.2-4.3 7.2-8.8 11.4-4.5-4.2-8.8-8.2-8.8-11.4A4.8 4.8 0 0 1 12 5.8a4.8 4.8 0 0 1 8.8 2.8z',
 saved:'M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-4-6 4z',
 reposts:'m17 2.5 3.5 3.5-3.5 3.5M20.5 6H7a3 3 0 0 0-3 3v2m3 10.5L3.5 18 7 14.5M3.5 18H17a3 3 0 0 0 3-3v-2'
}
const engagementIcon=k=>cleanHome?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+homeEngagementPaths[k]+'"/></svg>':icon(k)

const labels={all:'For you',trending:'Trending',following:'Following',mine:'Your Posts',community:'Community',saved:'Saved',liked:'Liked posts',reposts:'Reposts'}
const homeTabs=new Set(['all','trending','following','mine'])
function session(){
 try{const s=JSON.parse(localStorage.getItem('sb-fyiygeejsylbthfcddgi-auth-token'));return s?.expires_at>Date.now()/1000?s:null}catch{return null}
}
const member=session()?.user?.id
const storageKey=name=>'aempy-'+(member?member+'-':'')+name
function memberHeaders(){
 const token=session()?.access_token
 return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
}
const sets={}
for(const name of ['videos','following','liked','watched','opened','interests']){
 sets[name]=new Set()
 try{sets[name]=new Set(JSON.parse(localStorage.getItem(storageKey(name))||'[]'))}catch{}
}
let interestSignals=window.aempyInterestSignals?.(null)
if(member&&window.aempyInterestSignals)try{interestSignals=window.aempyInterestSignals(JSON.parse(localStorage.getItem(storageKey('preferences'))||'null'))}catch{}
async function loadInterestPreferences(){
 if(!cleanHome||!member||!window.aempyInterestSignals)return
 try{
  const r=await fetch('/preferences',{headers:memberHeaders(),cache:'no-store',signal:readTimeout()})
  if(!r.ok)return
  const data=await r.json()
  interestSignals=window.aempyInterestSignals(data.signals)
  try{localStorage.setItem(storageKey('preferences'),JSON.stringify(data.signals||{}))}catch{}
  // Preferences affect the next explicit ranking, never the mounted viewport.
 }catch{}
}
let posts=window.AEMPY_INITIAL_POSTS||[],selected='All',source='all',layout='list',postLoadState='loading'
const feedParam=new URLSearchParams(location.search).get('feed')
if(location.pathname==='/'&&Object.hasOwn(labels,feedParam))source=feedParam
const popular=[[730,'Counter-Strike 2','FPS'],[570,'Dota 2','Strategy'],[578080,'PUBG','Battle royale'],[413150,'Stardew Valley','Simulation'],[1245620,'Elden Ring','RPG']]
const gameInfo=window.AEMPY_GAME
const showHub=gameInfo?.kind==='show'&&location.pathname.startsWith('/entertainment/title/')
const game=(location.pathname.startsWith('/game/')||showHub)&&gameInfo?[gameInfo.id,gameInfo.name,gameInfo.genre]:false
const normalizedGame=value=>value.normalize('NFKD').replace(/[®™]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
const matchesGame=v=>!v.ai&&(showHub?v.mediaTitleId===gameInfo.id:!v.mediaTitleId&&typeof v.game==='string'&&gameInfo.aliases.includes(normalizedGame(v.game)))
let gameLimit=18,gameFresh=false,gameLoadFailed=gameInfo?.catalogAvailable===false,gamePostOrder=new URLSearchParams(location.search).get('sort')==='recent'?'new':'top'
const gameSeedRank=new Map((gameInfo?.postOrder||[]).map((id,index)=>[id,index]))
if(game){
 const [,name]=game
 const input=$('videoSearch')
 input.placeholder='Search posts'
 input.setAttribute('aria-label','Search '+name+' posts')
 window.setupPostNavigation()
 window.mountBrowseSearch?.($('gameControls'),{label:'Search '+name+' posts',input})
 document.querySelector('header nav a[href="/discover"]')?.setAttribute('aria-current','page')
 document.querySelector('.postBottomNav a[href="/discover"]')?.setAttribute('aria-current','page')
 if(showHub)for(const link of document.querySelectorAll('header nav a[href="/discover"],.postBottomNav a[href="/discover"]'))link.href='/discover/watch'
 $('gameShowMore').onclick=()=>{gameLimit+=18;render()}
 const tabs=document.querySelector('.gameFeedTabs')
 document.querySelector('.gameAboutLink')?.addEventListener('click',()=>{const about=$('gameAbout');if(about)about.open=true})
 function setOrder(order,updateUrl){
  gamePostOrder=order==='new'?'new':'top'
  gameLimit=18
  tabs.querySelectorAll('[data-game-order]').forEach(a=>a.dataset.gameOrder===gamePostOrder?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))
  if(updateUrl){const url=new URL(location.href);url.searchParams.set('sort',gamePostOrder==='new'?'recent':'popular');url.hash='';if(url.href!==location.href)history.pushState({},'',url)}
  render()
 }
 tabs.addEventListener('click',event=>{
  const a=event.target.closest('[data-game-order]')
  if(!a||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return
  event.preventDefault();setOrder(a.dataset.gameOrder,true)
 })
 addEventListener('popstate',()=>{const order=new URLSearchParams(location.search).get('sort')==='recent'?'new':'top';if(order!==gamePostOrder)setOrder(order,false)})
 for(const img of document.querySelectorAll('.gameCover img,.gameSimilarArt img')){
  const fallback=()=>img.hidden=true
  img.addEventListener('error',fallback,{once:true})
  if(img.complete&&!img.naturalWidth)fallback()
 }
}

const watchId=(/^\/(watch|articles)\//.test(location.pathname))?location.pathname.split('/')[2]:''
const legacy=new URLSearchParams(location.search).get('video')
if(!watchId&&legacy&&/^[\w-]{11}$/.test(legacy)){location.replace('/watch/'+legacy);return}
const channel=location.pathname.startsWith('/channel/')?decodeURIComponent(location.pathname.split('/')[2]).slice(1):''
const channelUrl=name=>'/channel/@'+encodeURIComponent(name)
const creatorUrl=v=>v.profileId?'/profile/'+v.profileId:channelUrl(v.channel)
const creatorLinkLabel=v=>'Open '+(v.channelLabel||channelLabel(v))+(v.profileId?' public profile':' YouTube source profile')
const homePath=channel?channelUrl(channel):'/'
let fetching=true,channelSearch
if(channel){
 layout='list'
 const stream=document.querySelector('.stream')
 stream.insertAdjacentHTML('afterbegin','<a class="backHome channelBack" href="/">← Back to Home</a><div id="profile" aria-live="polite"></div>')
 stream.querySelector('.composer').remove()
 const lookup=document.querySelector('.lookup')
 const bar=stream.querySelector('.bar')
 const heading=$('heading')
 heading.outerHTML='<h2 id="heading">Posts</h2>'
 const layouts=$('layouts')
 bar.append($('categories'))
 window.setupPostNavigation()
 document.body.classList.add('cleanChannel','sourceProfileReference')
 channelSearch=window.mountPostSearch(lookup,{label:'Search this channel',emptyHint:'Find a post by title or game.',resultPath:postPath})
 layouts.classList.add('channelLayouts')
}
const localReactions={liked:new Set(sets.liked),videos:new Set(sets.videos)}
const compactCount=new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1})
function counter(n){
 if(!n)return ''
 return `<span class="actionCount" title="${n.toLocaleString()}">${compactCount.format(n)}</span>`
}
let social={me:'',following:[],profileFollowing:[],shares:[]},trendReady=false
const target=new URLSearchParams(location.search).get('player')
const player=location.pathname==='/'&&/^[a-f0-9]{20}$/.test(target||'')?target:''
const cleanHome=location.pathname==='/'&&!player
// Ranking hints from the last successful timeline response allow returning
// readers to keep their personalization without blocking the first paint.
// Account-scoped, short-lived, exact-version hints are never rendered as counts
// or used to authorize a mutation; controls use the fresh timeline only.
const rankHintKey=storageKey('feed-rank-hints-v1')
const validRankKey=k=>/^[-\w]{11}(?:-\d{1,16})?$/.test(k)
const rankNumber=n=>Number.isSafeInteger(n)&&n>=0?n:0
function readRankHints(){
 try{
  const value=JSON.parse(localStorage.getItem(rankHintKey)||'null'),age=Date.now()-value?.at
  if(!Number.isFinite(age)||age<0||age>15*60000||!Array.isArray(value.rows)||value.rows.length>500)return undefined
  return Object.fromEntries(value.rows.filter(row=>Array.isArray(row)&&validRankKey(row[0])&&row[1]&&typeof row[1]==='object').map(([key,row])=>[key,{liked:rankNumber(row.liked),recentLikes:rankNumber(row.recentLikes),videos:rankNumber(row.videos),myLike:row.myLike===true}]))
 }catch{return undefined}
}
const initialRankHints=cleanHome?readRankHints():undefined
function rememberRankHints(){
 if(!cleanHome||!social.totals||session()?.user?.id!==member)return
 try{
  const rows=Object.entries(social.totals).filter(([k,row])=>validRankKey(k)&&row&&typeof row==='object').sort((a,b)=>Number(b[1].myLike===true)-Number(a[1].myLike===true)).slice(0,500).map(([key,row])=>[key,{liked:rankNumber(row.liked),recentLikes:rankNumber(row.recentLikes),videos:rankNumber(row.videos),myLike:row.myLike===true}])
  localStorage.setItem(rankHintKey,JSON.stringify({at:Date.now(),rows}))
 }catch{}
}
const rankTotals=()=>social.totals||(homeFastPaint&&homeBootstrapping?initialRankHints:undefined)

const handle=id=>'Player '+id.slice(0,7)
const byVideo=new Map()
const sharesFor=v=>byVideo.get(v.art?v.id:v.id+'-'+v.created)||[]
const mine=v=>sharesFor(v).find(s=>s.player===social.me)
const viaFriend=v=>sharesFor(v).find(s=>social.following.includes(s.player)||s.profileId&&social.profileFollowing.includes(s.profileId))
const playerLink=id=>`<a href="/collections/player/${id}">${id===social.me?'You':handle(id)}</a>`
function playerFollow(id,reposter=false){
 const on=social.following.includes(id)
 const text=on?(reposter?'Following reposter':'Following'):(reposter?'Follow reposter':'+ Follow player')
 return `<button type="button" class="${reposter?'reposterFollow':'playerFollow'}" data-player="${id}" aria-label="${on?'Unfollow':'Follow'} ${reposter?'reposter ':''}${esc(handle(id))}" aria-pressed="${on}">${text}</button>`
}
function attribution(v){
 if(cleanHome&&source!=='following')return ''
 const rows=sharesFor(v)
 const share=rows.find(s=>s.player===player)||mine(v)||viaFriend(v)||rows[0]
 if(!share)return ''
 const self=share.player===social.me
 return `<div class="via repostAttribution"><div class="repostCredit">${icon('reposts')}<div class="repostBy">${self?'You reposted':`Reposted by ${share.profileId?'<a href="/profile/'+esc(share.profileId)+'">'+esc(share.username?'@'+share.username:'Member profile')+'</a>':playerLink(share.player)}`}${rows.length>1?` <span class="repostOthers" title="${rows.length} total reposts">+ ${rows.length-1} more</span>`:''}</div></div></div>`
}
// Keep provisional interactions separate from the authoritative timeline.
const pendingEngagement=new Map()
const engagementKey=(v,name)=>name+':'+videoKey(v)
function confirmedEngagement(v,name){
 if(name==='repost')return {on:!!mine(v),count:sharesFor(v).length}
 return {on:sets[name].has(v.id),count:social.totals?.[videoKey(v)]?.[name]??0}
}
function displayedEngagement(v,name){
 const state=confirmedEngagement(v,name),pending=pendingEngagement.get(engagementKey(v,name))
 return pending?{on:pending.desired,count:Math.max(0,state.count+Number(pending.desired)-Number(state.on)),pending:true}:state
}
function repostButton(v){
 const {on,count:n,pending}=displayedEngagement(v,'repost'),disabled=!!v.mine||!!window.memberToken()&&(!social.me||cleanHome&&postLoadState!=='ready')
 const label=v.mine?'Reposts (your post)':on?'Undo repost':'Repost publicly'
 return `<button type="button" class="engagementAction" aria-label="${label}" title="${v.mine?'You cannot repost your own post':on?'Undo repost':window.AEMPY_AUDIENCE==='adult'?'Repost publicly to your profile':'Repost publicly'}" data-repost="${v.id}" aria-pressed="${on}" aria-busy="${!!pending}"${disabled?' disabled':''}>${engagementIcon('reposts')}${counter(n)}</button>`
}
// Each response is a full snapshot, so serialize reads and writes to avoid
// an older response overwriting a more recent reaction on a different post.
let timelineTail=Promise.resolve()
function timeline(action='read',id,value,signal){
 const run=()=>timelineRequest(action,id,value,signal)
 const result=timelineTail.then(run)
 timelineTail=result.catch(()=>{})
 return result
}
async function timelineRequest(action,id,value,signal){
 if(session()?.user?.id!==member)throw Error('Your account changed. Refresh to continue.')

 const response=await fetch('/timeline',{method:'POST',headers:window.memberToken()?memberHeaders():{'Content-Type':'application/json'},body:JSON.stringify({action,id,value,...(action==='repost'&&value===true&&window.AEMPY_AUDIENCE==='adult'?{publishProfile:true}:{})}),signal:signal||(action==='read'?readTimeout():AbortSignal.timeout(15000)),keepalive:action!=='read'})
 if(response.status===401&&['liked','videos','repost'].includes(action)){window.signInToParticipate();return false}
 if(!response.ok)throw Error(response.status===401?'Open Account to refresh your sign-in.':'Unable to update reposts. Try again shortly.')
 const nextSocial=await response.json();if(session()?.user?.id!==member)throw Error('Your account changed. Refresh to continue.');if(action==='follow')window.aempyConnectionsChanged?.();social={...nextSocial,profileFollowing:Array.isArray(nextSocial.profileFollowing)?nextSocial.profileFollowing:action==='read'?[]:social.profileFollowing||[]}
 if(action==='liked'||action==='videos'){
  localReactions[action].delete(id)
  try{localStorage.setItem(storageKey(action),JSON.stringify([...localReactions[action]]))}catch{}
 }
 sets.liked=new Set(localReactions.liked)
 sets.videos=new Set(localReactions.videos)
 for(const [key,row] of Object.entries(social.totals||{})){
  if(row.myLike)sets.liked.add(key.slice(0,11))
  if(row.mySave)sets.videos.add(key.slice(0,11))
 }
 for(const b of document.querySelectorAll('[data-toggle="following"]')){const on=isFollowed(find(b.dataset.id));b.setAttribute('aria-pressed',String(on));b.textContent=on?'Following':b.closest('.channelActions')?'Follow':'+ Follow'}
 byVideo.clear()
 for(const share of social.shares){
  if(!byVideo.has(share.key))byVideo.set(share.key,[])
  byVideo.get(share.key).push(share)
 }
 rememberRankHints()
 return true
}
function remember(key,value){
 const values=sets[key]
 values.delete(value)
 values.add(value)
 if(values.size>100)values.delete(values.values().next().value)
 try{localStorage.setItem(storageKey(key),JSON.stringify([...values]))}catch{}
}
function rank(items){
 const now=Date.now(),likeAffinity=cleanHome&&member&&window.aempyLikeAffinity?window.aempyLikeAffinity(videos(),rankTotals()):()=>0
 const gameScores=new Map(),typeScores=new Map()
 const add=(map,key,n)=>map.set(key,(map.get(key)||0)+n)
 const norm=v=>v.game.toLowerCase().trim()
 for(const v of videos()){
  const weight=(v.mine?5:0)+(mine(v)?5:0)+(!cleanHome&&sets.liked.has(v.id)?3:0)+(sets.videos.has(v.id)?3:0)+(sets.watched.has(v.id)?1:0)
  add(gameScores,norm(v),weight)
  add(typeScores,v.category,weight)
 }
 const score=v=>{
  const shares=sharesFor(v)
  const recent=shares[0]?.time||0
  const totals=rankTotals()?.[videoKey(v)]
  const likes=cleanHome&&window.aempyLikeQuality?window.aempyLikeQuality(totals,loaded?counts.get(v.id):undefined,v.article):null
  const age=Math.max(0,(now-v.created)/86400000)
  const engagement=likes?Math.min(14,(likes.lifetime+2*Math.log2(1+3*shares.length+0.5*(totals?.videos||0)))/(1+age/14)+likes.recent)+2/(1+age/7):Math.min(8,2*Math.log2(1+(totals?.liked||0)+3*shares.length+0.5*(totals?.videos||0)))
  return engagement+likeAffinity(v)+(interestSignals&&window.aempyInterestScore?window.aempyInterestScore(v,interestSignals):0)+ (isFollowed(v)||sets.following.has(v.sourceChannel)?12:0)+(viaFriend(v)?14:0)
   +(sets.interests.has(v.game)?12:0)+(sets.interests.has(v.category)?7:0)
   +Math.min(8,gameScores.get(norm(v))||0)+Math.min(4,(typeScores.get(v.category)||0)/2)
   +(sets.watched.has(v.id)?-5:0)+(v.mine?2:0)
   +(recent?3/(1+Math.max(0,Date.now()-recent)/86400000):0)
 }
 const scores=new Map(items.map(v=>[v.id,score(v)]))
 return items.sort((a,b)=>scores.get(b.id)-scores.get(a.id))
}
function socialHeading(){
 const bar=$('socialBar')
 if(!bar)return
 bar.hidden=!!channel||!!game
 if(player)bar.innerHTML=(player===social.me?'Your public reposts':playerFollow(player))+' <a class="repostDiscoveryLink" href="/collections/player/'+esc(player)+'">Public collection →</a>'
 else if(source==='reposts')bar.innerHTML=social.me?`<a href="/collections/player/${social.me}">Your public collection ↗</a>`:'Your reposts'
 else bar.innerHTML=''
}

let subscriptions=null,studio=false
function followerText(n){
 return n.toLocaleString()+' follower'+(n===1?'':'s')
}
function badge(name,profileId){
 if(profileId)return ''
 const row=subscriptions?.get(name)
 const show=(location.pathname==='/'||!!watchId)&&row?.visible
 return `<span class="subscriberBadge" data-count-for="${esc(name)}">${show?followerText(row.count):''}</span>`
}
function renderAbout(profile){
 const about=$('channelAbout')
 if(!about)return
 about.replaceChildren()
 const details=$('channelAboutDetails')
 if(details)details.hidden=!profile||!profile.bio&&!profile.location&&!profile.links?.length
 if(!profile)return
 for(const field of ['bio','location']){
  if(!profile[field])continue
  const line=document.createElement('div')
  line.className=field
  line.textContent=profile[field]
  if(field==='location')line.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.3 7-12a7 7 0 1 0-14 0c0 5.7 7 12 7 12zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/></svg>')
  about.append(line)
 }
 for(const href of profile.links||[]){
  const link=document.createElement('a')
  let url;try{url=new URL(href);if(!/^https?:$/.test(url.protocol)||url.username||url.password)continue}catch{continue}
  link.href=url.href
  link.textContent=url.hostname
  link.insertAdjacentHTML('afterbegin',icon('link'))
  link.target='_blank'
  link.rel='noopener noreferrer nofollow ugc'
  about.append(link)
 }
}
function editProfile(draft={}){
 show(`<form id="channelEditor">
  <h2>Edit channel profile</h2>
  <p>Only checked details appear on your channel. Leave any field blank to remove it.</p>
  <label>Bio<textarea name="bio" rows="4" maxlength="500"></textarea></label>
  <label><input type="checkbox" name="showBio">Show bio</label>
  <label>Location<input name="location" maxlength="100" placeholder="City or country"></label>
  <label><input type="checkbox" name="showLocation">Show location</label>
  <label>Links · Up to five, one per line<textarea name="links" rows="3" placeholder="https://example.com"></textarea></label>
  <label><input type="checkbox" name="showLinks">Show links</label>
  <div role="alert"></div><button class="primary">Save profile</button>
 </form>`)
 const form=$('channelEditor'),fields=form.elements
 fields.bio.value=draft.bio||''
 fields.location.value=draft.location||''
 fields.links.value=(draft.links||[]).join('\n')
 for(const key of ['showBio','showLocation','showLinks'])fields[key].checked=!!draft[key]
 form.onsubmit=async event=>{
  event.stopPropagation()
  event.preventDefault()
  const error=form.querySelector('[role=alert]')
  const links=fields.links.value.split('\n').map(s=>s.trim()).filter(Boolean)
  if(links.length>5||links.some(link=>{
   try{
    const url=new URL(link)
    return !/^https?:\/\//i.test(link)||url.username||url.password||link.length>500||url.href.length>500
   }catch{return true}
  })){
   error.textContent='Enter up to five valid http:// or https:// links, each under 501 characters.'
   return
  }
  const value={bio:fields.bio.value,location:fields.location.value,links,
   showBio:fields.showBio.checked,showLocation:fields.showLocation.checked,showLinks:fields.showLinks.checked}
  const button=form.querySelector('button')
  button.disabled=true
  error.textContent=''
  const saving=queue.then(()=>syncSubscriptions('profile',channel,value))
  queue=saving.catch(()=>{})
  try{
   await saving
   if(form.isConnected)panel.close()
  }catch{
   error.textContent='Could not save your profile. Check your sign-in and try again.'
   button.disabled=false
  }
 }
}
function settings(){
 const area=$('subscriberSettings')
 if(!area||!subscriptions)return
 const row=subscriptions.get(channel)||{count:0,editable:studio}
 $('channelCount').replaceChildren();if(Number.isSafeInteger(row.count)&&row.count>=0){const num=document.createElement('strong');num.textContent=row.count.toLocaleString();$('channelCount').append(num,' Aempy follower'+(row.count===1?'':'s'))}
 renderAbout(row.profile)
 area.replaceChildren()
 if(row.editable){
  const edit=document.createElement('button')
  edit.textContent='Edit profile'
  edit.onclick=()=>editProfile(row.draft)
  area.append(edit)
  const label=document.createElement('label')
  const input=document.createElement('input')
  input.type='checkbox'
  input.checked=!!row.visible
  input.onchange=()=>saveSubscription('visibility',channel,input.checked)
  label.append(input,'Show follower count on Home')
  area.append(label)
 }
 if(studio){
  const assign=document.createElement('button')
  assign.textContent=row.manager?'Change channel manager':'Assign channel manager'
  assign.onclick=()=>{
   const value=prompt('Verified creator’s Aempy account ID. Leave blank to revoke. Changing the manager clears profile details and hides the count on Home.',row.manager||'')
   if(value!==null&&value.trim()!==(row.manager||''))saveSubscription('manager',channel,value.trim())
  }
  area.append(assign)
 }
 const management=$('channelManagement')
 if(management)management.hidden=!area.childElementCount
}
async function syncSubscriptions(action='read',name,value){
 const headers=memberHeaders()
 let legacy=[]
 try{
  if(!localStorage.getItem(storageKey('follow-migrated')))legacy=[...sets.following]
 }catch{}
 const r=await fetch('/subscriptions',{method:'POST',headers,body:JSON.stringify({action,name,value,legacy,profileChannel:channel}),...(action==='read'?{signal:readTimeout()}: {})})
 if(!r.ok)throw Error()
 const data=await r.json()
 if(action==='follow'||action==='followMany'||legacy.length&&window.memberToken())window.aempyConnectionsChanged?.()
 studio=data.studio
 subscriptions=new Map(data.channels.map(row=>[row.channel,row]))
 sets.following=new Set(data.channels.filter(row=>row.following).map(row=>row.channel))
 try{
  localStorage.setItem(storageKey('following'),JSON.stringify([...sets.following]))
  localStorage.setItem(storageKey('follow-migrated'),'1')
 }catch{}
 document.querySelectorAll('[data-toggle="following"]').forEach(button=>{
  const on=isFollowed(find(button.dataset.id))
  button.setAttribute('aria-pressed',String(on))
  button.textContent=on?'Following':button.closest('.channelActions')?'Follow':'+ Follow'
 })
 document.querySelectorAll('[data-follow-source]').forEach(b=>{const on=sets.following.has(b.dataset.followSource);b.setAttribute('aria-pressed',String(on));b.textContent=on?'Following':'Follow'})
 document.querySelectorAll('[data-count-for]').forEach(el=>{
  const row=subscriptions.get(el.dataset.countFor)
  el.textContent=(location.pathname==='/'||!!watchId)&&row?.visible?followerText(row.count):''
 })
 settings()
 if(!watchId){
  if((!cleanHome||!homeBootstrapping)&&(source==='following'||!cleanHome&&action==='read'&&source==='all'&&!channel&&!game&&!document.querySelector('.threadBody')))render()
  else if(!cleanHome)updatePeople()
 }
}
let queue=Promise.resolve()
function saveSubscription(action,name,value){
 queue=queue.then(()=>syncSubscriptions(action,name,value)).catch(()=>{
  settings()
  if(action!=='read')alert('Could not save this change. Check your connection or account permissions and try again.')
 })
}
window.addEventListener('storage',e=>{if((e.key==='sb-fyiygeejsylbthfcddgi-auth-token'||e.key===null)&&session()?.user?.id!==member){location.reload()}})
window.addEventListener('pageshow',e=>{if(e.persisted){if(session()?.user?.id!==member){location.reload();return}if(cleanHome){checkHomeUpdates(true);return}saveSubscription('read');loadInterestPreferences();timeline().then(()=>{if(!watchId)render()}).catch(()=>{})}})

function profile(items){
 const box=$('profile')
 const first=items.find(p=>p.channel===channel)||items[0]
 if(!first){
  if(!fetching&&$('sourceTopCount'))$('sourceTopCount').textContent=postLoadState==='ready'?'0 posts':''
  box.innerHTML='<div class="channelEmpty">'+(fetching?'Loading source…':'This source has no posts available on Aempy.')+'</div>'
  delete box.dataset.key
  return
 }
 const sourceOnly=first.channel!==channel,sourceIdentity=sourceOnly?{channel,title:channel}:first
 const latest=[...items].sort((a,b)=>b.created-a.created)[0]
 const count=items.length.toLocaleString()+' '+(items.length===1?'post':'posts')
 // The hydrated list is age-filtered by the same server as the first paint.
 if($('sourceTopCount')&&(!fetching||!$('sourceTopCount').textContent))$('sourceTopCount').textContent=count
 const topName=document.querySelector('.sourceTopIdentity strong');if(topName)topName.textContent=channelLabel(sourceIdentity)
 const key=JSON.stringify([first.id,items.length,latest.id,first.channelLabel,first.channelAvatar,first.profileId,channel])
 if(box.dataset.key===key){settings();return}
 box.dataset.key=key
 box.innerHTML=`<div class="channelProfileCard"><div class="channelAccent" aria-hidden="true"></div>
 <div class="identity">${avatar(sourceIdentity)}<div class="channelActions"><details id="sourceMore" class="sourceMore"><summary class="sourceIconButton" aria-label="More profile actions"><svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></summary><div class="sourceMoreMenu"><button type="button" id="shareChannel">${icon('link')} Share profile</button><button type="button" id="copyChannel">${icon('link')} Copy profile link</button></div></details><a class="sourceIconButton" id="sourceLatestComments" href="${esc(postPath(latest)+'?comments='+encodeURIComponent(latest.id))}" aria-label="Comments on latest post" title="Comments on latest post"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-8 8c-1.5 0-2.9-.4-4.1-1.1L3 20l1.6-4.6A8 8 0 1 1 20 11.5Z"/></svg></a>${sourceOnly?'<button class="follow" data-follow-source="'+esc(channel)+'" aria-pressed="'+sets.following.has(channel)+'">'+(sets.following.has(channel)?'Following':'Follow')+'</button>':follow(first).replace('>+ Follow<','>Follow<')}</div>
 <div class="channelName"><h1>${esc(channelLabel(sourceIdentity))}</h1><small class="channelEyebrow">${!sourceOnly&&first.profileId?"Creator profile":"YouTube source profile"}</small>${!sourceOnly&&first.profileId?'<a class="publicIdentityLink" href="/profile/'+esc(first.profileId)+'">About this account →</a>':''}
 <div id="channelAboutDetails" hidden><div id="channelAbout"></div></div><div class="channelStats"><span id="channelCount" title="Followers on Aempy"></span></div><div id="sourceShareStatus" role="status"></div></div></div>
 <details id="channelManagement" hidden><summary>Source settings</summary><div id="subscriberSettings"></div></details></div>`
 settings()
 const closeMenu=()=>{const menu=$('sourceMore');if(menu?.open){menu.open=false;menu.querySelector('summary').focus({preventScroll:true})}}
 const shareUrl=()=>location.origin+homePath
 const copy=async()=>{closeMenu();const url=shareUrl();try{await navigator.clipboard.writeText(url);$('sourceShareStatus').textContent='Profile link copied.'}catch{const status=$('sourceShareStatus');status.replaceChildren();const input=document.createElement('input');input.value=url;input.readOnly=true;input.setAttribute('aria-label','Profile link');status.append(input);input.select()}}
 const shareProfile=async()=>{closeMenu();try{if(navigator.share){await navigator.share({title:document.title,url:shareUrl()});return}}catch(e){if(e?.name==='AbortError')return}await copy()}
 $('copyChannel').onclick=copy
 $('shareChannel').onclick=shareProfile
 if($('sourceTopShare'))$('sourceTopShare').onclick=shareProfile

}
const videos=()=>[...posts,...[...picks.slice(1),picks[0]].filter(v=>v&&!posts.some(p=>p.id===v.id))]
const find=id=>videos().find(v=>v.id===id)
const channelLabel=v=>v.username?'@'+v.username:v.channelLabel||v.channel
const avatar=v=>v.channelAvatar?'<span class="avatar"><img src="'+esc(v.channelAvatar)+'" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%"></span>':'<span class="avatar" style="--h:'+((v.channel.charCodeAt(0)*17+v.channel.length*53)%360)+'">'+esc(channelLabel(v).split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase())+'</span>'
const isFollowed=v=>!!v&&(!!v.profileId&&social.profileFollowing?.includes(v.profileId)||sets.following.has(v.channel))
function follow(v){
 if(v.profileId&&(v.mine||window.AEMPY_AUDIENCE==='teen'))return ''
 const on=isFollowed(v)
 return '<button class="follow" data-toggle="following" data-id="'+v.id+'" aria-pressed="'+on+'">'+(on?'Following':'+ Follow')+'</button>'
}
function person(v,extra=false){
 return '<div class="person"><a href="'+creatorUrl(v)+'">'+avatar(v)+'<div><strong>'+esc(channelLabel(v))+'</strong>'+badge(v.channel,v.profileId)+'</div></a>'+(extra?follow(v):'')+'</div>'
}
function thumbnail(v){
 return `<a class="thumb" href="${postPath(v)}" aria-label="Play ${esc(v.title)}"><img loading="lazy" src="${v.art||'https://i.ytimg.com/vi/'+v.id+'/hqdefault.jpg'}" alt=""><span class="aempyPlayMark" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M7.5 5.3a1.4 1.4 0 0 1 2.1-1.2l11.3 6.7a1.4 1.4 0 0 1 0 2.4L9.6 19.9a1.4 1.4 0 0 1-2.1-1.2z"/></svg></span><em>${v.category}</em></a>`
}
function author(v){return ` <div class="author"><a href="${creatorUrl(v)}">${avatar(v)}<div><strong>${esc(channelLabel(v))}</strong>${badge(v.channel,v.profileId)}<small>${esc(v.game)}${v.art?' · Aempy pick':''}${v.flags?' · Reports: '+v.flags:''}</small></div></a>${follow(v)}</div>`}
const videoKey=v=>v.art?v.id:v.id+'-'+v.created
let boosts={active:[],plans:{},enabled:false}
const rotation=Math.random()
const boostReady=fetch('/boosts',{signal:readTimeout()}).then(async r=>{if(r.ok)boosts=await r.json()}).catch(()=>{})
const boostRequest=async fields=>{
 const response=await fetch('/boosts',{method:'POST',headers:memberHeaders(),body:JSON.stringify(fields)})
 const result=await response.json()
 if(!response.ok)throw Error(result?.error||'Please try again.')
 return result
}
async function sponsorPost(v){
 await boostReady
 const offers=Object.entries(boosts.plans)
 show(`<h2>Boost this post</h2><p>${esc(v.title)} · ${esc(channelLabel(v))}</p>
 <p>Anyone can sponsor a post on For you. The original channel keeps credit. Your promotion is labeled Sponsored.</p>
 <div id="boostOffers">${offers.map(([n,cents])=>`<button data-pack="${n}" aria-pressed="false"><strong>${Number(n).toLocaleString()} impressions</strong><small>$${(10*cents/n).toFixed(2)} per 1,000</small><b>$${cents/100}</b></button>`).join('')}</div>
 <p>One impression counts when at least half the post is visible for two seconds. Each browser counts once per campaign per UTC day. Delivery depends on traffic. Impressions never expire and don’t guarantee video plays. Removed posts stop receiving impressions.</p>
 <button id="buyBoost" class="primary" disabled></button><small id="boostStatus" role="status"></small>`)
 const buy=$('buyBoost'),status=$('boostStatus')
 if(!offers.length){buy.textContent='Pricing unavailable';return}
 let quantity
 const buttons=[...$('boostOffers').querySelectorAll('button')]
 for(const button of buttons)button.onclick=()=>{
  quantity=button.dataset.pack
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
  buy.textContent=boosts.enabled?'Checkout · $'+boosts.plans[quantity]/100+' USD':'Checkout unavailable'
  buy.disabled=!boosts.enabled
 }
 buttons[0].click()
 buy.onclick=async()=>{
  for(const b of [...buttons,buy])b.disabled=true
  try{
   const result=await boostRequest({id:v.id,key:videoKey(v),quantity,amount:boosts.plans[quantity]})
   location.assign(result.url)
  }catch(e){status.textContent=e.message;for(const b of [...buttons,buy])b.disabled=false}
 }
}
let stopMeasuring=()=>{}
function measurePromotion(c){
 stopMeasuring()
 const card=document.querySelector('[data-sponsored]')
 if(!card||!c)return
 let timer,visible=false
 function check(){
  clearTimeout(timer)
  if(visible&&!document.hidden&&!panel.open)timer=setTimeout(()=>{
   if(!card.isConnected||document.hidden||panel.open)return
   stopMeasuring()
   boosts.active=boosts.active.filter(a=>a.campaign!==c.campaign)
   boostRequest({action:'impression',...c}).catch(()=>{})
  },2000)
 }
 const observer=new IntersectionObserver(([entry])=>{visible=entry.intersectionRatio>=.5;check()},{threshold:[.5]})
 observer.observe(card)
 const dialogs=new MutationObserver(check)
 dialogs.observe(panel,{attributes:true,attributeFilter:['open']})
 document.addEventListener('visibilitychange',check)
 stopMeasuring=()=>{
  clearTimeout(timer)
  observer.disconnect()
  dialogs.disconnect()
  document.removeEventListener('visibilitychange',check)
 }
}
function promote(items){
 const eligible=boosts.active.filter(c=>items.some(v=>videoKey(v)===c.key&&!v.reported&&!v.mine))
 const pick=eligible[Math.floor(rotation*eligible.length)]
 if(!pick)return
 const index=items.findIndex(v=>videoKey(v)===pick.key)
 items.splice(Math.min(index,2),0,...items.splice(index,1))
 return pick
}

function reactionButton(v,name){
 const like=name==='liked',{on,count,pending}=displayedEngagement(v,name)
 const text=like?'Like':'Save',label=on?(like?'Unlike':'Remove from saves'):text
 return `<button type="button" class="engagementAction" data-toggle="${name}" data-id="${v.id}" aria-pressed="${on}" aria-busy="${!!pending}" aria-label="${label}" title="${label}" ${social.me||!window.memberToken()?'':'disabled'}>${engagementIcon(like?'liked':'saved')}${counter(count)}</button>`
}
// Patch the icon and count in place; preserve playback, comment state, focus
// and hit targets. Also refresh any not-yet-mounted discussion templates.
function paintEngagement(v,name){
 const selector=name==='repost'?`[data-repost="${CSS.escape(v.id)}"]`:`[data-toggle="${name}"][data-id="${CSS.escape(v.id)}"]`
 const t=document.createElement('template')
 t.innerHTML=name==='repost'?repostButton(v):reactionButton(v,name)
 const next=t.content.firstElementChild
 function paint(root){
  for(const button of root.querySelectorAll(selector)){
   for(const attr of ['aria-pressed','aria-busy','aria-label','title'])button.setAttribute(attr,next.getAttribute(attr))
   button.disabled=next.disabled
   const counter=button.querySelector('.actionCount'),newCounter=next.querySelector('.actionCount')
   if(counter&&newCounter){counter.textContent=newCounter.textContent;counter.title=newCounter.title}
   else if(counter)counter.remove()
   else if(newCounter)button.append(newCounter.cloneNode(true))
  }
 }
 paint(document)
 for(const template of document.querySelectorAll('template[data-engagement-controls]'))paint(template.content)
}
let engagementNoticeTimer
function engagementNotice(message){
 let note=$('engagementNotice')
 if(!note){note=document.createElement('div');note.id='engagementNotice';note.className='engagementNotice';note.setAttribute('role','status');document.body.append(note)}
 note.textContent=message;note.hidden=false
 clearTimeout(engagementNoticeTimer);engagementNoticeTimer=setTimeout(()=>{note.hidden=true},3500)
}
async function toggleEngagement(v,name){
 if(!v||!social.me||name==='repost'&&(v.mine||cleanHome&&member&&postLoadState!=='ready'))return
 const key=engagementKey(v,name)
 const existing=pendingEngagement.get(key)
 if(existing){existing.desired=!existing.desired;paintEngagement(v,name);return}
 const pending={desired:!confirmedEngagement(v,name).on}
 pendingEngagement.set(key,pending)
 paintEngagement(v,name)
 try{
  // Coalesce rapid taps while a write is in flight; after it completes,
  // send only the newest desired value if it differs from confirmation.
  while(pending.desired!==confirmedEngagement(v,name).on){
   const desired=pending.desired
   if(!await timeline(name,v.id,desired))break
   if(confirmedEngagement(v,name).on!==desired)throw Error('Could not confirm the update.')
   paintEngagement(v,name)
  }
 }catch{
  engagementNotice('Could not update. Please try again.')
 }finally{
  pendingEngagement.delete(key)
  paintEngagement(v,name)
  if(name==='repost'&&$('watchRepostDiscovery'))$('watchRepostDiscovery').innerHTML=watchRepostBadge(v)
  if(!watchId&&(name==='repost'&&(player||source==='reposts')||source===name||source==='saved'&&name==='videos')&&!document.querySelector('.threadBody'))render()
 }
}
function engagementReactions(v){return reactionButton(v,'liked')+repostButton(v)+reactionButton(v,'videos')}
function engagementThread(v){
 return `<div class="homeCommentArea"><div class="discussion" data-thread="${v.id}" data-preview="true" data-engagement="true"><template data-engagement-controls>${engagementReactions(v)}${cleanHome?actions(v,'home'):''}</template></div></div>`
}
function actions(v,compact=false){
 const boost=`<button data-boost="${v.id}" aria-label="Boost post">${icon('boost')}Boost</button>`
 const report=`<a class="reportPostLink" href="/report/${v.id}">${icon('report')}Report</a>`
 const share=`<button data-link="${v.id}" aria-label="Share post">${icon('link')}Share</button>`
 const collection=`<a class="addCollectionLink" rel="nofollow" href="/collections/manage?post=${encodeURIComponent(v.id)}&amp;key=${encodeURIComponent(videoKey(v))}">Add to collection</a>`
 const menu=items=>`<details class="postMore homeActionMenu"><summary aria-label="More post actions"><span aria-hidden="true">⋮</span></summary><div class="postMoreMenu">${items}</div></details>`
 if(compact==='watch')return `<div class="watchActionRow"><button type="button" class="engagementAction watchCommentAction" data-open-comments="${v.id}" aria-label="View comments" title="View comments" aria-expanded="false" aria-controls="postComments">${icon('comment')}<span class="threadMetric" hidden></span></button>${engagementReactions(v)}${menu(collection+share+boost+report)}</div>`
 return menu((compact==='home'||channel?'':follow(v))+(compact==='home'?'':collection)+share+boost+report)
}
function postPath(v){return (v.article?'/articles/':'/watch/')+v.id}
function externalLinkUrl(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.hostname.includes('.')?u:null}catch{return null}
}
function outboundPostLinks(v){
 return [v.externalUrl,v.relatedUrl].map((value,i)=>{const u=externalLinkUrl(value);if(!u)return '';const host=u.hostname.replace(/^www\./,'');return `<a class="postExternalLink" href="${esc(u.href)}" target="_blank" rel="ugc nofollow noopener" referrerpolicy="strict-origin-when-cross-origin"><span><small>${i===0?(host==='x.com'?'Original post on X':'Original source'):'Related website'}</small><strong>${esc(host)}</strong></span><span aria-hidden="true"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg></span></a>`}).join('')
}
function articlePreview(v){
 const u=externalLinkUrl(v.externalUrl)
 if(u)return `<a class="storyCard linkStoryCard" href="${postPath(v)}"><strong>${u.hostname==='x.com'?'X POST':'LINK'} · ${esc(u.hostname.replace(/^www\./,''))}</strong><span>${esc((v.description||'').slice(0,240))}</span><b>View post &amp; discussion →</b></a>`
 return `<a class="storyCard" href="${postPath(v)}">
 <strong>ARTICLE · ${v.minutes} MIN READ</strong>
 <span>${esc(v.description.slice(0,240))}</span><b>Read article →</b></a>`
}
function writeArticle(v){
 if(!v){location.assign('/create?type=article');return}
 if(!window.memberToken()){
  location.assign('/account?returnTo='+encodeURIComponent(location.pathname))
  return
 }
 show(`<h2>${v.externalUrl?'Edit link post':'Edit article'}</h2>
 <form id="writeForm">
 <label>Title<input name="title" required maxlength="150" placeholder="Give your article a title"></label>
 <label>Game<input name="game" required maxlength="65" placeholder="Game title"></label>
 <label>${v.externalUrl?'Your commentary':'Article'}<textarea name="description" required rows="10" maxlength="20000" placeholder="Share your guide, review or story…"></textarea></label>
 <label>Short description (optional)<textarea name="summary" rows="2" maxlength="200" placeholder="Search preview"></textarea></label>
 <label>Tags (optional)<input name="tags" maxlength="600" placeholder="Comma-separated tags"></label>${v.externalUrl?'<label>Original content link<input type="url" name="externalUrl" required maxlength="2048"></label><label><input type="checkbox" name="rightsConfirmed" required> I confirm this link and commentary are authorized and safe.</label>':''}<label>Related website (optional)<input name="relatedUrl" type="url" maxlength="2048" placeholder="https://…"></label>
 <small>Public on Aempy · Posting as ${esc(v?.channel||(social.me?handle(social.me):'your player account'))}</small>
 <div role="alert"></div><button class="primary">${v?'Save changes':'Publish article'}</button></form>`)
 const form=$('writeForm')
 if(v){for(const key of ['title','game','description','summary','relatedUrl'])form.elements[key].value=v[key]||'';form.elements.tags.value=(v.tags||[]).join(', ');if(v.externalUrl)form.elements.externalUrl.value=v.externalUrl}
 form.elements.title.focus()
 form.onsubmit=async e=>{
  e.preventDefault()
  e.stopPropagation()
  const button=form.querySelector('button')
  button.disabled=true
  try{
   const body={...Object.fromEntries(new FormData(form)),action:v?'editArticle':'article',id:v?.id,...(v.externalUrl?{rightsConfirmed:form.elements.rightsConfirmed.checked}:{})}
   const response=await fetch('/videos',{method:'POST',headers:memberHeaders(),body:JSON.stringify(body)})
   const result=await response.json()
   if(!response.ok)throw Error(result.message)
   if(v){location.reload();return}
   posts=result
   panel.close()
   reset()
   $('status').textContent='Article published.'
   $('status').scrollIntoView({block:'center'})
  }catch(err){
   form.querySelector('[role=alert]').textContent=err.message||'Could not publish. Please try again.'
   button.disabled=false
  }
 }
}
const HOME_BATCH=16,HOME_CHECK_MS=60000
let homeInitialising=cleanHome,homeBootstrapping=cleanHome,homeFastPaint=false,homePageLimit=HOME_BATCH,homeOrder=[],homeShown=0,homePaid=null,homeFreshKeys=new Set(),pendingHomeUpdates=[],homeChecking=false,homeRefreshing=false,homeLastCheck=0,homeGeneration=0,homeReady=false
const homeFilterMatches=row=>source==='mine'?!!member&&row.mine===true:source==='following'?sets.following.has(row.channel)||sets.following.has(row.sourceChannel)||social.profileFollowing?.includes(row.profileId)||byVideo.get(row.key)?.some(s=>social.following.includes(s.player)||s.profileId&&social.profileFollowing.includes(s.profileId)):source==='all'||source==='trending'
function updateHomeIndicator(){
 if(!cleanHome)return
 const button=$('homeNewPosts'),refresh=$('homeRefresh')
 const count=pendingHomeUpdates.filter(homeFilterMatches).length
 button.hidden=!count||homeRefreshing||!!$('videoSearch').value.trim()||!homeTabs.has(source)
 button.textContent=count===1?'↑ 1 new post':'↑ '+count+' new posts'
 refresh.disabled=homeRefreshing||!homeReady;refresh.setAttribute('aria-busy',String(homeRefreshing))
}
function homeEnd(){
 if(!cleanHome)return
 const more=$('homeMore'),end=$('homeEnd')
 more.hidden=homeShown>=homeOrder.length
 end.hidden=homeOrder.length===0||homeShown<homeOrder.length||!homeReady||postLoadState!=='ready'
 end.textContent='You’re caught up.'
}
// Appending preserves existing video elements, comments, and sponsor measurements.
function appendHomePage(){
 if(!cleanHome||!homeReady||homeRefreshing||homeShown>=homeOrder.length||document.hidden)return
 const next=homeOrder.slice(homeShown,homeShown+HOME_BATCH)
 $('videos').insertAdjacentHTML('beforeend',next.map(v=>item(v,homePaid?.key===videoKey(v))).join(''))
 homeShown+=next.length
 homePageLimit=Math.max(homePageLimit,homeShown)
 homeEnd();window.mountThreads();refreshPlayback()
}
async function checkHomeUpdates(force=false){
 if(!cleanHome||!homeReady||homeRefreshing||homeChecking||document.hidden||!homeTabs.has(source)||!force&&Date.now()-homeLastCheck<HOME_CHECK_MS)return
 homeChecking=true;homeLastCheck=Date.now()
 const generation=homeGeneration,checkedMine=source==='mine'&&!!member
 try{
  const response=await fetch('/videos?updates=1'+(checkedMine?'&mine=1':''),{headers:memberHeaders(),cache:'no-store',signal:AbortSignal.timeout(12000)})
  if(!response.ok||generation!==homeGeneration||homeRefreshing)return
  const {entries}=await response.json()
  if(generation!==homeGeneration||!Array.isArray(entries)||entries.some(r=>typeof r?.key!=='string'||typeof r.id!=='string'||typeof r.channel!=='string'))return
  const currentKeys=new Set(entries.map(r=>r.key)),known=new Set(videos().map(videoKey))
  pendingHomeUpdates=entries.filter(r=>!known.has(r.key))
  // A successful authoritative check also removes posts that were deleted,
  // hidden, or no longer age-eligible. Never wait for a user refresh for that.
  const removed=videos().filter(v=>!currentKeys.has(videoKey(v)))
  if(removed.length){
   posts=posts.filter(v=>currentKeys.has(videoKey(v)));picks=picks.filter(v=>currentKeys.has(videoKey(v)))
   homeOrder=homeOrder.filter(v=>currentKeys.has(videoKey(v)))
   const cards=[...$('videos').querySelectorAll('[data-home-key]')]
   for(const card of cards)if(!currentKeys.has(card.dataset.homeKey)){if(card.hasAttribute('data-sponsored'))stopMeasuring();card.remove()}
   homeShown=$('videos').querySelectorAll('[data-home-key]').length
   if(!homeShown)render()
   else {homeEnd();window.mountThreads();refreshPlayback()}
  }
  updateHomeIndicator()
 }catch{/* Keep the last successful snapshot and do not show invented counts. */}
 finally{homeChecking=false;if(source==='mine'&&member&&!checkedMine&&!homeRefreshing)checkHomeUpdates(true)}
}
async function refreshHome(){
 if(!cleanHome||homeRefreshing||!homeReady)return
 const feedback=$('homePullStatus')
 if(document.querySelector('dialog[open],.threadBody,.postMore[open]')){feedback.hidden=false;feedback.textContent='Close the current panel to refresh.';setTimeout(()=>{if(!homeRefreshing&&!feedback.dataset.pulling)feedback.hidden=true},2200);return}
 homeRefreshing=true;homeGeneration++;updateHomeIndicator()
 feedback.hidden=false;feedback.textContent='Refreshing…'
 const known=new Set(videos().map(videoKey))
 try{
  // Full refresh revalidates age and moderation for curated and community posts.
  const main=fetch('/videos?catalog=1',{headers:memberHeaders(),cache:'no-store',signal:AbortSignal.timeout(15000)})
  const engagement=fetch('/viewers',{cache:'no-store',signal:AbortSignal.timeout(5000)}).then(async response=>{if(response.ok){const data=await response.json();for(const [id,n] of Object.entries(data))if(typeof n==='number')counts.set(id,n);loaded=true}}).catch(()=>{})
  const reactions=timeline('read',undefined,undefined,AbortSignal.timeout(5000)).catch(()=>{})
  const campaigns=fetch('/boosts',{cache:'no-store',signal:AbortSignal.timeout(5000)}).then(async response=>{if(response.ok)boosts=await response.json()}).catch(()=>{})
  const r=await main
  if(!r.ok)throw Error()
  const incoming=await r.json()
  await Promise.all([engagement,reactions,campaigns])
  if(!Array.isArray(incoming)||incoming.some(v=>typeof v?.id!=='string'||typeof v.title!=='string'||typeof v.channel!=='string'||!Number.isFinite(v.created)))throw Error()
  const unique=[...new Map(incoming.map(v=>[v.id,v])).values()]
  picks=unique.filter(v=>v.art);posts=unique.filter(v=>!v.art)
  homeFreshKeys=new Set(unique.filter(v=>!known.has(videoKey(v))).map(videoKey))
  pendingHomeUpdates=[];postLoadState='ready';homePageLimit=HOME_BATCH
  $('status').textContent='';$('videoSearch').value=''
  render();window.scrollTo(0,0)
  feedback.textContent=homeFreshKeys.size?'Feed updated':'You’re up to date'
  homeLastCheck=Date.now()
 }catch{feedback.textContent='Could not refresh. Try again.'}
 finally{
  homeRefreshing=false;updateHomeIndicator();homeEnd()
  setTimeout(()=>{if(!homeRefreshing&&!feedback.dataset.pulling)feedback.hidden=true},1800)
 }
}
// Search all eligible posts, not only the selected feed tab. Keep the
// lightweight result list separate from playback, ranking and paid placements.
let homeSearchLimit=6
function homeSearchNormalize(value){return String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()}
function renderHomeSearch(updateUrl=false){
 if(!cleanHome||!$('homeSearchResults'))return
 const input=$('videoSearch'),raw=input.value.trim(),q=homeSearchNormalize(raw),terms=q.split(/\s+/).filter(Boolean)
 const status=$('homeSearchStatus'),people=$('homeSearchCreators'),results=$('homeSearchPosts'),more=$('homeSearchMore')
 $('clearHomeSearch').hidden=!raw
 if(updateUrl&&window.aempyHomeSearch?.isOpen()){const url=new URL(location.href);raw?url.searchParams.set('q',raw):url.searchParams.delete('q');history.replaceState(history.state,'',url.pathname+url.search)}
 people.replaceChildren();results.replaceChildren();more.hidden=true
 if(!q){status.textContent=raw?'Enter a title, creator or game.':'Find posts, creators or game-related content.';return}
 if(postLoadState==='loading'){status.textContent='Searching posts…';return}
 const rows=[...new Map(videos().map(v=>[v.id,v])).values()]
 const matches=fields=>fields.some(f=>f.includes(q))||terms.every(t=>fields.some(f=>f.includes(t)))
 const score=fields=>fields.some(f=>f===q)?4:fields.some(f=>f.startsWith(q))?3:fields.some(f=>f.includes(q))?2:1
 const primary=v=>[v.title,v.game,v.channel,v.username,channelLabel(v)].map(homeSearchNormalize)
 const ranked=rows.map(v=>({v,fields:primary(v),all:[...primary(v),v.category,v.description,...(Array.isArray(v.tags)?v.tags:[])].map(homeSearchNormalize)})).filter(({all})=>matches(all)).sort((a,b)=>score(b.fields)-score(a.fields)||score(b.all)-score(a.all)||Number(b.v.created)-Number(a.v.created))
 const creators=[...new Map(rows.filter(v=>matches([v.channel,v.username,channelLabel(v)].map(homeSearchNormalize))).map(v=>[creatorUrl(v),v])).values()].sort((a,b)=>score([b.channel,b.username,channelLabel(b)].map(homeSearchNormalize))-score([a.channel,a.username,channelLabel(a)].map(homeSearchNormalize))).slice(0,5)
 if(creators.length)people.innerHTML='<h2>Creators</h2>'+creators.map(v=>'<a class="homeSearchCreator" href="'+esc(creatorUrl(v))+'"><span class="homeSearchCreatorText"><strong>'+esc(channelLabel(v))+'</strong><small>View profile</small></span></a>').join('')
 if(ranked.length)results.innerHTML='<h2>Posts</h2>'+ranked.slice(0,homeSearchLimit).map(({v})=>{
  const kind=v.externalUrl?'Link':v.article?'Article':v.short?'Short':'Video'
  return '<a class="homeSearchPost" href="'+esc(postPath(v))+'"><span class="homeSearchPostText"><strong>'+esc(v.title)+'</strong><small>'+esc([channelLabel(v),kind,v.game].filter(Boolean).join(' · '))+'</small></span></a>'
 }).join('')
 status.textContent=ranked.length?ranked.length+' matching '+(ranked.length===1?'post':'posts')+(postLoadState==='unavailable'?' · Live posts unavailable':''):creators.length?'Matching creators':postLoadState==='unavailable'?'Live posts unavailable. Try again shortly.':'No matching posts or creators.'
 more.hidden=ranked.length<=homeSearchLimit;more.textContent=homeSearchLimit===6?'See all '+ranked.length+' posts':'Show more posts · '+Math.min(homeSearchLimit,ranked.length)+' of '+ranked.length
}
function setupCleanHome(){
 if(!cleanHome)return
 const header=document.querySelector('header'),nav=header.querySelector('nav')
 $('homeRefresh').onclick=refreshHome
 $('homeNewPosts').onclick=refreshHome
 $('videos').insertAdjacentHTML('afterend','<button id="homeMore" type="button" hidden>Load more posts</button><p id="homeEnd" hidden>You’re caught up.</p>')
 $('homeMore').onclick=appendHomePage
 if(typeof IntersectionObserver!=='undefined')new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))appendHomePage()},{rootMargin:'800px 0px'}).observe($('homeMore'))
 const search=header.querySelector('.search'),lookup=document.querySelector('.homeLookup')
 const menu=header.querySelector('.menu');menu.setAttribute('aria-expanded','false')
 menu.onclick=()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open))}
 const input=$('videoSearch')
 if(new URLSearchParams(location.search).get('search')==='1')input.value=(new URLSearchParams(location.search).get('q')||'').slice(0,160)
 const surface=window.mountContextSearch?.({panel:lookup,input,label:'Search Home',onOpen:()=>{const query=new URLSearchParams(location.search);if(query.get('search')==='1')input.value=(query.get('q')||'').slice(0,160);homeSearchLimit=6;renderHomeSearch()},onClose:()=>{input.value='';homeSearchLimit=6;renderHomeSearch();const url=new URL(location.href);if(url.searchParams.get('search')==='1'&&!history.state?.aempyContextSearch){url.searchParams.delete('q');history.replaceState(history.state,'',url.pathname+url.search)}}})
 search.onclick=()=>surface?.toggle(search)
 $('clearHomeSearch').onclick=()=>{input.value='';homeSearchLimit=6;renderHomeSearch(true);input.focus({preventScroll:true})}
 $('homeSearchMore').onclick=()=>{homeSearchLimit+=24;renderHomeSearch()}
 input.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Enter'&&input.value.trim()){e.preventDefault();homeSearchLimit=24;renderHomeSearch()}else if(e.key==='ArrowDown'){const first=$('homeSearchResults').querySelector('a');if(first){e.preventDefault();first.focus()}}})
 input.addEventListener('compositionend',()=>{homeSearchLimit=6;renderHomeSearch(true)})
 window.aempyHomeSearch=surface;surface?.openFromUrl()
 window.dispatchEvent(new Event('aempy-mobile-nav'))
}

setupCleanHome()
const aiKindLabels={anime:'Anime',show:'Shows',film:'Films',clip:'Clips'}
const aiUseLabels={generated:'AI-generated',assisted:'AI-assisted'}
function aiDisclosure(v){return (v.ai?`<div class="aiPostDisclosure"><strong>${esc(aiUseLabels[v.ai.aiUse]||'AI entertainment')} · ${esc(aiKindLabels[v.ai.type]||'Entertainment')}</strong><span>Creator disclosed AI use · YouTube source: ${esc(v.ai.sourceChannel)}</span>${v.ai.seriesId?`<a href="/series/${esc(v.ai.seriesId)}">${esc(v.ai.seriesTitle)} · Episode ${esc(v.ai.episode)} →</a>`:''}</div>`:v.sourceChannel?'<p class="aiPostDisclosure">YouTube source: '+esc(v.sourceChannel)+'</p>':'')+(v.sourceTitle?'<p class="aiPostDisclosure">Original video title: '+esc(v.sourceTitle)+'</p>':'')}
function aiBadge(v){return v.ai?`<span class="aiBadge">${esc(aiUseLabels[v.ai.aiUse]||'AI entertainment')}</span>`:''}
function channelItem(v){
 const identity=v.profileId?`<a class="channelPostCreator" href="${creatorUrl(v)}" aria-label="${esc(creatorLinkLabel(v))}">${avatar(v)}<span>${esc(v.channelLabel||channelLabel(v))}${v.username&&v.channelLabel?' <small>@'+esc(v.username)+'</small>':''}</span></a>`:''
 const meta=`<div class="channelClipMeta">${identity}<a class="title" href="${postPath(v)}" title="${esc(v.title)}">${esc(v.title)}</a>
 ${actions(v,'support')}
 <div class="channelPostFacts">${aiBadge(v)}${v.short?'<span class="channelType">Short</span>':''}${audience(v,!!v.article,true)}</div></div>`
 return `<div class="clip channelClip${v.article?' channelArticle':''}">
 ${v.article?meta+articlePreview(v):`<div class="media" id="slot-${v.id}">${thumbnail(v)}</div>`+meta}
 ${engagementThread(v)}</div>`
}
function homeCreator(v){
 const href=creatorUrl(v),name=v.channelLabel||(v.username?'@'+v.username:v.channel)
 const showHandle=v.username&&name!=='@'+v.username
 return `<div class="homeCreatorHeader">${attribution(v)}<div class="homeCreatorRow">
 <a class="homeAvatarLink" href="${href}" aria-label="${esc(creatorLinkLabel(v))}">${avatar({...v,channelLabel:name,username:undefined})}</a>
 <div class="homeChannelIdentity"><a class="homeChannelLink" href="${href}" title="${esc(name)}">${esc(name)}</a>${showHandle?'<a class="homeCreatorHandle" href="'+href+'">@'+esc(v.username)+'</a>':''}${aiBadge(v)}${v.flags?'<span class="reportTag">Reports: '+v.flags+'</span>':''}</div>
 </div></div>`
}
function homePostMeta(v){
 const date=new Date(v.created)
 return `<div class="homePostMeta"><div class="homeMetaGrid">
 <a class="title homePostTitle" href="${postPath(v)}" title="${esc(v.title)}">${esc(v.title)}</a>
 <div class="audience homePostFacts">${v.article?'':viewCount(v,true)}<time datetime="${date.toISOString()}" title="Posted on Aempy · ${esc(date.toLocaleString())}">${postAge(date)}</time></div>
 </div>${source==='mine'&&v.mine?'<div class="homeMineManage"><span>'+ (v.profileId||v.article||v.ai?'On your profile':'Shared from this browser')+'</span><a href="'+postPath(v)+'">Manage post →</a></div>':''}</div>`
}
function gameItem(v){
 const creator=creatorUrl(v)
 const meta=`<div class="gameClipMeta"><a href="${creator}" aria-label="${esc(creatorLinkLabel(v))}">${avatar(v)}</a><div class="gameClipText"><a class="title" href="${postPath(v)}" title="${esc(v.title)}">${esc(v.title)}</a><div class="gameClipByline"><a href="${creator}">${esc(channelLabel(v))}</a>${v.article?'<small>'+(v.externalUrl?'Link':'Article')+'</small>':v.short?'<small>Short</small>':''}${audience(v,!!v.article,true)}</div></div>${actions(v,'support')}</div>`
 const media=v.article?articlePreview(v):`<div class="media${v.short?' portrait':''}">${thumbnail(v)}</div>`
 return `<div class="clip gameClip${v.article?' gameArticle':''}">${media}${meta}${engagementThread(v)}</div>`
}
function item(v,paid){
 if(channel)return channelItem(v)
 const sponsored=paid?'<div class="sponsorLabel">Sponsored</div>':''
 const media=v.article?articlePreview(v):`<div class="media${v.short?' portrait':''}" id="slot-${v.id}">${thumbnail(v)}</div>`
 if(cleanHome){
  const meta=homePostMeta(v)
  return `<div data-home-key="${esc(videoKey(v))}" class="clip homeClip${v.article?' homeArticle':''}" ${paid?'data-sponsored':''}>${sponsored}${homeCreator(v)}${media}${meta}${engagementThread(v)}</div>`
 }
 return `<div class="clip" ${paid?'data-sponsored':''}>${sponsored}${attribution(v)}
 ${author(v)}<a class="title" href="${postPath(v)}">${esc(v.title)}</a>
 ${audience(v,v.article||!channel&&!game)}${media}
 <div class="tools legacyPostTools">${v.article||channel||game?"":viewCount(v)}${actions(v)}</div>${engagementThread(v)}</div>`
}
function setupFeedPlayback(){
 if(location.pathname!=='/'||player)return ()=>{}
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 const positions=new Map()
 let current,pending,timer,animation
 function stop(){
  clearTimeout(timer)
  pending=null
  if(!current)return
  const {slot,frame,controller,id,timeout}=current
  current=null
  clearTimeout(timeout)
  const time=controller?.getCurrentTime?.()
  if(time>0)positions.set(id,Math.floor(time))
  controller?.destroy()
  frame.remove()
  slot.querySelector('.thumb').hidden=false
 }
 function start(slot){
  const id=slot.id.slice(5)
  const frame=document.createElement('iframe')
  frame.title=find(id).title
  frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen'
  frame.allowFullscreen=true
  frame.className='feedPlayer'
  frame.src='https://www.youtube-nocookie.com/embed/'+id+'?'+new URLSearchParams({
   enablejsapi:1,playsinline:1,mute:1,rel:0,origin:location.origin,start:positions.get(id)||0
  })
  slot.append(frame)
  const active=current={slot,frame,id}
  function fallback(){
   if(active!==current)return
   clearTimeout(active.timeout)
   active.controller?.destroy()
   active.controller=null
   frame.remove()
   slot.querySelector('.thumb').hidden=false
  }
  active.timeout=setTimeout(fallback,12000)
  track(frame,id,{
   onReady({target}){
    if(!frame.isConnected)return
    active.controller=target
    target.mute()
    target.playVideo()
   },
   onError:fallback,onAutoplayBlocked:fallback,
   onStateChange({data}){
    if(!frame.isConnected||data!==1)return
    clearTimeout(active.timeout)
    frame.classList.add('playing')
    slot.querySelector('.thumb').hidden=true
   }
  })
 }
 function update(){
  animation=0
  if(document.fullscreenElement)return
  if(document.hidden||motion.matches||navigator.connection?.saveData||document.querySelector('dialog[open]'))return stop()
  let best=null,distance=Infinity
  for(const slot of $('videos').querySelectorAll('.clip .media')){
   const r=slot.getBoundingClientRect()
   const headerBottom=document.querySelector('header').getBoundingClientRect().bottom
   const bottomNav=document.querySelector('.homeBottomNav')
   const bottom=bottomNav&&getComputedStyle(bottomNav).display!=='none'?bottomNav.getBoundingClientRect().top:innerHeight
   const visible=Math.min(bottom,r.bottom)-Math.max(headerBottom,r.top)
   if(!r.height||visible<0.55*Math.min(bottom-headerBottom,r.height))continue
   const score=Math.abs(r.top+r.height/2-(headerBottom+bottom)/2)+Math.abs(r.left+r.width/2-innerWidth/2)*0.1
   if(score<distance){distance=score;best=slot}
  }
  if(best&&(best===current?.slot||best===pending))return
  stop()
  if(best){
   pending=best
   timer=setTimeout(()=>{
    pending=null
    if(best.isConnected&&!document.hidden&&!document.querySelector('dialog[open]'))start(best)
   },300)
  }
 }
 function schedule(){if(!animation)animation=requestAnimationFrame(update)}
 addEventListener('scroll',schedule,{passive:true})
 addEventListener('resize',schedule)
 addEventListener('pagehide',stop)
 addEventListener('pageshow',schedule)
 addEventListener('aempy-account-drawer',schedule)
 addEventListener('aempy-search-screen',schedule)
 document.addEventListener('visibilitychange',()=>document.hidden?stop():schedule())
 document.addEventListener('fullscreenchange',schedule)
 motion.addEventListener('change',schedule)
 new MutationObserver(schedule).observe(document.querySelector('dialog'),{attributes:true,attributeFilter:['open']})
 new ResizeObserver(schedule).observe($('videos'))
 return schedule
}
const refreshPlayback=setupFeedPlayback()
function renderGameHub(){
 const query=$('videoSearch').value.trim().toLowerCase()
 const items=videos().filter(matchesGame)
 const kinds=[['All','All posts'],['Videos','Videos'],['Shorts','Shorts'],[showHub?'Reviews':'Guides',showHub?'Reviews':'Guides'],['Articles','Articles'],['Links','Links']]
 $('categories').innerHTML=kinds.map(([key,label])=>'<button type="button" data-type="'+key+'" aria-pressed="'+(selected===key)+'">'+label+'</button>').join('')
 const match=v=>selected==='All'||selected==='Videos'&&!v.article&&!v.short||selected==='Shorts'&&v.short||selected==='Guides'&&v.category==='Guides'||selected==='Reviews'&&v.category==='Reviews'||selected==='Articles'&&v.article&&!v.externalUrl||selected==='Links'&&!!v.externalUrl
 const filtered=items.filter(v=>match(v)&&[v.title,v.channel,channelLabel(v),v.category,v.game,v.description||'',...(v.tags||[])].join(' ').toLowerCase().includes(query))
 const safe=n=>Number.isFinite(n)&&n>0?n:0
 const scores=new Map(filtered.map(v=>{
  const totals=social.totals?.[videoKey(v)],shares=new Set(sharesFor(v).filter(r=>r.id===v.id).map(r=>r.player)).size
  return [v.id,3*safe(totals?.liked)+4*safe(totals?.videos)+5*shares+2*Math.log1p(safe(counts.get(v.id)))]
 }))
 if(gamePostOrder==='new')filtered.sort((a,b)=>b.created-a.created||a.id.localeCompare(b.id))
 else filtered.sort((a,b)=>Number(!b.art)-Number(!a.art)||
  (loaded||social.totals?scores.get(b.id)-scores.get(a.id):(gameSeedRank.get(a.id)??Number.MAX_SAFE_INTEGER)-(gameSeedRank.get(b.id)??Number.MAX_SAFE_INTEGER))||
  b.created-a.created||a.id.localeCompare(b.id))
 $('heading').textContent=gamePostOrder==='new'?'Recent posts':'Most popular posts'
 const count=$('gamePostCount')
 if(count&&(gameFresh||gameLoadFailed)){count.textContent=gameFresh&&items.length?items.length+' '+(items.length===1?'post':'posts')+' on Aempy':'';count.hidden=!count.textContent}
 $('gameResultCount').textContent=(query||selected!=='All')&&filtered.length?filtered.length+' '+(filtered.length===1?'post':'posts'):''
 const columns=document.querySelector('.gameHubColumns'),empty=!items.length,wasEmpty=columns.classList.contains('noGamePosts')
 columns.classList.toggle('noGamePosts',empty)
 document.querySelector('.gamePostsHeading').hidden=empty
 $('gameSearchEmpty').hidden=!empty
 // Only transition on real title-content changes, not on zero search matches
 // or periodic rerenders. Respect an explicitly toggled About in between.
 if(empty!==wasEmpty){const about=$('gameAbout');if(about)about.open=empty}
 $('videos').className='gamePostGrid'
 if(filtered.length)$('videos').innerHTML=filtered.slice(0,gameLimit).map(gameItem).join('')
 else if(items.length)$('videos').innerHTML='<div class="gameEmpty"><div class="gameEmptyIcon" aria-hidden="true">⌕</div><h3>No matching posts</h3><p>Try another search.</p><button type="button" class="gameReset" data-reset-game>Show all posts</button></div>'
 else $('videos').replaceChildren()
 $('gameShowMore').hidden=filtered.length<=gameLimit
 for(const img of $('videos').querySelectorAll('.thumb img')){const fallback=()=>img.hidden=true;img.addEventListener('error',fallback,{once:true});if(img.complete&&!img.naturalWidth)fallback()}
 window.mountThreads()
}
function render(){
 if(cleanHome&&window.aempyHomeSearch?.isOpen())renderHomeSearch()
 if(cleanHome&&homeInitialising){
  // During first-load ranking, only update selected navigation. The neutral
  // loading shell stays in place until every initial data source settles.
  $('sections').querySelectorAll('[data-section]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.section===source)))
  const loadingText=$('homeLoadingText');if(loadingText)loadingText.textContent='Loading '+(labels[source]||'feed')+'…'
  return
 }
 if(game){renderGameHub();return}
 const q=cleanHome?'':$('videoSearch').value.trim().toLowerCase()
 const items=videos().filter(v=>game?matchesGame(v):!channel||v.channel===channel||v.sourceChannel===channel)
 if(channel)profile(items)
 socialHeading()
 $('heading').textContent=player?handle(player)+' · Reposts':game?(source==='all'?'All posts':labels[source]):channel?'Posts':labels[source]
 $('sections').innerHTML=Object.entries(labels).filter(([k])=>cleanHome?homeTabs.has(k):k!=='trending').map(([k,label])=>'<button data-section="'+k+'" aria-pressed="'+(!channel&&!player&&k===source)+'">'+(cleanHome?'':icon(k))+label+'</button>').join('')
 if(cleanHome){
  const scope=$('homeScope');scope.hidden=homeTabs.has(source);scope.textContent=scope.hidden?'':labels[source]
 }else updatePeople()
 if(!cleanHome)$('layouts').innerHTML=['list','grid'].map(k=>'<button data-layout="'+k+'" aria-label="'+k+' view" aria-pressed="'+(layout===k)+'">'+icon(k)+'</button>').join('')
 if(channel)$('categories').innerHTML=[['All','Posts'],['Media','Media'],['Articles','Articles'],['Links','Links']].map(([type,label])=>'<button data-type="'+type+'" aria-pressed="'+(selected===type)+'">'+label+'</button>').join('')
 else if(!cleanHome)$('categories').innerHTML=['All',...(channel||game?new Set(items.map(v=>v.category)):['Articles','Links',...topics])].map(t=>'<button aria-pressed="'+(t===selected)+'" data-type="'+t+'">'+t+'</button>').join('')
 const matchesType=v=>cleanHome||selected==='All'||(channel?(selected==='Media'&&!v.article||selected==='Videos'&&!v.article&&!v.short||selected==='Shorts'&&v.short||selected==='Articles'&&v.article&&!v.externalUrl||selected==='Links'&&!!v.externalUrl):selected===v.category)
 const filtered=items.filter(v=>(!player||sharesFor(v).some(s=>s.player===player))&&[v.game,v.channel,channelLabel(v),v.title].join(' ').toLowerCase().includes(q)&&matchesType(v)&&({all:true,trending:true,community:!v.art,mine:!!v.mine&&(!cleanHome||!!member),saved:sets.videos.has(v.id),liked:sets.liked.has(v.id),reposts:!!mine(v),following:isFollowed(v)||sets.following.has(v.sourceChannel)||!!viaFriend(v)})[source])
 if(player||source==='reposts'){
  const when=v=>sharesFor(v).find(s=>s.player===(player||social.me))?.time||0
  filtered.sort((a,b)=>when(b)-when(a))
 }else if(channel)filtered.sort((a,b)=>b.created-a.created)
 else if(!game&&!channel&&source==='all'){
  rank(filtered)
  if(cleanHome&&!q&&window.aempyExploreFeed){const explored=window.aempyExploreFeed(filtered,{totals:rankTotals(),counts,viewsAvailable:loaded});filtered.splice(0,filtered.length,...explored)}
 }
 else if(cleanHome&&source==='mine')filtered.sort((a,b)=>b.created-a.created)
 let trend=null
 if(cleanHome&&source==='trending'){
  trend=window.aempyRankTrending?window.aempyRankTrending(filtered,{counts,totals:social.totals,shares:byVideo,viewsAvailable:loaded,reactionsAvailable:!!social.totals}):{items:[...filtered].sort((a,b)=>b.created-a.created),available:false,hasActivity:false,complete:false}
  filtered.splice(0,filtered.length,...trend.items)
 }
 if(cleanHome){
  const note=$('homeFeedNote')
  note.textContent=source==='trending'?(!trendReady?'Loading engagement…':!trend.available?'Engagement data unavailable. Showing newest posts.':!trend.hasActivity?(trend.complete?'No recorded engagement yet. Showing newest posts.':'No activity in available metrics. Showing newest posts.'):trend.complete?'':'Some engagement metrics unavailable.'):source==='mine'?'Your account-owned posts and videos shared from this browser.':''
  note.hidden=!note.textContent
  note.removeAttribute('title')
 }
 if(cleanHome&&homeFreshKeys.size&&(source==='all'||source==='following')){
  filtered.sort((a,b)=>Number(homeFreshKeys.has(videoKey(b)))-Number(homeFreshKeys.has(videoKey(a)))||(homeFreshKeys.has(videoKey(a))&&homeFreshKeys.has(videoKey(b))?b.created-a.created:0))
 }
 const demoFeed=cleanHome&&source==='all'&&!q&&(window.AEMPY_SAMPLE_MODE||!items.length)
 if(demoFeed)filtered.splice(0)
 const paid=!demoFeed&&source==='all'&&!channel&&!player&&!game&&!q&&selected==='All'?promote(filtered):null
 $('videos').className=layout
 const ownEmpty=cleanHome&&source==='mine'?(!member?'<div class="homeMineEmpty"><h2>Your posts</h2><p>Sign in to see and manage the content you have published.</p><a class="homeMineAction" href="/account?returnTo=%2F%3Ffeed%3Dmine">Sign in</a></div>':postLoadState==='loading'?'<div class="homeMineEmpty"><h2>Loading your posts…</h2><p>Finding content associated with your account.</p></div>':postLoadState==='unavailable'?'<div class="homeMineEmpty"><h2>Posts unavailable</h2><p>We could not load your posts. Try again shortly.</p><a class="homeMineAction" href="/?feed=mine">Refresh</a></div>':q&&items.some(v=>v.mine)?'<div class="homeMineEmpty"><h2>No matching posts</h2><button class="homeMineAction" data-section="mine">Show all your posts</button></div>':window.AEMPY_AUDIENCE==='adult'?'<div class="homeMineEmpty"><h2>No posts yet</h2><p>Share a video, Short, article or link to start posting.</p><a class="homeMineAction" href="/create">Create your first post →</a></div>':'<div class="homeMineEmpty"><h2>No eligible posts</h2><p>Publishing is available to eligible adult accounts.</p><a class="homeMineAction" href="/account">Your account →</a></div>'):null
 if(cleanHome){
  // Returning from a comment checkout can target a post outside the first batch.
  const returned=new URLSearchParams(location.search).get('comments')
  const at=returned?filtered.findIndex(v=>v.id===returned):-1
  if(at>=homePageLimit)filtered.unshift(...filtered.splice(at,1))
  homeOrder=filtered;homePaid=paid;homeShown=Math.min(homePageLimit,filtered.length)
 }
 const visible=cleanHome?filtered.slice(0,homeShown):filtered
 $('videos').innerHTML=visible.map(v=>item(v,paid?.key===videoKey(v))).join('')||(demoFeed?window.AEMPY_SAMPLE_FEED:'')||ownEmpty||(channel?'<div class="empty">'+(fetching&&!items.length?'Loading posts…':items.length?'No matching posts.':'No posts yet.')+(items.length?'<button class="secondary" data-reset-channel>Show all posts</button>':'<a href="/">Browse Home</a>')+'</div>':'<div class="empty">'+(source==='reposts'||player?'No matching reposts yet.':source==='following'&&!sets.following.size&&!social.following.length?'Follow a channel to see its videos here.':'No matching posts yet.')+'<button class="primary" data-section="all">Browse all videos</button></div>')
 if(cleanHome){
  clearTimeout(window.aempyHomeLoadWatchdog)
  delete document.documentElement.dataset.homeLoading
  delete document.documentElement.dataset.homeLoadSlow
  homeEnd();updateHomeIndicator()
 }
 if(channel)channelSearch.update(items.filter(v=>[v.game,v.channel,channelLabel(v),v.title].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.created-a.created))
 measurePromotion(paid)
 window.mountThreads()
 refreshPlayback()
}
function reset(next='all'){
 if(cleanHome&&homeBootstrapping&&homeFastPaint&&next===source)return
 $('videoSearch').value=''
 source=next
 if(cleanHome){homePageLimit=HOME_BATCH;if(homeBootstrapping&&homeFastPaint){homeFastPaint=false;homeInitialising=true;document.documentElement.dataset.homeLoading='true'}if(next==='mine'&&homeReady)checkHomeUpdates(true)}
 if(cleanHome){const url=new URL(location.href);if(next==='all')url.searchParams.delete('feed');else url.searchParams.set('feed',next);history.replaceState({},'',url.pathname+url.search+url.hash)}
 selected='All'
 render()
}
// Horizontal touch navigation belongs only to Home. Keep the browser's
// vertical scroll, pinch zoom, edge navigation and embedded player gestures.
function setupHomeSwipe(){
 if(!cleanHome)return
 const surface=document.querySelector('.stream')
 const tabs=[...homeTabs]
 let gesture=null,suppressClickUntil=0
 const blocked=()=>document.fullscreenElement||document.querySelector('dialog[open],.threadBody,.postMore[open],header nav.open')||window.getSelection()?.type==='Range'
 const excluded='input,textarea,select,summary,iframe,video,audio,[contenteditable],.homeLookup,.discussion,.postMore,.homeMineAction'
 document.addEventListener('pointerdown',e=>{
  // A new touch or mouse click must never inherit an earlier swipe.
  suppressClickUntil=0
  if(gesture){gesture=null;return}
  if(e.pointerType!=='touch'||!e.isPrimary||!surface.contains(e.target)||!homeTabs.has(source)||blocked())return
  if(e.clientX<24||e.clientX>innerWidth-24||e.target.closest(excluded)||(e.target.closest('button')&&!e.target.closest('#sections')))return
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,source,vertical:false}
 },{passive:true,capture:true})
 document.addEventListener('pointermove',e=>{
  if(gesture?.id!==e.pointerId)return
  const x=Math.abs(e.clientX-gesture.x),y=Math.abs(e.clientY-gesture.y)
  if(y>18&&y>x)gesture.vertical=true
 },{passive:true,capture:true})
 document.addEventListener('pointercancel',e=>{if(gesture?.id===e.pointerId)gesture=null},{passive:true,capture:true})
 document.addEventListener('pointerup',e=>{
  if(gesture?.id!==e.pointerId)return
  const start=gesture;gesture=null
  if(start.vertical||source!==start.source||blocked())return
  const dx=e.clientX-start.x,dy=e.clientY-start.y
  if(Math.abs(dx)<Math.max(65,Math.min(100,innerWidth*.2))||Math.abs(dx)<Math.abs(dy)*1.6)return
  // A deliberate swipe starting on a link or feed button must not click it.
  suppressClickUntil=performance.now()+400
  const next=tabs[tabs.indexOf(source)+(dx<0?1:-1)]
  if(!next)return
  reset(next)
  window.scrollTo(0,0)
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('videos').animate([{opacity:.55,transform:'translateX('+(dx<0?16:-16)+'px)'},{opacity:1,transform:'translateX(0)'}],{duration:150,easing:'ease-out'})
 },{passive:true,capture:true})
 document.addEventListener('click',e=>{
  if(e.detail&&performance.now()<suppressClickUntil){e.preventDefault();e.stopImmediatePropagation();suppressClickUntil=0}
 },true)
}
setupHomeSwipe()
function setupHomePull(){
 if(!cleanHome)return
 const surface=document.querySelector('.stream'),feedback=$('homePullStatus')
 let pull=null
 const blocked=()=>document.fullscreenElement||document.querySelector('dialog[open],.threadBody,.postMore[open],header nav.open')||!!window.getSelection()?.toString()
 function clear(){pull=null;delete feedback.dataset.pulling;if(!homeRefreshing)feedback.hidden=true}
 document.addEventListener('touchstart',e=>{
  if(e.touches.length!==1){if(pull)clear();return}
  const t=e.touches[0]
  if(window.scrollY>2||homeRefreshing||!homeReady||!surface.contains(e.target)||blocked()||t.clientX<24||t.clientX>innerWidth-24||e.target.closest('input,textarea,select,summary,iframe,video,audio,[contenteditable],.discussion,.postMore,.homeLookup')||(e.target.closest('button')&&!e.target.closest('#sections')))return
  pull={x:t.clientX,y:t.clientY,dy:0,active:false}
 },{passive:true,capture:true})
 document.addEventListener('touchmove',e=>{
  if(!pull)return
  if(e.touches.length!==1||window.scrollY>3||blocked()){clear();return}
  const t=e.touches[0],dx=t.clientX-pull.x,dy=t.clientY-pull.y
  if(!pull.active&&(dy< -8||Math.abs(dx)>16&&Math.abs(dx)>dy)){clear();return}
  if(dy>12&&dy>Math.abs(dx)*1.6){
   if(e.cancelable)e.preventDefault()
   pull.active=true;pull.dy=dy;feedback.dataset.pulling='1';feedback.hidden=false
   feedback.textContent=dy>=85?'Release to refresh':'Pull down to refresh'
  }else if(pull.active){pull.dy=0;feedback.textContent='Pull down to refresh'}
 },{passive:false,capture:true})
 document.addEventListener('touchend',e=>{
  if(!pull)return
  const refresh=pull.active&&pull.dy>=85&&window.scrollY<=3
  if(pull.active&&e.cancelable)e.preventDefault()
  clear();if(refresh)refreshHome()
 },{passive:false,capture:true})
 document.addEventListener('touchcancel',()=>{if(pull)clear()},{passive:true,capture:true})
}
setupHomePull()
const formatField=short=>`<label>Video format<select name="format">
 <option value="wide">Video (16:9)</option>
 <option value="short" ${short?'selected':''}>Short (9:16)</option>
 </select></label>`
const detailFields=`<label>Description<textarea name="description" rows="4" maxlength="5000" placeholder="Tell viewers about this video…"></textarea></label>
 <label>Video tags<input name="tags" maxlength="600" placeholder="Gameplay, boss fight, tips"><small>Separate up to 12 tags with commas.</small></label>`

async function videoDetails(v){
 const box=$('videoDetails')
 let editable=v.mine
 let description=v.description||''
 let tags=v.tags||[]
 if(v.art){
  tags=[v.game,v.category]
  description=v.id==='E3Huy2cdih0'?'The first gameplay reveal for Elden Ring introduces the Lands Between.\n\nWatch for the shifts between horseback exploration, close combat and towering boss encounters.\n\nThe trailer also offers a look at how players can approach the same fight with different weapons and magic.':v.title+' · '+v.game+' by '+v.channel
  try{
   const response=await fetch('/videos?pick='+encodeURIComponent(v.id))
   if(response.ok){
    const details=await response.json()
    editable=details.editable
    description=details.description??description
    tags=details.tags??tags
   }
  }catch{}
 }
 function display(){
  box.replaceChildren()
  box.hidden=!description&&!tags.length&&!editable&&!v.relatedUrl
  if(box.hidden)return
  const details=document.createElement('details')
  details.className='watchDescriptionDisclosure'
  const summary=document.createElement('summary'),label=document.createElement('strong')
  label.textContent=description?'Description':tags.length?'Post details':'Video details'
  summary.append(label)
  const redundant=v.title+' · '+v.game+' by '+v.channel
  if(description&&description.trim()!==redundant&&description.trim()!==v.title){
   const snippet=document.createElement('span');snippet.className='videoDescriptionSnippet';snippet.textContent=description.replace(/\s+/g,' ').trim();summary.append(snippet)
  }
  const arrow=document.createElement('span');arrow.className='videoDescriptionArrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='›';summary.append(arrow)
  details.append(summary)
  const body=document.createElement('div');body.className='watchDescriptionBody'
  if(description){
   const text=document.createElement('div');text.className='videoText expanded';text.id='descriptionText';text.textContent=description;body.append(text)
  }
  if(tags.length){
   const list=document.createElement('div');list.className='videoTags'
   for(const tag of tags){const chip=document.createElement('span');chip.textContent='#'+tag;list.append(chip)}
   body.append(list)
  }
  if(v.relatedUrl){const template=document.createElement('template');template.innerHTML=outboundPostLinks(v);body.append(template.content)}
  if(editable){
   const edit=document.createElement('button');edit.type='button';edit.className='watchEditDetails';edit.textContent=description||tags.length?'Edit video details':'Add video details';edit.onclick=editor;body.append(edit)
  }
  details.append(body);box.append(details)
 }
 function editor(){
  box.innerHTML=`<form id="editDetails">${v.art?'':'<label>Title<input name="title" maxlength="150" required></label>'+formatField(v.short)}${detailFields}${v.art?'':'<label>Related website (optional)<input type="url" name="relatedUrl" maxlength="2048" placeholder="https://…"></label>'}<div class="actions"><button class="primary">Save changes</button><button type="button">Cancel</button></div><div role="status"></div></form>`
  const form=$('editDetails')
  if(!v.art){form.elements.title.value=v.title;form.elements.relatedUrl.value=v.relatedUrl||''}
  form.description.value=description
  form.tags.value=tags.join(', ')
  form.description.focus()
  form.querySelector('[type=button]').onclick=display
  form.onsubmit=async e=>{
   e.preventDefault()
   e.stopPropagation()
   const buttons=form.querySelectorAll('button')
   buttons.forEach(b=>b.disabled=true)
   try{
    const r=await fetch('/videos',{method:'POST',headers:memberHeaders(),body:JSON.stringify({id:v.id,action:v.art?'editPick':'edit',description:form.description.value,tags:form.tags.value,...(!v.art?{title:form.elements.title.value,short:form.elements.format.value==='short',relatedUrl:form.elements.relatedUrl.value}:{})})})
    const result=await r.json()
    if(!r.ok)throw Error(result.message)
    const saved=v.art?result:result.find(p=>p.id===v.id)
    description=saved.description
    tags=saved.tags
    if(!v.art){
     if(saved.title!==v.title){location.reload();return}
     v.short=saved.short;v.relatedUrl=saved.relatedUrl
     document.querySelector('.watchBody .media').classList.toggle('portrait',!!v.short)
    }
    display()
   }catch(err){
    form.querySelector('[role=status]').textContent=err.message||'Could not save changes.'
    buttons.forEach(b=>b.disabled=false)
   }
  }
 }
 display()
}

function share(){
 location.assign('/create?type=video'+(showHub?'&topic=entertainment&title='+encodeURIComponent(gameInfo.id):game?'&game='+encodeURIComponent(game[1]):''))
}
async function change(body,button){
 const message=$('message')
 button.disabled=true
 message.textContent='Saving…'
 try{
  const response=await fetch('/videos',{method:'POST',headers:memberHeaders(),body:JSON.stringify(body)})
  const result=await response.json()
  if(!response.ok)throw Error(result.message||'Could not save. Please try again.')
  if(watchId){
   if(body.action==='remove')location.replace('/')
   else{message.textContent='Report received.';button.remove()}
   return
  }
  posts=result
  if(message.isConnected)panel.close()
  reset()
  $('status').textContent={post:'Video published.',remove:'Video removed.',report:'Report received.'}[body.action]
  $('status').scrollIntoView({block:'center'})
 }catch(e){message.textContent=e.message}
 finally{button.disabled=false}
}
function watchRepostBadge(v){
 const context=window.AEMPY_REPOST_DISCOVERY
 const count=social.me?new Set(sharesFor(v).map(s=>s.player)).size:context?.count||0
 if(!count)return ''
 const href=context?.href||'/collections'
 return '<a class="repostDiscoveryLink" href="'+esc(href)+'">'+count+' '+(count===1?'public repost':'public reposts')+' · Explore '+esc(context?.name||'collections')+' →</a>'
}
function watch(v){
 const main=document.querySelector('main')
 window.setupPostNavigation()
 document.body.classList.add('cleanWatch')
 if(!v){
  const gate=main.querySelector('.seoWatch')
  if(gate?.querySelector('h1')?.textContent==='Age-restricted content'){main.replaceChildren(gate);return}
  main.innerHTML='<div class="empty">This post is unavailable. <a href="/">Return to Home</a></div>'
  return
 }
 document.title=v.article?v.title+' | Aempy':v.title+(v.title.toLowerCase().includes(v.game.toLowerCase())?'':' — '+v.game)+' | '+v.channel+' | Aempy'
 remember('opened',v.id)
 main.classList.toggle('articlePost',!!v.article)
 const relevance=o=>Number(o.channel===v.channel)*4+Number(o.game.toLowerCase()===v.game.toLowerCase())*2+Number(!!o.article===!!v.article&&!!o.short===!!v.short)
 const more=videos().filter(o=>o.id!==v.id).sort((a,b)=>relevance(b)-relevance(a))
 const manage=(v.art?'':v.canDelete?'<button id="remove">Remove post</button>':'')+'<a class="postSafetyLink" href="/help?'+new URLSearchParams({topic:'content',location:'https://www.aempy.com'+postPath(v)})+'#contact">Report or request removal</a>'
 const postActions=actions(v,'watch').replace('</div></details>',manage+'</div></details>')
 const channelHref=creatorUrl(v)
 const detailMarkup=`<div class="watchPrimary">
 <div class="watchBody">
 ${v.article?`<strong class="articleKicker">${v.externalUrl?'LINK POST':'ARTICLE · '+v.minutes+' MIN READ'}</strong>`:`<div class="media${v.short?' portrait':''}"><iframe src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`}
 <div class="watchMetaGrid">
 <h1>${esc(v.title)}</h1>
 <div class="watchMetaLine">${audience(v,v.article,true)}${v.mediaTitleId?`<a class="watchGame" href="/entertainment/title/${esc(v.mediaTitleId)}">${esc(v.game)}</a>`:`<span class="watchGame">${esc(v.game)}</span>`}</div>
 <div class="watchCreatorRow"><a class="watchAvatarLink" href="${channelHref}" aria-label="${esc(creatorLinkLabel(v))}">${avatar(v)}</a><div class="watchIdentity"><a class="watchChannelLink" href="${channelHref}">${esc(channelLabel(v))}</a>${badge(v.channel,v.profileId)}${v.username&&v.channelLabel?'<span class="publicIdentityLink">'+esc(v.channelLabel)+'</span>':''}</div>${follow(v)}</div>
 ${postActions}
 </div>
 <div class="watchTextArea">
 <div id="message" role="status"></div>
 <div id="watchRepostDiscovery">${watchRepostBadge(v)}</div>
 ${aiDisclosure(v)}
 ${v.article?`<div class="articleText">${esc(v.description)}</div>${outboundPostLinks(v)}${v.mine?'<button class="secondary" id="editArticle">'+(v.externalUrl?'Edit post':'Edit article')+'</button>':''}`:''}
 </div>
 </div>
 <div class="postComments" id="postComments" role="region" aria-label="Comments"><div class="discussion" data-thread="${v.id}" data-preview="watch"></div></div>
 ${v.article?'':'<div id="videoDetails" hidden></div>'}
 </div>
 <aside class="related" id="postRelated"><div class="relatedHead"><h2>Up next</h2><a href="/">Browse all →</a></div><div class="lookup" hidden><input type="search" placeholder="Search other posts" aria-label="Search other posts" id="videoSearch"></div><div id="nextVideos"></div><button class="showRelated" type="button" hidden>Show more posts</button></aside>`
 const ssr=main.querySelector('.seoWatch[data-ssr-id]')
 const publicComments=ssr?.dataset.ssrId===v.id?ssr.querySelector('.publicSearchComments'):null
 const oldMedia=ssr?.querySelector('.watchBody .media')
 if(ssr?.dataset.ssrId===v.id&&oldMedia&&!v.article&&oldMedia.classList.contains('portrait')===!!v.short){
  const template=document.createElement('template');template.innerHTML=detailMarkup
  const body=ssr.querySelector('.watchBody'),nextBody=template.content.querySelector('.watchBody')
  for(const child of [...body.children])if(child!==oldMedia)child.remove()
  for(const child of [...nextBody.children])if(!child.classList.contains('media'))body.append(child)
  for(const child of [...ssr.children])if(child!==body)child.remove()
  ssr.classList.remove('seoWatch');delete ssr.dataset.ssrId
  ssr.append(template.content.querySelector('.postComments'))
  ssr.append(template.content.querySelector('#videoDetails'))
  for(const child of [...main.children])if(child!==ssr)child.remove()
  main.append(template.content.querySelector('.related'))
 }else main.innerHTML=detailMarkup
 if(publicComments)main.querySelector('.watchPrimary')?.append(publicComments)
 document.documentElement.classList.remove('seoWatchPage')
 const searchPanel=window.mountPostSearch($('videoSearch').parentElement,{label:'Search other posts',emptyHint:'Find videos, Shorts and articles by title, creator or game.',resultPath:postPath})
 let limit=5
 const showMore=main.querySelector('.showRelated')
 function suggestions(){
  const q=$('videoSearch').value.toLowerCase().trim()
  const matches=more.filter(o=>[o.title,o.channel,o.game,o.externalUrl?'link':o.article?'article':o.short?'short':'video'].join(' ').toLowerCase().includes(q))
  $('nextVideos').innerHTML=matches.slice(0,limit).map(o=>`<div class="suggestion">${o.article?`<a class="relatedArticle" href="${postPath(o)}" aria-label="Read ${esc(o.title)}">${o.externalUrl?'LINK POST':'ARTICLE<br><small>'+o.minutes+' min read</small>'}</a>`:thumbnail(o)}<div class="suggestionMeta"><a class="suggestionAvatar" href="${creatorUrl(o)}" aria-label="${esc(creatorLinkLabel(o))}">${avatar(o)}</a><div class="suggestionText"><a href="${postPath(o)}"><strong>${esc(o.title)}</strong></a><a href="${creatorUrl(o)}">${esc(channelLabel(o))}</a>${audience(o,o.article)}</div></div></div>`).join('')||'<p class="relatedEmpty">No matching posts.</p>'
  showMore.hidden=matches.length<=limit
  searchPanel.update(matches)
 }
 $('videoSearch').oninput=()=>{limit=5;suggestions()}
 showMore.onclick=()=>{limit+=5;suggestions()}
 suggestions()
 const sessionId=new URLSearchParams(location.hash.slice(1)).get('session')
 if(sessionId?.startsWith('cs_')){
  $('message').textContent='Confirming your boost…'
  boostRequest({action:'progress',session:sessionId}).then(data=>{
   $('message').textContent=data?'Boost delivery: '+(data.total-data.remaining)+' of '+data.total+' impressions. Bookmark this private link to check progress.':'Awaiting payment confirmation. Refresh in a moment.'
  }).catch(()=>{$('message').textContent='Could not load campaign progress.'})
 }
 if(v.article){
  if($('editArticle'))$('editArticle').onclick=()=>writeArticle(v)
 }else{
  videoDetails(v)
  track(main.querySelector('iframe'),v.id)
 }
 window.openReturnedThread()
 for(const action of ['remove'])if($(action))$(action).onclick=e=>{
  if(confirm('Remove this post from Aempy?'))change({id:v.id,action},e.currentTarget)
 }
}
panel.addEventListener('close',()=>content.replaceChildren())
$('videoSearch').oninput=e=>{if(cleanHome){if(!e.isComposing){homeSearchLimit=6;renderHomeSearch(true)}return}if(game)gameLimit=18;render()}
document.addEventListener('keydown',e=>{const menu=$('sourceMore');if(e.key==='Escape'&&menu?.open){e.preventDefault();menu.open=false;menu.querySelector('summary').focus({preventScroll:true})}})
document.addEventListener('click',async e=>{
 const more=$('sourceMore');if(more?.open&&!more.contains(e.target))more.open=false
 if(cleanHome||watchId||channel||game){document.querySelectorAll('.postMore[open]').forEach(d=>{if(!d.contains(e.target))d.open=false});const header=document.querySelector('header'),nav=header.querySelector('nav');if(!header.contains(e.target)){nav.classList.remove('open');header.querySelector('.menu').setAttribute('aria-expanded','false')}}
 const btn=e.target.closest('button')
 if(!btn)return
 const d=btn.dataset
 if((cleanHome||watchId||channel||game)&&btn.closest('.postMore'))btn.closest('.postMore').open=false
 if((d.repost||d.toggle==='liked'||d.toggle==='videos')&&!window.memberToken())return window.signInToParticipate()
 if(btn.classList.contains('share')){share()}
 if(d.openComments){const box=document.getElementById('postComments');const toggle=box?.querySelector('.threadToggle');if(toggle){toggle.click();box.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}return}
 if(d.boost){sponsorPost(find(d.boost));return}
 if(d.repost){toggleEngagement(find(d.repost),'repost');return}
 if(d.player){
  const on=btn.getAttribute('aria-pressed')==='true'
  btn.disabled=true
  try{await timeline('follow',d.player,!on);if(!watchId)render()}
  catch(error){alert(error.message)}
  finally{btn.disabled=false}
  return
 }
 if(d.section&&(channel||player)){location.href='/?feed='+d.section;return}
 if(d.section){reset(d.section);window.scrollTo(0,0);if(cleanHome)[...$('sections').querySelectorAll('[data-section]')].find(button=>button.dataset.section===d.section)?.focus({preventScroll:true})}
 if(d.layout){layout=d.layout;render()}
 if(d.resetGame!==undefined){gameLimit=18;reset();return}
 if(d.resetChannel!==undefined){reset();return}
 if(d.type){selected=d.type;if(game)gameLimit=18;render();if(channel||game)document.querySelector('#categories [aria-pressed=true]')?.focus({preventScroll:true})}
 if(d.link){
  const url=location.origin+postPath(find(d.link))
  try{
   await navigator.clipboard.writeText(url)
   btn.textContent='Copied!'
   setTimeout(()=>btn.innerHTML=icon('link')+'Share',1800)
  }catch{window.prompt('Copy video link',url)}
 }
 if(d.followSource){saveSubscription('follow',d.followSource,!sets.following.has(d.followSource));return}
 if(d.toggle==='following'){
  const v=find(d.id);if(!v)return
  if(v.profileId){
   if(!window.memberToken()||window.AEMPY_AUDIENCE!=='adult')return window.signInToParticipate()
   btn.disabled=true
   try{
    const r=await fetch('/profiles/social',{method:'POST',headers:memberHeaders(),body:JSON.stringify({profile:v.profileId,value:!isFollowed(v)}),cache:'no-store'})
    const result=await r.json();if(!r.ok)throw Error(result.error||'Could not update follow.');window.aempyConnectionsChanged?.()
    await timeline();await syncSubscriptions('read')
    for(const b of document.querySelectorAll('[data-toggle="following"]')){const on=isFollowed(find(b.dataset.id));b.setAttribute('aria-pressed',String(on));b.textContent=on?'Following':b.closest('.channelActions')?'Follow':'+ Follow'}
    if(!watchId&&!document.querySelector('.threadBody'))render()
   }catch(err){alert(err.message)}finally{btn.disabled=false}
  }else saveSubscription('follow',v.channel,!sets.following.has(v.channel))
  return
 }
 if(d.toggle==='liked'||d.toggle==='videos')toggleEngagement(find(d.id),d.toggle)
})
function updatePeople(){
 const unique=[...new Map(videos().filter(v=>!game||matchesGame(v)).map(v=>[v.channel,v])).values()]
 $('channels').innerHTML=unique.filter(v=>isFollowed(v)||sets.following.has(v.sourceChannel)).map(v=>person(v)).join('')||'<small>Follow channels to see their videos here.</small>'
 if(social.following.length)$('channels').innerHTML=(unique.some(v=>isFollowed(v)||sets.following.has(v.sourceChannel))?$('channels').innerHTML:'')+social.following.map(id=>'<div class="via">'+playerLink(id)+'</div>').join('')
 $('suggestions').innerHTML=unique.filter(v=>!isFollowed(v)&&!v.mine).slice(0,4).map(v=>person(v,true)).join('')||'<small>You follow every channel.</small>'
}
$('games').innerHTML=popular.map(([id,name,genre])=>`<a href="/game/${id}" ${id===game?.[0]?'aria-current="page"':''}><img alt="" src="/gallery/games/${id}.jpg"><div>${name}<small>${genre}</small></div></a>`).join('')

if(player)document.querySelector('.composer').hidden=true
if(!watchId&&!cleanHome)render()
saveSubscription('read')
// Keep the first, server-validated feed order stable while live results and
// aggregate reactions arrive. Remove any now-ineligible community entries;
// new entries join the tail, not the viewport that the reader is using.
function reconcileHomeSeed(){
 const byKey=new Map(videos().map(v=>[videoKey(v),v]))
 const previous=new Set(homeOrder.map(videoKey))
 homeOrder=[...homeOrder.flatMap(v=>byKey.has(videoKey(v))?[byKey.get(videoKey(v))]:[]),...[...byKey.values()].filter(v=>!previous.has(videoKey(v)))]
 for(const card of $('videos').querySelectorAll('[data-home-key]')){
  if(!byKey.has(card.dataset.homeKey)){if(card.hasAttribute('data-sponsored'))stopMeasuring();card.remove()}
 }
 homeShown=$('videos').querySelectorAll('[data-home-key]').length
 // If moderation removed the entire first page, show only eligible results.
 if(!homeShown)render()
 homePageLimit=Math.max(HOME_BATCH,homeShown)
 homeEnd();refreshPlayback()
}
function paintHomeReactions(){
 for(const card of $('videos').querySelectorAll('[data-home-key]')){
  const v=homeOrder.find(row=>videoKey(row)===card.dataset.homeKey)
  if(v)for(const name of ['liked','repost','videos'])paintEngagement(v,name)
 }
}
async function init(){
 await window.aempyAgeReady
 const sync=timeline('read',undefined,undefined,readTimeout()).then(()=>{if(cleanHome&&homeFastPaint)paintHomeReactions()}).catch(error=>{social.me='';if(!game&&member&&$('status'))$('status').textContent=error.message})
 const preferences=loadInterestPreferences()
 // The HTML contains fresh, moderated, audience-filtered post data from this
 // very request. Do not wait for a second catalog fetch, counts or ad data to
 // show For you. Following, Trending and Your Posts still need their specific
 // authoritative results before opening. A failed/empty seed never skips them.
 const fast=cleanHome&&source==='all'&&window.AEMPY_HOME_SEED_READY===true&&videos().length>0&&!window.AEMPY_SAMPLE_MODE
 if(fast){homeFastPaint=true;homeInitialising=false;render();window.aempyHomeSearch?.openFromUrl()}
 try{
  const r=await fetch('/videos'+(watchId?'?article='+encodeURIComponent(watchId):''),{headers:memberHeaders(),signal:readTimeout()})
  if(!r.ok)throw Error()
  const incoming=await r.json()
  if(Array.isArray(incoming)){
   posts=incoming;postLoadState='ready';if(game){gameFresh=true;gameLoadFailed=false}
   if(homeFastPaint){reconcileHomeSeed();paintHomeReactions();if(window.aempyHomeSearch?.isOpen())renderHomeSearch()}
   else if(!watchId)render()
  }else throw Error()
 }catch{postLoadState='unavailable';if(game){gameLoadFailed=true;render()}else $('status').textContent='Live posts are temporarily unavailable.'}
 await Promise.all([sync,boostReady,preferences,...(cleanHome?[queue,ready]:[])])
 homeInitialising=false;homeBootstrapping=false
 // When a valid initial snapshot was already shown, hydrate the controls
 // instead of replacing DOM nodes, interrupting playback or moving posts.
 if(cleanHome)trendReady=true
 else ready.then(()=>{trendReady=true;if(game&&!document.querySelector('.threadBody,.postMore[open]'))render()})
 if(watchId){watch(find(watchId));return}
 if(cleanHome&&homeFastPaint){paintHomeReactions();refreshCounts()}
 else if(!document.querySelector('.threadBody'))render()
 else document.querySelectorAll(".clip .postEngagementRow [data-toggle=liked]").forEach(btn=>{
  const v=find(btn.dataset.id);if(!v)return
  const tools=btn.closest('.postEngagementRow')
  const saved=tools.querySelector('[data-toggle=videos]')
  if(saved)saved.outerHTML=reactionButton(v,"videos")
  const repost=tools.querySelector('[data-repost]')
  if(repost)repost.outerHTML=repostButton(v)
  btn.outerHTML=reactionButton(v,"liked")
 })
 if(cleanHome)window.aempyHomeSearch?.openFromUrl()
 fetching=false
 if(cleanHome){
  homeReady=true;homeEnd();updateHomeIndicator()
  if(homeFastPaint)requestAnimationFrame(()=>{const more=$('homeMore');if(!more.hidden&&more.getBoundingClientRect().top<innerHeight+800)appendHomePage()})
  homeLastCheck=Date.now()
  setInterval(()=>checkHomeUpdates(),HOME_CHECK_MS)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkHomeUpdates()})
  window.addEventListener('pageshow',e=>{if(e.persisted)checkHomeUpdates()})
 }
 if(game){
  let lastGameRefresh=Date.now(),refreshingGame=false
  const interacting=()=>document.querySelector('.threadBody, .media iframe, dialog[open]')
  async function refreshGame(force=false){
   if(document.hidden||refreshingGame||!force&&Date.now()-lastGameRefresh<60000||interacting())return
   lastGameRefresh=Date.now();refreshingGame=true
   try{
    const r=await fetch('/videos',{headers:memberHeaders(),cache:'no-store'});if(!r.ok)throw Error()
    const incoming=await r.json();if(!Array.isArray(incoming))throw Error()
    if(interacting())return
    posts=incoming;gameFresh=true;gameLoadFailed=false;render()
   }catch{gameLoadFailed=true;gameFresh=false;if(!interacting())render()}
   finally{refreshingGame=false}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshGame()})
  addEventListener('pageshow',e=>{if(e.persisted)refreshGame(true)})
  // Empty title pages can discover the first eligible post without a reload.
  setInterval(()=>{if(document.querySelector('.gameHubColumns.noGamePosts'))refreshGame()},60000)
 }
 if(channel){const items=videos().filter(v=>v.channel===channel||v.sourceChannel===channel);profile(items);if(!items.length)render()}
 window.openReturnedThread()

}
init()
})()
