import {contentAllowed,type Audience} from './age'
import {popularGamePages,isTabletopGame,isGameBoyGame,type DiscoverGame} from './discover-catalog'
import {readDirectory,detailedGame,gameSummary,publicGame} from './game-directory'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {withGalleryFooter} from './gallery-footer'
import {seoHtml,canonical,htmlResponse,htmlEscape as e,jsonScript,siteTitle,siteDescription} from './gallery-seo'
import {readPublicCatalog,detailsFor,postPath,channelPath,gameMatch,postDescription,postTitle,postSchema,cards,watchFallback,thumb,type PublicPost} from './gallery-posts'
import {gameHub} from './game-hub'
import {readRatings} from './game-ratings'
import {titleRatingId,type RatingTotals} from './rating-markup'
import {titleHub,titleCover} from './title-hub'
import {mediaById,mediaPath,mediaMatch,mediaType,type MediaTitle} from './media-directory'
import {homeFirstCards,homeFirstShell,homeHeadStyles} from './home-first-render'
import {sampleHomeHtml} from './sample-previews'
import {rankGameHubPosts,recentGamePosts,readDiscoverEngagement} from './discover-content'
import {approvedSearchComments,publicCommentHtml} from './public-comments'
import {readPublicReposts,repostedPosts,topicForPost,profileCollection,profileCollectionPath,topicById} from './repost-discovery'
import {enabled as boostCheckoutEnabled} from './boosts'
function collectionBadge(d:{count:number;href:string;name:string}){return '<a class="repostDiscoveryLink" href="'+e(d.href)+'">'+d.count+' '+(d.count===1?'public repost':'public reposts')+' · Explore '+e(d.name)+' →</a>'}
type Page={kind:'home'|'watch'|'article'|'channel'|'game'|'media';id?:string;origin?:string;audience?:Audience;feed?:string;samplePreview?:boolean;legacyPlayer?:boolean;gameSort?:'popular'|'recent'}
export async function galleryFeed(page:Page){
 const read=(file:string)=>readFile(path.join(process.cwd(),'public/gallery',file),'utf8')
 const isHub=page.kind==='game'||page.kind==='media'
 // Start the aggregate read with the existing page data, not after first
 // paint or the authentication round trip. A bounded read failure never
 // becomes a false zero or blocks access to the game and creator posts.
 const ratingId=page.kind==='media'?titleRatingId(page.id||''):page.id||''
 const ratingRequest:Promise<RatingTotals|null>=isHub?readRatings(new Set([ratingId]),undefined,page.kind==='media'?'entertainment':'games').then(d=>d.ratings[ratingId]||{up:0,down:0}).catch(()=>null):Promise.resolve(null)
 const firstRating=async():Promise<RatingTotals|null>=>{
  let timer:ReturnType<typeof setTimeout>|undefined
  try{
   return await Promise.race([
    ratingRequest,
    new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),1200)})
   ])
  }finally{if(timer)clearTimeout(timer)}
 }
 const [spotlight,template,catalog]=await Promise.all([read('index.html'),read(isHub?'game-hub.html':'videos.html'),readPublicCatalog()])
 const audience=page.audience||'guest'
 const posts=catalog.posts.filter(p=>contentAllowed(p,audience)),community=catalog.community.filter(p=>contentAllowed(p,audience)),available=catalog.available
 let currentGame:DiscoverGame|undefined,currentMedia:MediaTitle|undefined,gamePopular:PublicPost[]=[]
 let discovery: {count:number;href:string;name:string}|null=null,collectionLink=''
 let gameSections:ReturnType<typeof gameHub>|undefined,status=200, noindex=false, title=siteTitle,description=siteDescription,url='/',image:string|undefined,schema:unknown={'@context':'https://schema.org','@type':'WebSite',name:'Aempy',url:canonical('/')},initial=posts,extra='',mainClass=''
 if(page.kind==='watch'||page.kind==='article'){
  const post=posts.find(p=>p.id===page.id)
  url='/'+(page.kind==='watch'?'watch':'articles')+'/'+page.id
  mainClass='watchPage'
  initial=[]
  if(post){
   if((page.kind==='article')!==!!post.article)return Response.redirect(canonical(postPath(post)),308)
   const full=await detailsFor(post)
   if(full.externalUrl&&!contentAllowed(full,'guest'))noindex=true
   title=postTitle(full);description=postDescription(full);image=thumb(full);schema=postSchema(full)
   const reposts=await readPublicReposts()
   const item=repostedPosts([post],reposts.shares,audience)[0]
   let topic=topicForPost(post)
   if(!topic&&!post.ai&&!post.mediaTitleId&&item){const directory=await readDirectory();topic=topicForPost(post,directory.games)}
   if(topic)discovery={count:item?.shares.length||0,href:topic.href,name:topic.name}
   extra=watchFallback(full,posts,page.origin||canonical(''))
   const approvedComments=audience==='adult'?await approvedSearchComments(full):[]
   if(approvedComments.length)extra=extra.replace('<div class="seoRelated">',()=>publicCommentHtml(full.id,postPath(full),approvedComments)+'<div class="seoRelated">')
   if(discovery?.count)extra=extra.replace('<div class="watchTextArea">','<div class="watchTextArea">'+collectionBadge(discovery))
  }else if(catalog.posts.some(p=>p.id===page.id)){status=403;noindex=true;schema=undefined;title='Age-restricted content | Aempy';description='This post is restricted.';extra='<div class="empty seoWatch"><h1>Age-restricted content</h1><p>'+ (audience==='teen'?'This post is not available with your current content preferences.':'Sign in and confirm your age to access this post if eligible.')+'</p><a href="/account?returnTo='+encodeURIComponent(url)+'">'+(audience==='teen'?'Account settings':'Sign in to view')+'</a> · <a href="/">Return to Home</a></div>'
  }else{status=available?404:503;noindex=true;schema=undefined;title='Post unavailable | Aempy';description='This post is unavailable. Discover other gaming videos and articles on Aempy.';extra='<div class="empty seoWatch"><h1>Post unavailable</h1><a href="/">Return to Home</a></div>'}
 }else if(page.kind==='channel'){
  const name=page.id!
  mainClass='channelPage'
  url=channelPath(name);initial=posts.filter(p=>p.channel===name||!name.startsWith('Player ')&&p.sourceChannel===name)
  const label=initial.find(p=>p.channel===name&&p.profileId&&p.channelLabel)?.channelLabel||name
  title=label+' source videos and posts | Aempy'
  description='Discover videos, articles and gaming content from '+label+' on Aempy.'
  schema={'@context':'https://schema.org','@type':'CollectionPage',name:title,url:canonical(url),description}
  const profileId=initial.find(p=>p.channel===name&&p.profileId)?.profileId
  if(profileId){
   const reposts=await readPublicReposts(),count=profileCollection(repostedPosts(posts,reposts.shares,audience),profileId).length
   collectionLink='<a class="repostDiscoveryLink" href="/profile/'+e(profileId)+'">Profile &amp; interests →</a>'
   if(count)collectionLink+='<a class="repostDiscoveryLink" href="'+e(profileCollectionPath(profileId))+'">Public repost collection · '+count+' '+(count===1?'post':'posts')+' →</a>'
  }
  if(!initial.length){status=available?404:503;noindex=true;schema=undefined;title='Source unavailable | Aempy'}
 }else if(page.kind==='game'){
  const [directory,engagement]=await Promise.all([readDirectory(),readDiscoverEngagement()])
  const redirected=directory.redirects[page.id||'']
  if(redirected)return new Response(null,{status:308,headers:{Location:'/game/'+redirected}})
  const game=directory.games.find(g=>String(g.id)===page.id)
  if(!game)return new Response('Game unavailable',{status:!directory.available&&process.env.VERCEL_ENV==='production'?503:404,headers:{'X-Robots-Tag':'noindex, follow'}})
  currentGame=game;mainClass='gamePage gameHub';url='/game/'+game.id;gamePopular=rankGameHubPosts(posts.filter(p=>gameMatch(p,game)),engagement.activity,engagement.views);initial=page.gameSort==='recent'?recentGamePosts(gamePopular):gamePopular
  title=game.name+' | Game directory, gameplay and guides | Aempy';description=gameSummary(game)
  image=game.art?.startsWith('/')?canonical(game.art):game.art||undefined
  const facts=publicGame(game)
  const entity={'@type':isTabletopGame(game)?'Game':'VideoGame',name:game.name,description:gameSummary(game),genre:game.genres,url:canonical(url),...(facts.officialUrl&&!isGameBoyGame(game)?{sameAs:facts.officialUrl}:{}),...(game.dev?{[game.mobileListing||isTabletopGame(game)?'publisher':'author']:{'@type':'Organization',name:game.dev}}:{}),...(game.platforms?.length&&!isTabletopGame(game)?{gamePlatform:game.platforms}:{}),...(game.releaseDate?{datePublished:game.releaseDate}:{}),...(image?{image}: {})}
  schema={'@context':'https://schema.org','@type':'WebPage',name:title,url:canonical(url),description,mainEntity:entity}
  if(!initial.length&&!popularGamePages.some(g=>g.id===game.id)&&!detailedGame(game))noindex=true
  gameSections=gameHub(game,initial,available,await firstRating())
  if(initial.length){
   const reposts=await readPublicReposts(),count=repostedPosts(initial,reposts.shares,audience).length,topic=topicById('game',String(game.id),directory.games)
   if(count&&topic)collectionLink='<a class="repostDiscoveryLink" href="'+e(topic.href)+'">Explore '+e(topic.name)+' reposts · '+count+' '+(count===1?'post':'posts')+' →</a>'
  }

 }else if(page.kind==='media'){
  const media=mediaById(page.id)
  if(!media)return new Response('Title unavailable',{status:404,headers:{'X-Robots-Tag':'noindex, follow'}})
  currentMedia=media;mainClass='gamePage gameHub mediaTitleHub';url=mediaPath(media)
  const engagement=await readDiscoverEngagement()
  gamePopular=rankGameHubPosts(posts.filter(p=>mediaMatch(p,media)),engagement.activity,engagement.views)
  initial=page.gameSort==='recent'?recentGamePosts(gamePopular):gamePopular
  title=media.name+' | '+mediaType(media)+' directory, creator posts | Aempy';description=media.description
  image=titleCover(media)?.url
  schema={'@context':'https://schema.org','@type':'WebPage',name:title,url:canonical(url),description,mainEntity:{'@type':media.format==='movie'?'Movie':'TVSeries',name:media.name,description:media.description,genre:media.genres,...(media.year?{datePublished:String(media.year)}:{}),...(image?{image}:{}),url:canonical(url),sameAs:media.sourceUrl}}
  gameSections=titleHub(media,initial,available,await firstRating())
  if(initial.length){
   const reposts=await readPublicReposts(),count=repostedPosts(initial,reposts.shares,audience).length,topic=topicById('title',media.id)
   if(count&&topic)collectionLink='<a class="repostDiscoveryLink" href="'+e(topic.href)+'">Explore '+e(topic.name)+' reposts · '+count+' '+(count===1?'post':'posts')+' →</a>'
  }

 }
 const seedById=new Map((isHub?[]:community.slice(0,30)).map(p=>[p.id,p]))
 if(isHub)for(const p of [...gamePopular.slice(0,30),...recentGamePosts(gamePopular).slice(0,30)])if(!p.art)seedById.set(p.id,p)
 for(const p of initial.slice(0,30))if(!p.art)seedById.set(p.id,p)
 const selectedPost=page.kind==='watch'||page.kind==='article'?community.find(p=>p.id===page.id):undefined
 if(selectedPost)seedById.set(selectedPost.id,selectedPost)
 const seed=[...seedById.values()].slice(0,61).map(p=>({...p,description:p.id===page.id?p.description:p.description?.slice(0,240)}))
 if(page.kind==='home'&&(page.legacyPlayer||page.samplePreview))noindex=true
 if(page.kind==='home'&&page.feed==='mine'){initial=[];noindex=true}
 if(page.kind==='home'&&page.feed==='trending')initial=[...initial].sort((a,b)=>b.created-a.created)
 const cleanHome=page.kind==='home'&&!page.legacyPlayer
 let header=spotlight.slice(spotlight.indexOf('<header>'),spotlight.indexOf('</header>')+9)
  .replace('href="/"',page.kind==='home'?'href="/" aria-current="page"':'href="/"')
  .replace("browse('Search')","document.getElementById('videoSearch').focus()")
  .replace('<button onclick="newsletter()">Newsletter</button>','<a href="/newsletter">Newsletter</a>')
 if(page.kind==='channel'){
  const name=initial.find(p=>p.channel===page.id&&p.profileId&&p.channelLabel)?.channelLabel||page.id||'Source'
  const count=available?initial.length.toLocaleString()+' '+(initial.length===1?'post':'posts'):''
  header=header.replace('<button class="search"',()=>'<div class="sourceTopIdentity"><strong>'+e(name)+'</strong><small id="sourceTopCount">'+e(count)+'</small></div><button type="button" id="sourceTopShare" class="sourceTopIcon" aria-label="Share profile"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V3M7 8l5-5 5 5M5 12v8h14v-8"/></svg></button><button class="search"')
 }
 // The same public fallback is available to every visitor, not just crawlers.
 let html=template.replace('<!--header-->',()=>header).replace('<main>',()=>'<main'+(mainClass?' class="'+mainClass+'"':'')+'>'+extra)
  .replace('<!--game-header-->',()=>gameSections?.header||'')
  .replace('<!--game-about-->',()=>gameSections?.about||'')
  .replace('<!--game-similar-->',()=>gameSections?.similar||'')
  .replace('<div id="videos"></div>',()=>collectionLink+'<div id="videos">'+(cleanHome&&page.feed==='mine'?'<div class="homeMineEmpty" aria-busy="true"><h2>Your posts</h2><p>Loading your posts…</p><a class="homeMineAction" href="/account?returnTo=%2F%3Ffeed%3Dmine">Your account →</a></div>':cleanHome&&page.feed==='following'?'<div class="homeMineEmpty" aria-busy="true"><h2>Following</h2><p>Loading followed creators…</p></div>':gameSections&&!initial.length?gameSections.empty:page.kind==='home'&&!page.legacyPlayer&&page.feed!=='trending'&&page.feed!=='following'&&(page.samplePreview||!initial.length)?sampleHomeHtml():cleanHome?homeFirstCards(initial):cards(initial))+'</div>')
  .replace('<div id="games"></div>',()=>'<div id="games">'+popularGamePages.map(game=>'<a href="/game/'+game.id+'">'+e(game.name)+'</a>').join('')+'</div>')
  .replace('id="heading">For you','id="heading">'+e(page.kind==='channel'?(status===200?page.id:'Channel unavailable'):page.kind==='game'?currentGame?.name+' videos':page.kind==='home'?'Gaming videos and creators':'For you'))
  .replace('<!--curated-picks-->',()=>'<script>window.AEMPY_SAMPLE_MODE='+jsonScript(!!page.samplePreview)+';window.AEMPY_SAMPLE_FEED='+jsonScript(page.kind==='home'?sampleHomeHtml():'')+';window.AEMPY_AUDIENCE='+jsonScript(audience)+';window.AEMPY_PICKS='+jsonScript(posts.filter(p=>p.art&&(!currentGame||gameMatch(p,currentGame))&&(!currentMedia||mediaMatch(p,currentMedia))))+';window.AEMPY_INITIAL_POSTS='+jsonScript(seed)+';window.AEMPY_HOME_SEED_READY='+jsonScript(cleanHome&&available&&catalog.moderationAvailable===true&&(audience!=='adult'||!boostCheckoutEnabled()))+';window.AEMPY_REPOST_DISCOVERY='+jsonScript(discovery)+';window.AEMPY_GAME='+jsonScript(currentGame?{...currentGame,description:gameSummary(currentGame),catalogAvailable:available,postOrder:gamePopular.map(p=>p.id)}:currentMedia?{kind:'show',id:currentMedia.id,name:currentMedia.name,genre:currentMedia.genres[0]||'Entertainment',catalogAvailable:available,postOrder:gamePopular.map(p=>p.id)}:null)+';</script>')
 if(page.kind==='home')html=html.replace('<link rel="stylesheet" href="/gallery/videos.css">','<link rel="stylesheet" href="/gallery/videos.css"><link rel="stylesheet" href="/gallery/sample-preview.css">').replace('<script src="/gallery/videos.js"></script>','<script src="/gallery/videos.js"></script><script src="/gallery/sample-preview.js"></script>')
 if(cleanHome)html=homeFirstShell(html,page.feed)
 if(isHub){
  html=html.replace('<header>','<body class="directoryGame cleanPost gameHubPage'+(page.kind==='media'?' mediaTitleDetail':'')+'"><header>')
  if(page.kind==='media')html=html.replace('Game post order','Title post order').replaceAll('Search posts for this game','Search posts for this title').replace('endpoint:"/games/ratings",gamePage:true','endpoint:"/entertainment/ratings",scope:"titles",gamePage:true')
  if(!initial.length)html=html.replace('class="gameHubColumns"','class="gameHubColumns noGamePosts"').replace('class="gamePostsHeading"','class="gamePostsHeading" hidden')
  if(page.gameSort==='recent')html=html.replace('Most popular posts</h2>','Recent posts</h2>').replace('data-game-order="top" aria-current="page"','data-game-order="top"').replace('data-game-order="new"','data-game-order="new" aria-current="page"')
 }
 if(page.kind==='channel')html=html.replace('<header>','<body class="cleanPost cleanChannel sourceProfileReference"><header>')
 if(page.kind==='watch'||page.kind==='article')html=html.replace('<html lang="en">','<html lang="en" class="seoWatchPage">').replace('<header>','<body class="cleanPost cleanWatch"><header>').replace('<h1 id="heading">For you</h1>','<div id="heading">For you</div>')
 html=html.replace('<script src="/gallery/videos.js">','<script src="/gallery/age-client.js"></script><script src="/gallery/interest-rank.js"></script><script src="/gallery/like-rank.js"></script><script src="/gallery/trending-rank.js"></script><script src="/gallery/videos.js">')
 html=seoHtml(await withGalleryFooter(html),{path:url,title,description,image,schema,noindex,type:page.kind==='article'?'article':page.kind==='watch'?'video.other':'website'})
 if(cleanHome)html=homeHeadStyles(html)
 const response=htmlResponse(html,status,noindex)
 response.headers.set('Cache-Control','private, no-store');response.headers.set('Vary','Cookie, Authorization')
 return response
}
