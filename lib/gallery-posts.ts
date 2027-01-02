import {publicPostLinks,linkHost,type PostLinks} from './post-links'
import {sourceName} from './post-identity'
import {decorateProfiles,profileIdFromPost} from './public-profile'
import {get} from '@/lib/private-storage'
import {hiddenPost,readVisibility,ageSuitable} from './post-moderation'
import curated from './curated-posts.json'
import {mediaById} from './media-directory'
import {publicAI,aiKinds,aiUses,type AIPost} from './entertainment'
import {canonical,htmlEscape as e,summary} from './gallery-seo'

export type PublicPost=PostLinks&{id:string;title:string;channel:string;game:string;category:string;created:number;article?:boolean;short?:boolean;description?:string;summary?:string;sourceTitle?:string;tags?:string[];art?:string;minutes?:number;ai?:AIPost;mediaTitleId?:string;profileId?:string;username?:string;sourceChannel?:string;channelLabel?:string;channelAvatar?:string;ageSuitable?:boolean}
type StoredPost=PublicPost&{owner:string;accountOwner?:string;reports:string[]}
import {discoverGames,normalizeGame,DiscoverGame} from './discover-catalog'
export const gamePages=discoverGames
export const curatedPosts:PublicPost[]=curated
export const postPath=(p:PublicPost)=>(p.article?'/articles/':'/watch/')+p.id
export const channelPath=(name:string)=>'/channel/@'+encodeURIComponent(name)
export const creatorPath=(p:Pick<PublicPost,'channel'|'profileId'>)=>p.profileId?'/profile/'+p.profileId:channelPath(p.channel)
export function creatorAvatar(p:PublicPost){
 const name=p.channelLabel||(p.username?'@'+p.username:p.channel)
 const avatar=p.channelAvatar?'<span class="avatar"><img src="'+e(p.channelAvatar)+'" alt="" width="40" height="40" style="width:100%;height:100%;object-fit:cover;border-radius:50%"></span>':'<span class="avatar" style="--h:'+((p.channel.charCodeAt(0)*17+p.channel.length*53)%360||0)+'">'+e(name.split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase())+'</span>'
 return '<a class="watchAvatarLink" href="'+e(creatorPath(p))+'" aria-label="'+e('Open '+name+(p.profileId?' public profile':' YouTube source profile'))+'">'+avatar+'</a>'
}

export const gameMatch=(p:PublicPost,game:DiscoverGame)=>!p.ai&&!p.mediaTitleId&&game.aliases.includes(normalizeGame(p.game))
export const thumb=(p:PublicPost)=>p.article?canonical('/og.png'):p.art?canonical(p.art):'https://i.ytimg.com/vi/'+p.id+'/hqdefault.jpg'
export const player=(p:PublicPost)=>'https://www.youtube-nocookie.com/embed/'+p.id
export const postDescription=(p:PublicPost)=>summary((p.article?p.summary?.trim():undefined)||p.description?.trim()|| (p.article?p.title+' by '+(p.channelLabel||p.channel)+' on Aempy.':'Watch '+p.title+' by '+(p.channelLabel||p.channel)+' — '+p.game+' '+p.category.toLowerCase()+' on Aempy.'),200)
export const postTitle=(p:PublicPost)=>p.article?p.title+' | Aempy':p.title+(p.title.toLowerCase().includes(p.game.toLowerCase())?'':' — '+p.game)+' | '+(p.channelLabel||p.channel)+' | Aempy'

