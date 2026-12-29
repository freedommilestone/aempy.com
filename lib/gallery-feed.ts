import {popularGamePages,type DiscoverGame} from './discover-catalog'
import {readDirectory,detailedGame,gameSummary,publicGame} from './game-directory'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {withGalleryFooter} from './gallery-footer'
import {seoHtml,canonical,htmlResponse,htmlEscape as e,jsonScript,siteTitle,siteDescription} from './gallery-seo'
import {readPublicCatalog,detailsFor,postPath,channelPath,gameMatch,postDescription,postTitle,postSchema,cards,watchFallback,thumb} from './gallery-posts'
type Page={kind:'home'|'watch'|'article'|'channel'|'game';id?:string;origin?:string}
export async function galleryFeed(page:Page){
 const read=(file:string)=>readFile(path.join(process.cwd(),'public/gallery',file),'utf8')
 const [spotlight,template,picks,catalog]=await Promise.all([read('index.html'),read('videos.html'),read('picks.json'),readPublicCatalog()])
 const {posts,community,available}=catalog
 let currentGame:DiscoverGame|undefined
 let gameIntro='',status=200, noindex=false, title=siteTitle,description=siteDescription,url='/',image:string|undefined,schema:unknown={'@context':'https://schema.org','@type':'WebSite',name:'Aempy',url:canonical('/')},initial=posts,extra='',mainClass=''
 if(page.kind==='watch'||page.kind==='article'){
  const post=posts.find(p=>p.id===page.id)
  url='/'+(page.kind==='watch'?'watch':'articles')+'/'+page.id
  mainClass='watchPage'
  initial=[]
  if(post){
   if((page.kind==='article')!==!!post.article)return Response.redirect(canonical(postPath(post)),308)
   const full=await detailsFor(post)
   title=postTitle(full);description=postDescription(full);image=thumb(full);schema=postSchema(full)
   extra=watchFallback(full,posts,page.origin||canonical(''))
  }else{status=available?404:503;noindex=true;schema=undefined;title='Post unavailable | Aempy';description='This post is unavailable. Discover other gaming videos and articles on Aempy.';extra='<div class="empty seoWatch"><h1>Post unavailable</h1><a href="/">Return to Home</a></div>'}
 }else if(page.kind==='channel'){
  const name=page.id!
  mainClass='channelPage'
  url=channelPath(name);initial=posts.filter(p=>p.channel===name)
  title=name+' gaming videos and posts | Aempy'
  description='Discover videos, articles and gaming content from '+name+' on Aempy.'
  schema={'@context':'https://schema.org','@type':'CollectionPage',name:title,url:canonical(url),description}
  if(!initial.length){status=available?404:503;noindex=true;schema=undefined;title='Channel unavailable | Aempy'}
 }else if(page.kind==='game'){
  const directory=await readDirectory()
  const redirected=directory.redirects[page.id||'']
  if(redirected)return new Response(null,{status:308,headers:{Location:'/game/'+redirected}})
  const game=directory.games.find(g=>String(g.id)===page.id)
  if(!game)return new Response('Game unavailable',{status:!directory.available&&process.env.VERCEL_ENV==='production'?503:404,headers:{'X-Robots-Tag':'noindex, follow'}})
  currentGame=game;mainClass='gamePage';url='/game/'+game.id;initial=posts.filter(p=>gameMatch(p,game))
  title=game.name+' | Game directory, gameplay and guides | Aempy';description=gameSummary(game)
  image=game.art?.startsWith('/')?canonical(game.art):game.art||undefined
  const facts=publicGame(game)
  const entity={'@type':'VideoGame',name:game.name,description:gameSummary(game),genre:game.genres,url:canonical(url),...(facts.officialUrl?{sameAs:facts.officialUrl}:{}),...(game.dev?{[game.mobileListing?'publisher':'author']:{'@type':'Organization',name:game.dev}}:{}),...(game.platforms?.length?{gamePlatform:game.platforms}:{}),...(image?{image}: {})}
  schema={'@context':'https://schema.org','@type':'WebPage',name:title,url:canonical(url),description,mainEntity:entity}
  if(!initial.length&&!popularGamePages.some(g=>g.id===game.id)&&!detailedGame(game))noindex=true
  const platformText=game.platforms?.join(', ')||'Not recorded'
  const platformLinks=(game.platformSources||[]).filter(src=>src!==facts.officialUrl&&/https:\/\/(www\.)?(nintendo\.com|playstation\.com|xbox\.com)\//i.test(src)).map(src=>'<a class="gameStoreLink" href="'+e(src)+'" target="_blank" rel="noopener noreferrer">'+(src.includes('nintendo.com')?'Nintendo':src.includes('playstation.com')?'PlayStation':'Xbox')+' ↗</a>').join('')
  const listedPrice=game.priceNote||(game.free===null?'Not recorded':game.free?'Free to start':'Paid listing')
  const officialLink=facts.officialUrl&&!game.mobileListing?'<a class="gameOfficial" href="'+e(game.official)+'" target="_blank" rel="noopener noreferrer'+(game.community?' nofollow':'')+'">Official game / store ↗</a>':''
  const stores=game.mobileStores?[
   game.mobileStores.appStore?'<a class="gameStoreLink" href="'+e(game.mobileStores.appStore)+'" target="_blank" rel="noopener noreferrer">App Store ↗</a>':'',
   game.mobileStores.googlePlay?'<a class="gameStoreLink" href="'+e(game.mobileStores.googlePlay)+'" target="_blank" rel="noopener noreferrer">Google Play ↗</a>':'',
   game.mobileStores.officialMobile?'<a class="gameStoreLink" href="'+e(game.mobileStores.officialMobile)+'" target="_blank" rel="noopener noreferrer">Official mobile download ↗</a>':''
  ].join(''):''
  const twitch=game.twitch?'<a class="gameTwitchLink" href="'+e(game.twitch)+'" target="_blank" rel="noopener">Twitch directory ↗</a>':''
  const stats=game.tracked?'<a href="/games?q='+encodeURIComponent(game.name)+'&amp;view=charts">Steam charts →</a>':''
  // SSR the real game information and source links, visible to humans and agents.
  gameIntro='<a class="directoryBack" href="/games">← Game directory</a><div class="gameBanner">'+(game.art?'<img alt="" src="'+e(game.art)+'">':'')+'<div><small>'+e(game.genre)+'</small><h1>'+e(game.name)+'</h1><div class="gameDirectoryActions">'+officialLink+stores+platformLinks+stats+twitch+'</div></div></div><div class="directoryFacts"><h2>About '+e(game.name)+'</h2><p>'+e(gameSummary(game))+'</p><dl><div><dt>'+ (game.mobileListing?'Store publisher':'Developer') +'</dt><dd>'+e(game.dev||'Not recorded')+'</dd></div><div><dt>Genre</dt><dd>'+e(game.genres.join(', '))+'</dd></div>'+(game.blockchain?'<div><dt>Game features</dt><dd>Blockchain / Web3</dd></div>':'')+'<div><dt>Platforms'+(game.tracked&&!game.mobileStores&&!game.platformSources?' (Steam)':'')+'</dt><dd>'+e(platformText)+'</dd></div><div><dt>Price model'+(game.tracked?' (Steam snapshot)':'')+'</dt><dd>'+e(listedPrice)+'</dd></div>'+(game.mobilePublisher&&!game.mobileListing?'<div><dt>Mobile store publisher</dt><dd>'+e(game.mobilePublisher)+'</dd></div>':'')+(game.mobileStores&&!game.mobileListing?'<div><dt>Mobile download</dt><dd>'+e(game.mobilePriceNote||'Check official store')+'</dd></div>':'')+(game.modes?.length?'<div><dt>Play modes (Steam)</dt><dd>'+e(game.modes.join(', '))+'</dd></div>':'')+(game.releaseStatus&&game.releaseStatus!=='Unknown'?'<div><dt>Release status</dt><dd>'+e(game.releaseStatus)+'</dd></div>':'')+'</dl><p class="directorySource">Source: '+e(facts.source)+(game.sourceDate?' · <time datetime="'+e(game.sourceDate)+'">'+e(game.sourceDate.slice(0,10))+'</time>':'')+'. '+(game.sourceUrls?.map((source,i)=>'<a href="'+e(source)+'" target="_blank" rel="noopener noreferrer">Source '+(i+1)+' ↗</a> ').join('')||'')+(facts.officialUrl?'<a href="'+e(facts.officialUrl)+'" target="_blank" rel="noopener noreferrer'+(game.community?' nofollow':'')+'">Check official information ↗</a>':'Official source not recorded.')+'</p>'+(game.mobileStores?'<p class="directorySource">Mobile links checked '+e(game.mobileSourceDate||'')+'; regional availability, compatibility and prices can change.</p>':'')+(game.platformSourceDate?'<p class="directorySource">Platform information checked '+e(game.platformSourceDate)+'; confirm supported devices and editions with the official source.</p>':'')+(game.blockchain?'<p class="directorySource">Listed for gameplay discovery only. Digital assets may lose value and external games may require fees or wallets. Aempy does not sell tokens, connect wallets or guarantee earnings.</p>':'')+'<div class="gameDirectoryActions"><a class="directoryCreate" href="/create?type=video&amp;game='+encodeURIComponent(game.name)+'">＋ Post content for this game</a><a href="/games?q='+encodeURIComponent(game.genre)+'">Discover similar games →</a></div></div>'

 }
 const seedById=new Map(community.slice(0,30).map(p=>[p.id,p]))
 for(const p of initial.slice(0,30))if(!p.art)seedById.set(p.id,p)
 const selectedPost=community.find(p=>p.id===page.id)
 if(selectedPost)seedById.set(selectedPost.id,selectedPost)
 const seed=[...seedById.values()].slice(0,61).map(p=>({...p,description:p.id===page.id?p.description:p.description?.slice(0,240)}))
 const header=spotlight.slice(spotlight.indexOf('<header>'),spotlight.indexOf('</header>')+9)
  .replace('href="/"',page.kind==='home'?'href="/" aria-current="page"':'href="/"')
  .replace("browse('Search')","document.getElementById('videoSearch').focus()")
  .replace('<button onclick="newsletter()">Newsletter</button>','<a href="/newsletter">Newsletter</a>')
 // The same public fallback is available to every visitor, not just crawlers.
 let html=template.replace('<!--header-->',()=>header).replace('<main>',()=>'<main'+(mainClass?' class="'+mainClass+'"':'')+'>'+extra)
  .replace('<div class="stream">',()=>'<div class="stream">'+gameIntro)
  .replace('<div id="videos"></div>',()=>'<div id="videos">'+cards(initial)+'</div>')
  .replace('<div id="games"></div>',()=>'<div id="games">'+popularGamePages.map(game=>'<a href="/game/'+game.id+'">'+e(game.name)+'</a>').join('')+'</div>')
  .replace('id="heading">For you','id="heading">'+e(page.kind==='channel'?(status===200?page.id:'Channel unavailable'):page.kind==='game'?currentGame?.name+' videos':page.kind==='home'?'Gaming videos and creators':'For you'))
  .replace('<!--curated-picks-->',()=>'<script>window.AEMPY_PICKS='+jsonScript(JSON.parse(picks))+';window.AEMPY_INITIAL_POSTS='+jsonScript(seed)+';window.AEMPY_GAME='+jsonScript(currentGame?{...currentGame,description:gameSummary(currentGame)}:null)+';</script>')
 if(page.kind==='game')html=html.replace('<header>','<body class="directoryGame"><header>').replace('<h1 id="heading">','<h2 id="heading">').replace('videos</h1>','videos</h2>')
 if(page.kind==='watch'||page.kind==='article')html=html.replace('<html lang="en">','<html lang="en" class="seoWatchPage">').replace('<header>','<body class="cleanPost cleanWatch"><header>').replace('<h1 id="heading">For you</h1>','<div id="heading">For you</div>')
 html=seoHtml(await withGalleryFooter(html),{path:url,title,description,image,schema,noindex,type:page.kind==='article'?'article':page.kind==='watch'?'video.other':'website'})
 return htmlResponse(html,status,noindex)
}
