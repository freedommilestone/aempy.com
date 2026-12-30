import {type DiscoverGame,consoleFamily,isGameBoyGame,isTCG,isTabletopGame} from './discover-catalog'
import {gameSummary,publicGame} from './game-directory'
import {htmlEscape as e} from './gallery-seo'
import {type PublicPost} from './gallery-posts'
import {ratingMarkup} from './rating-markup'
import {discoverMetrics} from './discover-metrics'

const link=(href:string,label:string,cls='')=>'<a'+(cls?' class="'+e(cls)+'"':'')+' href="'+e(href)+'" target="_blank" rel="noopener noreferrer">'+e(label)+' ↗</a>'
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
export function gameHub(game:DiscoverGame,all:DiscoverGame[],posts:PublicPost[],available:boolean){
 const facts=publicGame(game),create='/create?type=video&game='+encodeURIComponent(game.name)
 const platforms=(game.platforms||[]).filter(Boolean),displayPlatforms=platforms.slice(0,2)
 const officialLabel=isGameBoyGame(game)?'Official reference':game.mobileListing?'Official listing':facts.officialUrl?.includes('store.steampowered.com')?'Steam':'Official site'
 const official=facts.officialUrl?'<a class="gameOfficial" href="'+e(facts.officialUrl)+'" target="_blank" rel="noopener noreferrer'+(game.community?' nofollow ugc':'')+'">'+officialLabel+' ↗</a>':''
 const count=available?posts.length+' '+(posts.length===1?'post':'posts')+' on Aempy':posts.length?'Showing available posts':'Posts temporarily unavailable'
 const metrics=discoverMetrics([game],posts,available)[0].decision.facts.filter(f=>f.kind==='steam'||f.kind==='review').map(f=>'<span class="gameQuickMetric"><strong'+(f.title?' title="'+e(f.title)+'"':'')+'>'+e(f.value)+'</strong> <small>'+e(f.kind==='steam'?'Steam players (sample)':f.label)+'</small></span>').join('')
 const status=game.releaseStatus&&game.releaseStatus!=='Unknown'?game.releaseStatus:''
 const directoryLink=isGameBoyGame(game)?'/games/gameboy':isTCG(game)?'/games/tcg':'/discover'
 const header='<a class="directoryBack" href="'+directoryLink+'">← '+(isGameBoyGame(game)?'Game Boy games':isTCG(game)?'Trading card games':'Discover')+'</a><section class="gameBanner gameHubHero" aria-labelledby="gameTitle">'+cover(game)+'<div class="gameIdentity"><h1 id="gameTitle">'+e(game.name)+'</h1><p class="gameByline">'+[game.dev,game.genre,status].filter(Boolean).map(e).join(' <span aria-hidden="true">·</span> ')+'</p>'+(displayPlatforms.length?'<div class="gamePills">'+displayPlatforms.map(p=>'<span>'+e(p)+'</span>').join('')+(platforms.length>2?'<a href="#gameAbout">+'+(platforms.length-2)+' more</a>':'')+'</div>':'')+'<p id="gamePostCount" aria-live="polite" class="gamePostCount">'+e(count)+'</p>'+(metrics?'<div class="gameQuickMetrics">'+metrics+'</div>':'')+'</div><div class="gameHeroActions"><a class="directoryCreate" href="'+e(create)+'">＋ Post</a><button id="gameSave" type="button" aria-pressed="false" hidden>☆ Save game</button>'+official+'</div></section><div class="gameRatingRow" id="gameCommunityRating" aria-label="Community rating"><div class="gameRatingIntro"><h2>Community rating</h2><p>Would you recommend this game?</p></div>'+ratingMarkup(String(game.id),game.name)+'<p id="gameRatingNotice" class="gameVoteSrOnly" role="status">One vote per signed-in member.</p></div><div class="interestLinks"><a class="interestLink" href="/account?view=profile&amp;section=interests&amp;add=game%3A'+e(game.id)+'">＋ Log activity</a><a class="interestLink" href="/interests?people=game%3A'+e(game.id)+'">Find players →</a></div><div class="discoverPlayers" data-game-players="game:'+e(game.id)+'" hidden></div><nav class="gameSectionNav" aria-label="Game page sections"><a href="#gamePosts" aria-current="location">Posts</a><a href="#gameAbout">About</a><a href="#gameSimilar">Similar games</a></nav>'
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
 const storeLinks=[
  game.mobileStores?.appStore?link(game.mobileStores.appStore,'App Store','gameStoreLink'):'',
  game.mobileStores?.googlePlay?link(game.mobileStores.googlePlay,'Google Play','gameStoreLink'):'',
  game.mobileStores?.officialMobile?link(game.mobileStores.officialMobile,'Official mobile download','gameStoreLink'):'',
  ...(game.platformSources||[]).filter(src=>src!==facts.officialUrl&&/https:\/\/(www\.)?(nintendo\.com|playstation\.com|xbox\.com)\//i.test(src)).map(src=>link(src,src.includes('nintendo.com')?'Nintendo':src.includes('playstation.com')?'PlayStation':'Xbox','gameStoreLink')),
  game.twitch?link(game.twitch,'Twitch directory','gameTwitchLink'):'',
  game.tracked?'<a href="/discover?q='+encodeURIComponent(game.name)+'&amp;view=charts">Steam charts →</a>':''
 ].filter(Boolean)
 const sourceLinks=(facts.sources||[]).map((src,i)=>link(src,'Source '+(i+1))).join(' ')
 const about='<section id="gameAbout" class="directoryFacts gameSideCard" aria-labelledby="gameAboutTitle"><h2 id="gameAboutTitle">About the game</h2><p class="gameSummary">'+e(gameSummary(game))+'</p><dl>'+fields.filter(([,v])=>v).map(([k,v])=>'<div><dt>'+e(k)+'</dt><dd>'+e(v)+'</dd></div>').join('')+'</dl>'+(!game.dev&&!platforms.length?'<p class="gameQuiet">More details will appear as they are verified.</p>':'')+(storeLinks.length?'<h3>Where to play &amp; watch</h3><div class="gameDirectoryActions">'+storeLinks.join('')+'</div>':'')+(game.blockchain?'<p class="gameQuiet">Listed for gameplay discovery only. Digital assets may lose value and external games may require fees or wallets. Aempy does not sell tokens, connect wallets or guarantee earnings.</p>':'')+'<details class="gameSources"><summary>Sources &amp; availability</summary><p class="directorySource">Source: '+e(facts.source)+(game.sourceDate?' · <time datetime="'+e(game.sourceDate)+'">'+e(game.sourceDate.slice(0,10))+'</time>':'')+'. '+sourceLinks+(facts.officialUrl?' <a href="'+e(facts.officialUrl)+'" target="_blank" rel="noopener noreferrer'+(game.community?' nofollow ugc':'')+'">Check official information ↗</a>':' Official source not recorded.')+'</p>'+(game.mobileStores?'<p class="directorySource">Mobile links checked '+e(game.mobileSourceDate||'')+'; regional availability, compatibility and prices can change.</p>':'')+(game.platformSourceDate?'<p class="directorySource">Platform information checked '+e(game.platformSourceDate)+'; confirm supported devices and editions with the official source.</p>':'')+'</details></section>'
 const nearby=similarGames(game,all)
 const similar='<section id="gameSimilar" class="gameSideCard gameSimilar" aria-labelledby="gameSimilarTitle"><h2 id="gameSimilarTitle">Similar games</h2>'+(nearby.length?'<div class="gameSimilarList">'+nearby.map(g=>'<a class="gameSimilarLink" href="/game/'+e(g.id)+'">'+cover(g,'gameSimilarArt')+'<span><strong>'+e(g.name)+'</strong><small>'+e(g.genre)+'</small></span><span aria-hidden="true">›</span></a>').join('')+'</div>':'<p class="gameQuiet">Explore more games in the directory.</p>')+'<a class="gameBrowseMore" href="/discover?q='+encodeURIComponent(game.genre)+'">Explore more '+e(game.genre)+' games →</a></section>'
 const empty='<div class="gameEmpty"><div class="gameEmptyIcon" aria-hidden="true">▷</div><h3>'+(!available?'Posts temporarily unavailable':'Be the first to post')+'</h3><p>'+(!available?'Try again shortly. Game information is still available.':(isTCG(game)?'Share a deck guide, card opening, match or review for ':'Share gameplay, a guide, review or highlight from ')+e(game.name)+'.')+'</p><div class="gameEmptyActions">'+(available?'<a class="directoryCreate" href="'+e(create)+'">＋ Post</a>':'')+'<a href="#gameAbout">Game information →</a></div></div>'
 return {header,about,similar,empty}
}