export async function readPublicCatalog(){
 // Read the two independent documents concurrently. Moderation still fails
 // closed; the post payload is never exposed without successful decisions.
 const [visibility,records]=await Promise.allSettled([readVisibility(),get('community/videos.json',{access:'private',useCache:false})])
 if(visibility.status!=='fulfilled')return {posts:[],community:[],available:false,moderationAvailable:false}
 const moderation=visibility.value
 let posts:PublicPost[]=[]
 let available=true
 try{
  // Only public fields are copied. Owner identifiers, report lists, and payment data never enter HTML or sitemaps.
  if(records.status!=='fulfilled')throw records.reason
  const result=records.value
  const stored:StoredPost[]=result?.stream?await new Response(result.stream).json():[]
  posts=stored.filter(p=>Array.isArray(p.reports)&&!hiddenPost(p.id,p.reports.length,moderation)&&/^[\w-]{11}$/.test(p.id)&&typeof p.title==='string'&&typeof p.channel==='string'&&typeof p.game==='string'&&typeof p.category==='string'&&Number.isFinite(p.created)).map(p=>({
   id:p.id,...publicPostLinks(p),title:p.title,channel:p.channel,ageSuitable:ageSuitable(p,moderation),...(profileIdFromPost(p)?{profileId:profileIdFromPost(p)}:{}),game:p.game,category:p.category,created:p.created,...(sourceName(p.sourceChannel)?{sourceChannel:sourceName(p.sourceChannel)}:{}),article:p.article===true,short:p.short===true,
   description:typeof p.description==='string'?p.description:'',...(p.article&&typeof p.summary==='string'?{summary:p.summary}:{}),...(typeof p.sourceTitle==='string'?{sourceTitle:p.sourceTitle}:{}),tags:Array.isArray(p.tags)?p.tags.filter(t=>typeof t==='string'):[],minutes:p.article?Math.ceil((p.description||'').split(/\s+/).length/220):undefined,...(mediaById(p.mediaTitleId)?{mediaTitleId:p.mediaTitleId}:{}),...(publicAI(p.ai)?{ai:publicAI(p.ai)}:{})
  }))
  posts=await decorateProfiles(posts)
 }catch{available=false}
 const ids=new Set(posts.map(p=>p.id))
 return {posts:[...posts,...curatedPosts.filter(p=>!ids.has(p.id)&&!hiddenPost(p.id,0,moderation)).map(p=>({...p,ageSuitable:ageSuitable(p,moderation)}))],community:posts,available,moderationAvailable:true}
}
export async function detailsFor(post:PublicPost){
 if(!post.art)return post
 try{
  const blob=await get('editorial/'+post.id+'.json',{access:'private',useCache:false})
  const data=blob?.stream?await new Response(blob.stream).json():{}
  return {...post,description:typeof data.description==='string'?data.description:undefined,tags:Array.isArray(data.tags)?data.tags.filter((t:unknown)=>typeof t==='string'):[]}
 }catch{return post}
}
export function postSchema(post:PublicPost){
 const url=canonical(postPath(post)),date=new Date(post.created).toISOString()
 const person={'@type':'Person',name:post.channelLabel||post.channel,url:canonical(creatorPath(post))}
 const common={name:post.title,description:postDescription(post),url}
 if(post.externalUrl)return {'@context':'https://schema.org','@type':'WebPage',...common,datePublished:date,mainEntity:{'@type':'SocialMediaPosting',headline:post.title,text:post.description,author:person,datePublished:date,url,sharedContent:{'@type':'WebPage',url:post.externalUrl}}}
 return post.article?{'@context':'https://schema.org','@type':'Article',headline:post.title,description:postDescription(post),datePublished:date,author:person,publisher:{'@type':'Organization',name:'Aempy',url:canonical('/')},mainEntityOfPage:url}:
 {'@context':'https://schema.org','@type':'WebPage',...common,datePublished:date,mainEntity:{'@type':'VideoObject',name:post.title,description:postDescription(post),thumbnailUrl:thumb(post),embedUrl:player(post),url,...(post.ai?{publisher:person,creditText:'Creator-disclosed '+aiUses[post.ai.aiUse]+'; YouTube source '+post.ai.sourceChannel,...(post.ai.seriesId?{isPartOf:{'@type':'CreativeWorkSeries',name:post.ai.seriesTitle,url:canonical('/series/'+post.ai.seriesId)}}:{})}:post.sourceChannel?{publisher:person,creator:{'@type':'Organization',name:post.sourceChannel},creditText:'YouTube source '+post.sourceChannel}:{creator:person})}}
 // The Aempy posting date is not the original YouTube upload date. Do not fabricate uploadDate or duration.
}
const videoPlayMark='<span class="aempyPlayMark" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M7.5 5.3a1.4 1.4 0 0 1 2.1-1.2l11.3 6.7a1.4 1.4 0 0 1 0 2.4L9.6 19.9a1.4 1.4 0 0 1-2.1-1.2z"/></svg></span>'
export function cards(posts:PublicPost[],max=30){
 return posts.slice(0,max).map(p=>'<div class="seoClip"><a class="seoThumb" href="'+e(postPath(p))+'" aria-label="'+e((p.article?'Read ':'Play ')+p.title)+'">'+(p.article?'<span>'+(p.externalUrl?'Link':'Article')+'</span>':'<img src="'+e(thumb(p))+'" alt="" loading="lazy" width="480" height="270">'+videoPlayMark)+'</a><div class="seoClipText"><a href="'+e(postPath(p))+'"><strong>'+e(p.title)+'</strong></a><div><a href="'+e(creatorPath(p))+'">'+e(p.channelLabel||p.channel)+'</a> · '+e(p.game)+'</div></div></div>').join('')
}
export function outboundLinks(post:PostLinks){
 const links=publicPostLinks(post)
 return [links.externalUrl,links.relatedUrl].map((url,i)=>url?'<a class="postExternalLink" href="'+e(url)+'" target="_blank" rel="ugc nofollow noopener" referrerpolicy="strict-origin-when-cross-origin"><span><small>'+(i===0?(linkHost(url)==='x.com'?'Original post on X':'Original source'):'Related website')+'</small><strong>'+e(linkHost(url))+'</strong></span><span aria-hidden="true"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg></span></a>':'').join('')
}
export function watchFallback(post:PublicPost,related:PublicPost[],origin:string){
 const date=new Date(post.created).toISOString(),link=postPath(post),poster=postDescription(post)
 const details='<div id="videoDetails"><details class="watchDescriptionDisclosure"><summary><strong>Description</strong><span class="videoDescriptionArrow" aria-hidden="true">›</span></summary><div class="watchDescriptionBody"><p class="seoDescription">'+e(post.description||poster)+'</p><a href="/report/'+e(post.id)+'">Report post</a></div></details></div>'
 const ai=post.ai?'<div class="aiPostDisclosure"><strong>'+e(aiUses[post.ai.aiUse])+' · '+e(aiKinds[post.ai.type])+'</strong> <span>Creator disclosed AI use · YouTube source: '+e(post.ai.sourceChannel)+'</span>'+(post.ai.seriesId?'<a href="/series/'+e(post.ai.seriesId)+'">'+e(post.ai.seriesTitle)+' · Episode '+e(post.ai.episode)+' →</a>':'')+'</div>':post.sourceChannel?'<p class="aiPostDisclosure">YouTube source: '+e(post.sourceChannel)+'</p>':''
 const sourceTitle=post.sourceTitle?'<p class="aiPostDisclosure">Original video title: '+e(post.sourceTitle)+'</p>':''
 const media=post.article?'':'<div class="media'+(post.short?' portrait':'')+'"><iframe src="'+e(player(post)+'?autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1&origin='+encodeURIComponent(origin))+'" title="'+e(post.title)+'" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>'
 return '<div class="watchPrimary seoWatch" data-ssr-id="'+e(post.id)+'"><div class="watchBody">'+media+'<div class="watchMetaGrid"><h1>'+e(post.title)+'</h1><div class="watchMetaLine"><time datetime="'+e(date)+'">'+e(date.slice(0,10))+'</time> · '+(mediaById(post.mediaTitleId)?'<a href="/entertainment/title/'+e(post.mediaTitleId)+'">'+e(post.game)+'</a>':e(post.game))+'</div><div class="watchCreatorRow">'+creatorAvatar(post)+'<a class="watchChannelLink" href="'+e(creatorPath(post))+'">'+e(post.channelLabel||post.channel)+'</a>'+(post.username?'<span class="publicIdentityLink">@'+e(post.username)+'</span>':'')+'</div></div><div class="watchTextArea">'+ai+sourceTitle+(post.article?'<p class="articleText">'+e(post.description||poster)+'</p>'+outboundLinks(post)+'<a href="/report/'+e(post.id)+'">Report post</a>':'')+'</div></div>'+(post.article?'':details+outboundLinks(post))+'<div class="seoRelated"><h2>More posts</h2>'+cards(related.filter(p=>postPath(p)!==link),8)+'</div></div>'
}
