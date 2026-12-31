import {type DiscoverGame,consoleFamily,isTabletopGame} from './discover-catalog'
import {gameSummary,publicGame} from './game-directory'
import {htmlEscape as e} from './gallery-seo'
import {type PublicPost} from './gallery-posts'
import {ratingMarkup} from './rating-markup'
import {discoverMetrics} from './discover-metrics'

const platformFamily=(p:string)=>{const family=consoleFamily(p);return family?{playstation:'PlayStation',xbox:'Xbox',switch:'Nintendo Switch',switch2:'Nintendo Switch 2'}[family]:p}
const initials=(name:string)=>name.split(/\s+/).slice(0,3).map(w=>w[0]).join('').toUpperCase()
function cover(game:DiscoverGame,kind='gameCover'){
 return '<span class="'+kind+(game.portrait?' portrait':' landscape')+'"><span class="gameArtFallback" aria-hidden="true">'+e(initials(game.name))+'</span>'+(game.art?'<img src="'+e(game.art)+'" alt="" '+(kind==='gameCover'?'fetchpriority="high"':'loading="lazy"')+' decoding="async">':'')+'</span>'
}
const dateLabel=(value:string)=>{const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}).format(d):value}
function similarGames(game:DiscoverGame,all:DiscoverGame[]){
 const genres=new Set(game.genres),platforms=new Set((game.platforms||[]).map(platformFamily))
 const first=game.name.toLowerCase().replace(/[^a-z0-9 ]/g,'').split(/\s+/).slice(0,2).join(' ')
 const score=(g:DiscoverGame)=>Number(first.includes(' ')&&g.name.toLowerCase().startsWith(first))*20+Number(g.genre===game.genre)*8+g.genres.filter(x=>genres.has(x)).length*3+(g.platforms||[]).filter(p=>platforms.has(platformFamily(p))).length+Number(!!g.art)
 return all.filter(g=>String(g.id)!==String(game.id)&&(g.genre===game.genre||g.genres.some(x=>genres.has(x))||(first.includes(' ')&&g.name.toLowerCase().startsWith(first)))).sort((a,b)=>score(b)-score(a)).slice(0,4)
}
// Original, small vector illustrations distinguish the two actions. Any real
// member avatars are rendered independently by the adult-only social API.
const activityIcon='<svg viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false"><path d="M24 4 40 12v14c0 7-7 13-16 18C15 39 8 33 8 26V12L24 4Z" fill="#ADDB58" fill-opacity=".09" stroke="#A9D76A" stroke-width="1.5"/><path d="M16.8 16.5h14.4c3.1 0 5.4 2.2 6 5.2l1.1 6.1c.7 4-3.4 5.5-5.6 2.9l-3.9-4.5h-9.6l-3.9 4.5c-2.2 2.6-6.3 1.1-5.6-2.9l1.1-6.1c.6-3 2.9-5.2 6-5.2Z" fill="#20392D" stroke="#D5F29C" stroke-width="1.7" stroke-linejoin="round"/><path d="M17 19.8v6m-3-3h6" stroke="#D5F29C" stroke-width="1.8" stroke-linecap="round"/><circle cx="30.2" cy="21" r="1.2" fill="#D5F29C"/><circle cx="33.5" cy="24.1" r="1.2" fill="#D5F29C"/><circle cx="37" cy="36" r="9" fill="#D5FF64" stroke="#16251B" stroke-width="2"/><path d="m33.2 36 2.7 2.8 5-5.5" stroke="#16251B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const playerIcon='<svg viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="19" fill="#8AC6B3" fill-opacity=".07" stroke="#79A99D" stroke-width="1.5" stroke-dasharray="3 4"/><path d="M7 34c0-4.5 4-7.7 8.5-7.7 2 0 3.8.7 5.2 1.9M41 34c0-4.5-4-7.7-8.5-7.7-2 0-3.8.7-5.2 1.9" stroke="#83B6A5" stroke-width="2" stroke-linecap="round"/><circle cx="14" cy="19" r="5.4" fill="#26473D" stroke="#83B6A5" stroke-width="1.6"/><circle cx="34" cy="19" r="5.4" fill="#26473D" stroke="#83B6A5" stroke-width="1.6"/><path d="M14 38c0-5.9 4.5-9.7 10-9.7S34 32.1 34 38" fill="#28483F" stroke="#B5E3CC" stroke-width="2" stroke-linecap="round"/><circle cx="24" cy="19.3" r="7.1" fill="#28483F" stroke="#B5E3CC" stroke-width="1.9"/><circle cx="38.5" cy="8.5" r="6" fill="#B5E3CC" stroke="#18352E" stroke-width="1.5"/><path d="M38.5 5.8v5.4m-2.7-2.7h5.4" stroke="#18352E" stroke-width="1.6" stroke-linecap="round"/></svg>'
const showActivityIcon='<svg viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false"><path d="M24 4 40 12v14c0 7-7 13-16 18C15 39 8 33 8 26V12L24 4Z" fill="#ADDB58" fill-opacity=".09" stroke="#A9D76A" stroke-width="1.5"/><rect x="11.5" y="15" width="25" height="17" rx="3.5" fill="#20392D" stroke="#D5F29C" stroke-width="1.8"/><path d="m21 19.5 7 4-7 4z" fill="#D5F29C"/><circle cx="37" cy="36" r="9" fill="#D5FF64" stroke="#16251B" stroke-width="2"/><path d="m33.2 36 2.7 2.8 5-5.5" stroke="#16251B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
export function gameSocialActions(id:string|number,kind:'game'|'show'='game'){
 const key=kind+':'+String(id),encoded=e(encodeURIComponent(key)),show=kind==='show'
 const action=(type:string,href:string,label:string,description:string,art:string)=>'<a class="gameSocialLink '+type+'" href="'+href+'"'+(type==='gameLogActivity'?' data-activity-key="'+e(key)+'"':'')+'><span class="gameSocialIcon">'+art+'</span><span class="gameSocialText"><strong>'+label+'</strong><small>'+description+'</small></span><span class="gameSocialArrow" aria-hidden="true">›</span></a>'
 return '<div class="gameSocialActions" role="group" aria-label="'+(show?'Your viewing activity and fan discovery':'Your game activity and player discovery')+'"><div class="gameSocialAction">'+action('gameLogActivity','/account?view=profile&amp;section=interests&amp;add='+encoded,show?'Watched':'Played','Add to your badges',show?showActivityIcon:activityIcon)+'<span class="gameActivityNotice" role="status" aria-live="polite"></span></div><div class="gameSocialAction gameFindAction">'+action('gameFindPlayers','/interests?people='+encoded,show?'Find fans':'Find players',show?'Meet other viewers':'Meet other players',playerIcon)+'<div class="discoverPlayers gameSocialFaces" '+(show?'data-show-viewers':'data-game-players')+'="'+e(key)+'" data-avatar-only="true" hidden></div></div></div>'
}

