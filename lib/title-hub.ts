import {mediaTitles,mediaPath,mediaType,type MediaTitle} from './media-directory'
import {htmlEscape as e} from './gallery-seo'
import {ratingMarkup,titleRatingId} from './rating-markup'
import {gameSocialActions} from './game-hub'
import type {PublicPost} from './gallery-posts'
import coverData from '../app/entertainment/cover-art.json'

type CoverSource={url:string;sourceUrl:string;provider:string;width:number;height:number}
const covers=coverData.covers as Record<string,CoverSource>
export const titleCover=(title:MediaTitle)=>Object.hasOwn(covers,title.id)?covers[title.id]:undefined
function portrait(title:MediaTitle,small=false){
 const source=titleCover(title),initials=title.name.split(/\s+/).slice(0,3).map(w=>w[0]).join('').toUpperCase()
 return '<span class="'+(small?'gameSimilarArt':'gameCover')+' portrait" aria-hidden="true"><span class="gameArtFallback">'+e(initials)+'</span>'+(source?'<img class="mediaCoverImage" src="'+e(source.url)+'" alt="" '+(small?'loading="lazy"':'fetchpriority="high"')+' decoding="async" referrerpolicy="no-referrer">':'')+'</span>'
}
export function titleHub(title:MediaTitle,posts:PublicPost[],available:boolean){
 const source=titleCover(title),count=available&&posts.length?posts.length+' '+(posts.length===1?'post':'posts')+' on Aempy':''
 const facts=[source?.provider||title.sourceName,mediaType(title),title.year].filter(Boolean)
 const header='<section class="gameBanner gameHubHero mediaHero" aria-labelledby="gameTitle">'+portrait(title)+'<div class="gameIdentity"><h1 id="gameTitle">'+e(title.name)+'</h1><p class="gameByline">'+facts.map(e).join(' <span aria-hidden="true">·</span> ')+'</p>'+(title.genres.length?'<div class="gamePills">'+title.genres.slice(0,2).map(genre=>'<span>'+e(genre)+'</span>').join('')+'</div>':'')+'<p id="gamePostCount" aria-live="polite" class="gamePostCount"'+(count?'':' hidden')+'>'+e(count)+'</p><a class="gameAboutLink" href="#gameAbout">About the title →</a></div></section><div class="gameRatingRow" id="gameCommunityRating" aria-label="Community rating" hidden><div class="gameRatingIntro"><h2>Community rating</h2><p>Would you recommend this title?</p></div>'+ratingMarkup(titleRatingId(title.id),title.name)+'<p id="gameRatingNotice" class="gameVoteSrOnly" role="status">One vote per signed-in member.</p></div>'+gameSocialActions(title.id,title.name,source?.url,'show')
 // Source attribution remains in the reference information and structured
 // metadata, but there are no outbound official-site buttons in the feed.
 const about='<details id="gameAbout" class="directoryFacts gameSideCard mediaAbout gameAboutDisclosure"'+(!posts.length?' open':'')+'><summary><strong>About the title</strong><span aria-hidden="true">›</span></summary><div class="gameAboutBody"><p class="gameSummary">'+e(title.description)+'</p><dl><div><dt>Type</dt><dd>'+e(mediaType(title))+'</dd></div>'+(title.year?'<div><dt>Release year</dt><dd>'+e(title.year)+'</dd></div>':'')+(title.genres.length?'<div><dt>Genres</dt><dd>'+e(title.genres.join(', '))+'</dd></div>':'')+'</dl><details class="gameSources"><summary>Sources &amp; availability</summary><p class="directorySource">Reference: '+e(title.sourceName)+' · Checked <time datetime="'+e(title.checked)+'">'+e(title.checked)+'</time>.</p>'+(source?'<p class="directorySource">Cover artwork: '+e(source.provider)+'.</p>':'')+'<p class="directorySource">Reference listing only, not a stream or a guarantee of regional availability.</p></details></div></details>'
 const related=mediaTitles.filter(t=>t.id!==title.id&&t.anime===title.anime&&t.genres.some(g=>title.genres.includes(g))).sort((a,b)=>Number(b.format===title.format)-Number(a.format===title.format)||b.genres.filter(g=>title.genres.includes(g)).length-a.genres.filter(g=>title.genres.includes(g)).length).slice(0,4)
 const similar='<section id="gameSimilar" class="gameSideCard gameSimilar" aria-labelledby="gameSimilarTitle"><h2 id="gameSimilarTitle">Related titles</h2>'+(related.length?'<div class="gameSimilarList">'+related.map(t=>'<a class="gameSimilarLink" href="'+e(mediaPath(t))+'">'+portrait(t,true)+'<span><strong>'+e(t.name)+'</strong><small>'+e(mediaType(t))+(t.year?' · '+e(t.year):'')+'</small></span><span aria-hidden="true">›</span></a>').join('')+'</div>':'')+'<a class="gameBrowseMore" href="'+(title.anime?'/entertainment/anime':'/entertainment/movies')+'">Explore more '+(title.anime?'anime':'movies')+' →</a></section>'
 return {header,about,similar,empty:''}
}
