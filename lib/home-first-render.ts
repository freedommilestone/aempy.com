// Render the actual Home shell on the server, before any session/network work.
// Links are usable without JavaScript; member-specific actions mount on the client.
import {htmlEscape as e} from './gallery-seo'
import {creatorPath,postPath,thumb,type PublicPost} from './gallery-posts'
import {aiUses} from './entertainment'
import {linkHost} from './post-links'

const glyph=(d:string)=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'
const home=glyph('M3 10 12 3l9 7v11h-6v-7H9v7H3z')
const discover=glyph('M3 9l2-3h14l2 3 1 9-3 2-4-4H9l-4 4-3-2 1-9zM7 10v4M5 12h4m5 0h1m2 0h1')
const post=glyph('M12 5v14M5 12h14')
const profile=glyph('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-2a8 8 0 0 1 8-6 8 8 0 0 1 8 6v2')
const people=glyph('M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-3a5 5 0 0 1 10 0v3m0 0v-3a5 5 0 0 1 10 0v3')
const bell=glyph('M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4')
const comment=glyph('M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-2 2v-9.5A7.5 7.5 0 0 1 10.5 4h2a7.5 7.5 0 0 1 7.5 7.5Z')
const play='<span class="aempyPlayMark" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M7.5 5.3a1.4 1.4 0 0 1 2.1-1.2l11.3 6.7a1.4 1.4 0 0 1 0 2.4L9.6 19.9a1.4 1.4 0 0 1-2.1-1.2z"/></svg></span>'
const tabs=[['all','For you'],['trending','Trending'],['following','Following'],['mine','Your Posts']]
const relative=new Intl.RelativeTimeFormat('en')
function age(created:number){
 const seconds=(Date.now()-created)/1000
 for(const [unit,size] of [['year',31536000],['month',2592000],['week',604800],['day',86400],['hour',3600],['minute',60]] as const)if(seconds>=size)return relative.format(-Math.floor(seconds/size),unit)
 return 'Just now'
}
export function homeFirstCards(posts:PublicPost[]){
 return posts.slice(0,16).map(p=>{
  const href=e(postPath(p)),creator=e(creatorPath(p)),label=p.channelLabel||(p.username?'@'+p.username:p.channel)
  const date=new Date(p.created).toISOString()
  const avatar=p.channelAvatar?'<span class="avatar"><img src="'+e(p.channelAvatar)+'" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%"></span>':'<span class="avatar" style="--h:'+((p.channel.charCodeAt(0)*17+p.channel.length*53)%360||0)+'">'+e(label.split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase())+'</span>'
  const creatorHeader='<div class="homeCreatorHeader"><div class="homeCreatorRow"><a class="homeAvatarLink" href="'+creator+'" aria-label="Open '+e(label)+' profile or source">'+avatar+'</a><div class="homeChannelIdentity"><a class="homeChannelLink" href="'+creator+'">'+e(label)+'</a>'+(p.username&&label!=='@'+p.username?'<a class="homeCreatorHandle" href="'+creator+'">@'+e(p.username)+'</a>':'')+(p.ai?'<span class="aiBadge">'+e(aiUses[p.ai.aiUse])+'</span>':'')+'</div></div></div>'
  const meta='<div class="homePostMeta"><div class="homeMetaGrid"><a class="title homePostTitle" href="'+href+'">'+e(p.title)+'</a><div class="audience homePostFacts">'+(p.article?'':'<div data-viewers="'+e(p.id)+'"></div>')+'<time datetime="'+e(date)+'">'+e(age(p.created))+'</time></div></div></div>'
  const host=p.externalUrl?linkHost(p.externalUrl):''
  const story='<a class="storyCard'+(host?' linkStoryCard':'')+'" href="'+href+'"><strong>'+e(host?(host==='x.com'?'X POST':'LINK')+' · '+host:'ARTICLE · '+(p.minutes||1)+' MIN READ')+'</strong><span>'+e((p.description||'').slice(0,240))+'</span><b>'+(host?'View post &amp; discussion →':'Read article →')+'</b></a>'
  const video='<div class="media'+(p.short?' portrait':'')+'" id="slot-'+e(p.id)+'"><a class="thumb" href="'+href+'" aria-label="Play '+e(p.title)+'"><img loading="lazy" src="'+e(p.art||thumb(p))+'" alt="">'+play+'<em>'+e(p.category)+'</em></a></div>'
  return '<div class="clip homeClip'+(p.article?' homeArticle':'')+'" data-home-first-card>'+ creatorHeader+(p.article?story:video)+meta+'<div class="homeCommentArea"><div class="discussion homeFirstActions"><a class="threadToggle" href="'+href+'?comments='+e(p.id)+'">'+comment+'<span class="threadLabel">View comments</span></a><a class="homeFirstMenu" href="'+href+'" aria-label="Open post actions">⋮</a></div></div></div>'
 }).join('')
}
export function homeFirstShell(html:string,feed?:string){
 const selected=tabs.some(([key])=>key===feed)?feed:'all'
 const buttons=tabs.map(([key,label])=>'<button data-section="'+key+'" aria-pressed="'+(key===selected)+'">'+label+'</button>').join('')
 const search='<div class="lookup homeLookup" hidden><div class="homeSearchField"><input id="videoSearch" type="search" placeholder="Search posts or creators" aria-label="Search Home posts or creators" maxlength="160" autocomplete="off"><button id="clearHomeSearch" type="button" aria-label="Clear search" hidden>×</button></div><section id="homeSearchResults" aria-label="Search results"><p id="homeSearchStatus" role="status" aria-live="polite">Find posts, creators or game-related content.</p><div id="homeSearchCreators"></div><div id="homeSearchPosts"></div><button id="homeSearchMore" type="button" hidden>Show more posts</button></section></div>'
 const loading='<div id="homeLoading" role="status" aria-live="polite"><span id="homeLoadingText" class="visuallyHidden">Loading feed…</span><div class="homeLoadingCards" aria-hidden="true">'+Array.from({length:2},()=>'<div class="homeLoadingCard"><div class="homeLoadingMeta"><div class="homeLoadingAvatar"></div><div class="homeLoadingLines"><i></i><i></i></div></div><div class="homeLoadingMedia"></div><div class="homeLoadingTitle"><i></i><i></i></div><div class="homeLoadingComment"></div></div>').join('')+'</div><div class="homeLoadingSlow"><p>Taking longer than expected.</p><a href="" class="homeLoadRetry">Retry feed</a></div></div>'
 // Mark before first paint: a browser sees one ranked feed, never the public
 // SEO/no-script fallback followed by a personalized replacement.
 const boot='<script>document.documentElement.dataset.homeLoading="true";window.aempyHomeLoadWatchdog=setTimeout(function(){if(document.documentElement.dataset.homeLoading){document.documentElement.dataset.homeLoadSlow="true";var status=document.getElementById("homeLoadingText");if(status)status.textContent="Feed is taking longer than expected.";}},25000);</script>'
 const bar='<div class="homeFeedHeader"><h1 id="heading" class="visuallyHidden">Gaming videos and creators</h1><div class="homePrimary"><div id="sections" role="navigation" aria-label="Home feed">'+buttons+'</div><span id="homeScope" hidden></span></div><p id="homeFeedNote" role="status" hidden></p><div id="socialBar"></div>'+search+'</div>'
 const bottom='<nav class="homeBottomNav" aria-label="Main navigation"><a href="/" aria-current="page">'+home+'<span>Home</span></a><a href="/discover">'+discover+'<span>Discover</span></a><a href="/create" class="homeMobileCreate">'+post+'<span>Post</span></a><a href="/communities">'+people+'<span>Communities</span></a><a href="/notifications">'+bell+'<span>Notifications</span></a></nav>'
 return html.replace('<html lang="en">','<html lang="en" class="homeFeedPage"><head>'+boot)
  .replace('<header>','</head><body class="cleanHome"><header><a class="mobileProfileTrigger" href="/account" aria-label="Open account menu">'+profile+'</a>')
  .replace('<a class="memberLink"','<a class="homeCreate" href="/create">'+post+'<span>Post</span></a><a class="memberLink"')
  .replace('<button class="search"','<button id="homeRefresh" type="button" aria-label="Refresh feed" title="Refresh feed" disabled>'+glyph('M20 11a8 8 0 1 0-2.4 5.7M20 4v7h-7')+'</button><button class="search" aria-expanded="false"')
  .replace(/ onclick="document.getElementById\('videoSearch'\).focus\(\)"/,'')
  .replace('<div id="sections"></div>','')
  .replace('<div class="bar"><h1 id="heading">Gaming videos and creators</h1><div id="socialBar"></div><div id="layouts"></div></div>',()=>bar)
  .replace('<div id="categories"></div>','')
  .replace('<div class="lookup"><input id="videoSearch" type="search" placeholder="Search posts, games, channels" aria-label="Search posts, games or channels"></div>','')
  .replace('<div id="videos">',()=>loading+'<div id="videos" class="list">')
  .replace('</main>','</main>'+bottom+'<button id="homeNewPosts" type="button" aria-live="polite" hidden></button><div id="homePullStatus" role="status" hidden></div>')
  .replace('</html>','</body></html>')
}
// Render-blocking styles must all be in the head; footer styles used to
// arrive after the feed had already started painting.
export function homeHeadStyles(html:string){
 const styles:string[]=[]
 html=html.replace(/<link rel="stylesheet" href="[^"]+">/g,link=>{styles.push(link);return ''})
 return html.replace('</head>',()=>styles.join('\n')+'\n</head>')
  // A freshly deployed shell and its mount code must be from the same release.
  .replaceAll('/gallery/videos.css"','/gallery/videos.css?v=home-feed-ready-20270101"')
  .replaceAll('/gallery/videos.js"','/gallery/videos.js?v=home-feed-ready-20270101"')
}
