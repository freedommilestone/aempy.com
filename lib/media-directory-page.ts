import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {galleryFeed} from './gallery-feed'
import {contentAllowed,type Audience} from './age'
import {readPublicCatalog,postPath,thumb,type PublicPost} from './gallery-posts'
import {rankedGamePosts,readDiscoverEngagement} from './discover-content'
import {mediaTitles,mediaScope,mediaById,mediaPath,mediaType,type MediaTitle} from './media-directory'
import {canonical,htmlEscape as e,seoHtml,publicPages} from './gallery-seo'
import {ratingMarkup,titleRatingId} from './rating-markup'
import {withGalleryFooter} from './gallery-footer'
import coverData from '../app/entertainment/cover-art.json'
type Scope='all'|'anime'|'movies'
const scopes={all:{label:'All titles',heading:'Entertainment',path:'/discover/watch'},anime:{label:'Anime',heading:'Anime',path:'/entertainment/anime'},movies:{label:'Movies',heading:'Movies',path:'/entertainment/movies'}}
export const entertainmentNavigation='<nav class="discoverWorlds" aria-label="Discover content"><a href="/discover">What to play</a><a href="/discover/watch" aria-current="page">What to watch</a></nav>'
export function entertainmentTabs(active:Scope|'ai'){
 const label=active==='ai'?'AI originals':scopes[active].label
 return '<details id="entertainmentCategoryPicker" class="discoverPlatformPicker"><summary aria-label="Choose Entertainment category"><span>'+e(label)+'</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><nav class="discoverTabs platformTabs mediaTabs" aria-label="Entertainment sections">'+Object.entries(scopes).map(([k,s])=>'<a href="'+s.path+'"'+(k===active?' aria-current="page"':'')+'>'+s.label+'</a>').join('')+'<a href="/entertainment/ai"'+(active==='ai'?' aria-current="page"':'')+'>AI originals</a></nav></details>'
}
export const entertainmentFilterIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M7 12h10m-7 5h4"/></svg>'
const starIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 3 6 6.6 1-4.8 4.7 1.1 6.6-5.9-3.1-5.9 3.1 1.1-6.6L2.4 10l6.6-1z"/></svg>'
type CoverSource={url:string;sourceUrl:string;provider:string;kind:string;width:number;height:number}
const covers=coverData.covers as Record<string,CoverSource>
const coverFor=(t:MediaTitle)=>Object.hasOwn(covers,t.id)?covers[t.id]:undefined
function coverImage(t:MediaTitle){
 const c=coverFor(t)
 // These are linked, source-matched title images. A neutral card remains
 // underneath; no image is generated or misrepresented as a real poster.
 return c?'<img class="mediaCoverImage" src="'+e(c.url)+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="'+c.width+'" height="'+c.height+'">':''
}
const initial=(t:MediaTitle)=>t.name.split(/\s+/).slice(0,3).map(x=>x[0]).join('').toUpperCase()
const art=(t:MediaTitle)=>'<span class="mediaArt'+(t.anime?' animeArt':' filmArt')+'" aria-hidden="true"><small>'+e(t.anime?'ANIME':'FILM')+'</small><strong>'+e(initial(t))+'</strong>'+coverImage(t)+'</span>'
const artTone=(t:MediaTitle)=>t.genres.some(g=>/science fiction|space/i.test(g))?'cosmic':t.genres.some(g=>/fantasy|adventure/i.test(g))?'forest':t.genres.some(g=>/action|thriller|crime/i.test(g))?'ember':t.anime?'violet':'ocean'
const browseArt=(t:MediaTitle)=>'<span class="mediaBrowseArt '+artTone(t)+'" aria-hidden="true"><span class="mediaArtGraphic"></span><strong>'+e(initial(t))+'</strong><small>Aempy title card</small>'+coverImage(t)+'</span>'
// Editorial selections and visibly labeled sample sponsorship inventory.
// Real entertainment campaigns are not sold or counted as paid impressions yet.
const watchFeatures=[{id:'one-piece',sample:false},{id:'jujutsu-kaisen',sample:true},{id:'toy-story',sample:false},{id:'spirited-away',sample:false}]
const watchSponsorExamples=[{id:'howls-moving-castle',sample:true},{id:'one-punch-man',sample:true},{id:'death-note',sample:true}]
function watchShelf(id:string,title:string,examples:{id:string;sample:boolean}[],description:string){
 const tiles=examples.flatMap(entry=>{
  const t=mediaById(entry.id);if(!t)return []
  const label=entry.sample?'Sample placement · Not paid':'Featured'
  return ['<a class="mediaFeatureCard '+artTone(t)+'" href="'+e(mediaPath(t))+'"'+(entry.sample?' data-sample-placement="true" data-nosnippet':'')+'><span class="mediaFeaturePoster" aria-hidden="true">'+browseArt(t)+'</span><span class="mediaFeatureShade" aria-hidden="true"></span><small class="featureDisclosure">'+label+'</small><div class="featureCopy"><strong>'+e(t.name)+'</strong><span class="featurePitch">'+e([mediaType(t),t.year,...t.genres.slice(0,1)].filter(Boolean).join(' · '))+'</span><b>Explore title →</b></div></a>']
 }).join('')
 if(!tiles)return ''
 return '<section class="mediaFeatureShelf" data-media-feature-shelf aria-labelledby="'+id+'Title"><div class="discoverSponsoredHead"><div><h2 id="'+id+'Title">'+e(title)+'</h2><p>'+e(description)+'</p></div><a class="discoverSponsorLink" href="/ads?new=entertainment">Promote a title</a></div><div class="mediaFeatureRail" id="'+id+'Rail" role="region" aria-label="'+e(title)+' carousel" tabindex="0">'+tiles+'</div><div class="mediaFeatureNav discoverCarouselNav" hidden><button type="button" data-media-feature-dir="-1" aria-label="Previous '+e(title.toLowerCase())+'">‹</button><button type="button" data-media-feature-dir="1" aria-label="Next '+e(title.toLowerCase())+'">›</button></div></section>'
}
type TitleContent={p:PublicPost;score:number}
function tile(t:MediaTitle,content?:TitleContent,browsing=false){
 const top=content,p=top?.p,cover=coverFor(t)
 const preview=p?'<div class="mediaTopVideo"><small class="mediaTopLabel">'+(top!.score>0?'Top video':'Creator video')+'</small><a class="mediaPostPreview" href="'+e(postPath(p))+'"><span class="mediaPreviewImage"><img src="'+e(thumb(p))+'" alt="" loading="lazy" decoding="async"><span class="discoverVideoPlay" aria-hidden="true"></span></span><span class="mediaPreviewText"><strong>'+e(p.title)+'</strong><small>'+e(p.channelLabel||p.channel)+'</small></span></a></div>':''
 const attrs=' data-media-card data-id="'+e(t.id)+'" data-search="'+e([t.name,...t.aliases,...t.genres,mediaType(t),t.sourceName,cover?.provider||'',t.year||''].join(' | '))+'" data-genre="'+e(t.genres.join('|'))+'" data-year="'+e(t.year||'')+'" data-name="'+e(t.name)+'"'
 if(browsing)return '<article class="mediaTitleTile mediaBrowseRow"'+attrs+'><a class="mediaBrowseCover" href="'+mediaPath(t)+'" aria-label="'+e(t.name)+'">'+browseArt(t)+'</a><div class="mediaBrowseDetails"><a class="mediaTitleLink" href="'+mediaPath(t)+'"><span class="mediaTitleInfo"><strong>'+e(t.name)+'</strong><small>'+e([mediaType(t),t.year,...t.genres.slice(0,1)].filter(Boolean).join(' · '))+'</small>'+'</span></a>'+ratingMarkup(titleRatingId(t.id),t.name,true)+'<div class="discoverPlayers" data-show-viewers="show:'+e(t.id)+'" hidden></div></div>'+preview+'</article>'
 return '<article class="mediaTitleTile"'+attrs+'><a class="mediaTitleLink" href="'+mediaPath(t)+'">'+art(t)+'<span class="mediaTitleInfo"><strong>'+e(t.name)+'</strong><small>'+e([mediaType(t),t.year,...t.genres.slice(0,1)].filter(Boolean).join(' · '))+'</small></span></a><button class="discoverStar" data-media-save="'+e(t.id)+'" type="button" aria-pressed="false" aria-label="Save '+e(t.name)+'">'+starIcon+'</button></article>'
}
async function shell(content:string,info:{path:string;title:string;description:string;schema?:unknown;noindex?:boolean},status=200,personal=false,audience?:Audience){
 const home=await readFile(path.join(process.cwd(),'public/gallery/index.html'),'utf8')
 let header=home.slice(home.indexOf('<header>'),home.indexOf('</header>')+9).replace('>Discover<',' aria-current="page">Discover<').replace('location.reload()', "location.href='/'")
 const browsing=Object.values(scopes).some(scope=>scope.path===info.path)
 const mainDiscover=info.path==='/discover/watch'
 if(mainDiscover)header=header.replace('<header>','<header class="discoverPageHeader">').replace('</button>','</button><h1 class="discoverPageTitle">Discover</h1>')
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Entertainment | Aempy</title><link rel="stylesheet" href="/gallery/style.css"><link rel="stylesheet" href="/gallery/post-navigation.css"><link rel="stylesheet" href="/gallery/discover.css"><link rel="stylesheet" href="/gallery/entertainment.css"><link rel="stylesheet" href="/gallery/media-directory.css"><link rel="stylesheet" href="/gallery/discover-players.css"><link rel="stylesheet" href="/gallery/interests.css"></head><body class="cleanPost entertainmentPage"><header-placeholder></header-placeholder><main class="discoverMain entertainmentMain mediaDirectory'+(browsing?' discoverDirectory mediaBrowse':'')+(mainDiscover?' discoverPageMain':'')+'">'+content+'</main><!--site-footer--><script src="/gallery/post-navigation.js"></script><script src="/gallery/media-directory.js"></script><script src="/gallery/discover-players.js?v=community-membership-20270101"></script><script src="/gallery/directory-ratings.js"></script><script>window.setupDirectoryRatings({endpoint:"/entertainment/ratings",scope:"titles",readOnly:'+String(browsing)+'})</script></body></html>'
 return new Response(seoHtml(await withGalleryFooter(html.replace('<header-placeholder></header-placeholder>',header),audience),info),{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':personal?'private, no-store':'public, max-age=60, s-maxage=300',...(personal?{'Vary':'Cookie, Authorization'}:{}),...(info.noindex?{'X-Robots-Tag':'noindex, follow'}:{})}})
}
export async function mediaDirectoryPage(scope:Scope='all',audience:Audience='guest'){
 const titles=mediaScope(scope),section=scopes[scope],info=publicPages[section.path],genres=[...new Set(titles.flatMap(t=>t.genres))].sort()
 const [catalog,engagement]=await Promise.all([readPublicCatalog(),readDiscoverEngagement()])
 const eligible=catalog.posts.filter(p=>!p.art&&!p.ai&&p.mediaTitleId&&contentAllowed(p,audience))
 const ranked=rankedGamePosts(eligible,engagement.activity,engagement.views)
 const byTitle=new Map<string,TitleContent>()
 for(const r of ranked){const id=r.p.mediaTitleId!;if(!r.p.article&&!byTitle.has(id))byTitle.set(id,r)}
 const ordered=[...titles].sort((a,b)=>Number(byTitle.has(b.id))-Number(byTitle.has(a.id)))
 const schema={'@context':'https://schema.org','@type':'CollectionPage',name:info.title,description:info.description,url:canonical(section.path),mainEntity:{'@type':'ItemList',numberOfItems:titles.length,itemListElement:ordered.map((t,i)=>({'@type':'ListItem',position:i+1,name:t.name,url:canonical(mediaPath(t))}))}}
 const content=(scope==='all'?'':'<div class="discoverHeading"><div><h1>'+e(section.heading)+'<span>.</span></h1><p>Find anime, movies and original shows, plus creator videos and reviews.</p></div></div>')+entertainmentNavigation+'<noscript><nav class="discoverTabs"><a href="/discover/watch">All titles</a><a href="/entertainment/anime">Anime</a><a href="/entertainment/movies">Movies</a><a href="/entertainment/ai">AI originals</a></nav></noscript>'+
 '<div id="mediaSearchPanel" class="discoverSearchPanel browseSearchPanel" role="region" aria-label="Search and filter entertainment" hidden><div class="discoverQuickSearch"><div class="discoverSearch"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input id="mediaSearch" type="search" placeholder="Search titles" aria-label="Search entertainment titles" role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-expanded="false" aria-controls="mediaSuggestions" autocomplete="off" maxlength="160"><button id="clearMediaSearch" type="button" aria-label="Clear search" hidden>×</button></div><button id="mediaFilterDone" type="button" aria-label="Done searching">Done</button></div><div id="mediaSuggestions" class="discoverSuggestions" role="listbox" aria-label="Title suggestions" hidden></div><span id="mediaSuggestionStatus" class="discoverSrOnly" role="status" aria-live="polite"></span>'+
 '<div class="discoverControlBar">'+entertainmentTabs(scope)+'<button type="button" id="toggleMediaFilters" aria-controls="mediaFilters" aria-expanded="false">Filters <span id="mediaFilterCount" hidden></span></button><button type="button" id="mediaFilterClear" hidden>Clear</button></div>'+
 '<div id="mediaFilters" class="discoverFilters" hidden><div class="discoverFilterFields mediaFilterFields"><label>Genre<select id="mediaGenre"><option value="">All genres</option>'+genres.map(g=>'<option>'+e(g)+'</option>').join('')+'</select></label><label>Sort<select id="mediaSort"><option value="featured">Featured</option><option value="name">Name A–Z</option><option value="newest">Release year</option></select></label></div><button class="discoverWatchlist" type="button" id="mediaSaved" aria-label="Saved titles" aria-pressed="false" hidden>'+starIcon+'<span>Saved titles</span><span id="mediaWatchlistCount"></span></button></div></div>'+
 (scope==='all'?watchShelf('featuredTitles','Featured titles',watchFeatures,'Selected titles · Includes sponsorship examples'):'')+'<div class="discoverListHeading"><div><h2 id="mediaTitle">'+e(section.label)+'</h2><p id="mediaRefine" hidden></p></div><span id="mediaCount" aria-live="polite">'+titles.length+' titles</span></div><p id="gameRatingNotice" class="discoverSrOnly" role="status">Community ratings</p>'+(catalog.available?'':'<p class="discoverPostNotice">Creator posts are temporarily unavailable. Titles are still available.</p>')+'<div id="mediaCards" class="mediaTitleGrid">'+ordered.map(t=>tile(t,byTitle.get(t.id),true)).join('')+'</div><div id="mediaEmpty" class="entertainmentEmpty" hidden><h2>No matching titles</h2><p>Try a different title or genre.</p><button id="mediaReset" class="entertainmentSecondary">Clear filters</button></div><button id="mediaMore" class="entertainmentMore" type="button" hidden>Show more titles</button>'+(scope==='all'?watchShelf('sponsoredTitles','Sponsored titles',watchSponsorExamples,'Example placements · No paid sponsorship'):'')+'<details class="discoverExpandable discoverData"><summary>Directory information</summary><div class="discoverSources"><span>Reference listings, not streaming access. Creator posts must be original or authorized. Votes are Aempy community ratings; only eligible public content appears. Linked promotional title artwork is credited to its official source. Neutral title cards are used where source-matched artwork is unavailable.</span><a href="/entertainment/directory.json">Public directory data (JSON)</a><a href="/entertainment/ai">Browse AI originals →</a></div></details><section class="discoverSubmitSection"><a href="/create?topic=entertainment&amp;type=video" class="discoverSubmitCard"><div><strong>Share a review or clip</strong><small>Help others decide what to watch.</small></div><span class="discoverSubmitAction">Post →</span></a></section>'
 return shell(content,{path:section.path,...info,schema},200,true,audience)
}
export async function mediaTitlePage(id:string,audience:Audience='guest',gameSort:'popular'|'recent'='popular'){
 const title=mediaById(id)
 if(!title)return shell(entertainmentNavigation+'<div class="entertainmentEmpty"><h1>Title unavailable</h1><a href="/discover/watch">Browse Entertainment →</a></div>',{path:'/entertainment/title/'+encodeURIComponent(id),title:'Title unavailable | Aempy',description:'This entertainment title is not listed.',noindex:true},404)
 return galleryFeed({kind:'media',id,audience,gameSort})
}