export function gameHub(game:DiscoverGame,all:DiscoverGame[],posts:PublicPost[],available:boolean){
 const facts=publicGame(game)
 const platforms=(game.platforms||[]).filter(Boolean),displayPlatforms=platforms.slice(0,2)
 const count=available&&posts.length?posts.length+' '+(posts.length===1?'post':'posts')+' on Aempy':''
 const metrics=discoverMetrics([game],posts,available)[0].decision.facts.filter(f=>f.kind==='steam'||f.kind==='review').map(f=>'<span class="gameQuickMetric"><strong'+(f.title?' title="'+e(f.title)+'"':'')+'>'+e(f.value)+'</strong> <small>'+e(f.kind==='steam'?'Steam players (sample)':f.label)+'</small></span>').join('')
 const status=game.releaseStatus&&game.releaseStatus!=='Unknown'?game.releaseStatus:''
 const header='<section class="gameBanner gameHubHero" aria-labelledby="gameTitle">'+cover(game)+'<div class="gameIdentity"><h1 id="gameTitle">'+e(game.name)+'</h1><p class="gameByline">'+[game.dev,game.genre,status].filter(Boolean).map(e).join(' <span aria-hidden="true">·</span> ')+'</p>'+(displayPlatforms.length?'<div class="gamePills">'+displayPlatforms.map(p=>'<span>'+e(p)+'</span>').join('')+(platforms.length>2?'<a href="#gameAbout">+'+(platforms.length-2)+' more</a>':'')+'</div>':'')+'<p id="gamePostCount" aria-live="polite" class="gamePostCount"'+(count?'':' hidden')+'>'+e(count)+'</p>'+(metrics?'<div class="gameQuickMetrics">'+metrics+'</div>':'')+'<a class="gameAboutLink" href="#gameAbout">About the game →</a></div></section><div class="gameRatingRow" id="gameCommunityRating" aria-label="Community rating" hidden><div class="gameRatingIntro"><h2>Community rating</h2><p>Would you recommend this game?</p></div>'+ratingMarkup(String(game.id),game.name)+'<p id="gameRatingNotice" class="gameVoteSrOnly" role="status">One vote per signed-in member.</p></div>'+gameSocialActions(game.id)
 const price=game.priceNote||(game.free===null?'':game.free?'Free to start':'Paid listing')
 const fields:[string,string|undefined][]=[
  [game.mobileListing?'Store publisher':isTabletopGame(game)?'Publisher':'Developer',game.dev],
  ['Genre',game.genres.join(', ')],
  ['Platforms'+(game.tracked&&!game.mobileStores&&!game.platformSources?' (Steam)':''),platforms.join(', ')],
  ['Price model'+(game.tracked?' (Steam snapshot)':''),price],
  ['Release date',game.releaseDate?dateLabel(game.releaseDate):undefined],
  ['Release status',status],
  ['Game features',game.blockchain?'Blockchain / Web3':undefined],
  ['Mobile store publisher',!game.mobileListing?game.mobilePublisher:undefined],
  ['Mobile download',game.mobileStores&&!game.mobileListing?game.mobilePriceNote:undefined],
  ['Play modes (Steam)',game.modes?.join(', ')]
 ]
 const about='<section id="gameAbout" class="directoryFacts gameSideCard" aria-labelledby="gameAboutTitle"><h2 id="gameAboutTitle">About the game</h2><p class="gameSummary">'+e(gameSummary(game))+'</p><dl>'+fields.filter(([,v])=>v).map(([k,v])=>'<div><dt>'+e(k)+'</dt><dd>'+e(v)+'</dd></div>').join('')+'</dl>'+(!game.dev&&!platforms.length?'<p class="gameQuiet">More details will appear as they are verified.</p>':'')+(game.blockchain?'<p class="gameQuiet">Listed for gameplay discovery only. Digital assets may lose value and external games may require fees or wallets. Aempy does not sell tokens, connect wallets or guarantee earnings.</p>':'')+'<details class="gameSources"><summary>Sources &amp; availability</summary><p class="directorySource">Source: '+e(facts.source)+(game.sourceDate?' · <time datetime="'+e(game.sourceDate)+'">'+e(game.sourceDate.slice(0,10))+'</time>':'')+'.'+'</p>'+(game.mobileStores?'<p class="directorySource">Mobile information checked '+e(game.mobileSourceDate||'')+'; regional availability, compatibility and prices can change.</p>':'')+(game.platformSourceDate?'<p class="directorySource">Platform information checked '+e(game.platformSourceDate)+'; supported devices and editions may change.</p>':'')+'</details></section>'
 const nearby=similarGames(game,all)
 const similar='<section id="gameSimilar" class="gameSideCard gameSimilar" aria-labelledby="gameSimilarTitle"><h2 id="gameSimilarTitle">Similar games</h2>'+(nearby.length?'<div class="gameSimilarList">'+nearby.map(g=>'<a class="gameSimilarLink" href="/game/'+e(g.id)+'">'+cover(g,'gameSimilarArt')+'<span><strong>'+e(g.name)+'</strong><small>'+e(g.genre)+'</small></span><span aria-hidden="true">›</span></a>').join('')+'</div>':'<p class="gameQuiet">Explore more games in the directory.</p>')+'<a class="gameBrowseMore" href="/discover?q='+encodeURIComponent(game.genre)+'">Explore more '+e(game.genre)+' games →</a></section>'
 const empty=''
 return {header,about,similar,empty}
}
