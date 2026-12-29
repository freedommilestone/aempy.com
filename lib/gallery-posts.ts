import {get} from '@vercel/blob'
import curated from '../public/gallery/picks.json'
import {canonical,htmlEscape as e,summary} from './gallery-seo'

export type PublicPost={id:string;title:string;channel:string;game:string;category:string;created:number;article?:boolean;short?:boolean;description?:string;tags?:string[];art?:string;minutes?:number}
type StoredPost=PublicPost&{owner:string;reports:string[]}
export const gamePages=[
 {id:730,name:'Counter-Strike 2',genre:'FPS',aliases:['cs2','counterstrike2']},
 {id:570,name:'Dota 2',genre:'Strategy',aliases:['dota2']},
 {id:578080,name:'PUBG',genre:'Battle royale',aliases:['pubg','pubgbattlegrounds','playerunknownsbattlegrounds']},
 {id:413150,name:'Stardew Valley',genre:'Simulation',aliases:['stardewvalley']},
 {id:1245620,name:'Elden Ring',genre:'RPG',aliases:['eldenring']}
]
export const curatedPosts:PublicPost[]=curated
export const postPath=(p:PublicPost)=>(p.article?'/articles/':'/watch/')+p.id
export const channelPath=(name:string)=>'/channel/@'+encodeURIComponent(name)
export const gameMatch=(p:PublicPost,game:typeof gamePages[number])=>game.aliases.includes(p.game.toLowerCase().replace(/[^a-z0-9]/g,''))
export const thumb=(p:PublicPost)=>p.article?canonical('/og.png'):p.art?canonical(p.art):'https://i.ytimg.com/vi/'+p.id+'/hqdefault.jpg'
export const player=(p:PublicPost)=>'https://www.youtube-nocookie.com/embed/'+p.id
export const postDescription=(p:PublicPost)=>summary(p.description?.trim()|| (p.article?p.title+' by '+p.channel+' on Aempy.':'Watch '+p.title+' by '+p.channel+' — '+p.game+' '+p.category.toLowerCase()+' on Aempy.'),200)
export const postTitle=(p:PublicPost)=>p.article?p.title+' | Aempy':p.title+(p.title.toLowerCase().includes(p.game.toLowerCase())?'':' — '+p.game)+' | '+p.channel+' | Aempy'

export async function readPublicCatalog(){
 let posts:PublicPost[]=[]
 let available=true
 try{
  // Only public fields are copied. Owner identifiers, report lists, and payment data never enter HTML or sitemaps.
  const result=await get('community/videos.json',{access:'private',useCache:false})
  const stored:StoredPost[]=result?.stream?await new Response(result.stream).json():[]
  posts=stored.filter(p=>Array.isArray(p.reports)&&p.reports.length<3&&/^[\w-]{11}$/.test(p.id)&&typeof p.title==='string'&&typeof p.channel==='string'&&typeof p.game==='string'&&typeof p.category==='string'&&Number.isFinite(p.created)).map(p=>({
   id:p.id,title:p.title,channel:p.channel,game:p.game,category:p.category,created:p.created,article:p.article===true,short:p.short===true,
   description:typeof p.description==='string'?p.description:'',tags:Array.isArray(p.tags)?p.tags.filter(t=>typeof t==='string'):[],minutes:p.article?Math.ceil((p.description||'').split(/\s+/).length/220):undefined
  }))
 }catch{available=false}
 const ids=new Set(posts.map(p=>p.id))
 return {posts:[...posts,...curatedPosts.filter(p=>!ids.has(p.id))],community:posts,available}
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
 const person={'@type':'Person',name:post.channel,url:canonical(channelPath(post.channel))}
 const common={name:post.title,description:postDescription(post),url}
 return post.article?{'@context':'https://schema.org','@type':'Article',headline:post.title,description:postDescription(post),datePublished:date,author:person,publisher:{'@type':'Organization',name:'Aempy',url:canonical('/')},mainEntityOfPage:url}:
 {'@context':'https://schema.org','@type':'WebPage',...common,datePublished:date,mainEntity:{'@type':'VideoObject',name:post.title,description:postDescription(post),thumbnailUrl:thumb(post),embedUrl:player(post),url,creator:person}}
 // The Aempy posting date is not the original YouTube upload date. Do not fabricate uploadDate or duration.
}
export function cards(posts:PublicPost[],max=30){
 return posts.slice(0,max).map(p=>'<div class="seoClip"><a class="seoThumb" href="'+e(postPath(p))+'">'+(p.article?'<span>Article</span>':'<img src="'+e(thumb(p))+'" alt="" loading="lazy" width="480" height="270">')+'</a><div class="seoClipText"><a href="'+e(postPath(p))+'"><strong>'+e(p.title)+'</strong></a><div><a href="'+e(channelPath(p.channel))+'">'+e(p.channel)+'</a> · '+e(p.game)+'</div></div></div>').join('')
}
export function watchFallback(post:PublicPost,related:PublicPost[],origin:string){
 const date=new Date(post.created).toISOString(),link=postPath(post),poster=postDescription(post)
 const media=post.article?'':'<div class="media'+(post.short?' portrait':'')+'"><iframe src="'+e(player(post)+'?autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1&origin='+encodeURIComponent(origin))+'" title="'+e(post.title)+'" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>'
 return '<div class="watchPrimary seoWatch" data-ssr-id="'+e(post.id)+'"><div class="watchBody">'+media+'<div class="watchMetaGrid"><h1>'+e(post.title)+'</h1><div class="watchMetaLine"><time datetime="'+e(date)+'">'+e(date.slice(0,10))+'</time> · '+e(post.game)+'</div><div class="watchCreatorRow"><a href="'+e(channelPath(post.channel))+'">'+e(post.channel)+'</a></div></div><div class="watchTextArea"><p class="'+(post.article?'articleText':'seoDescription')+'">'+e(post.description||poster)+'</p></div></div><div class="seoRelated"><h2>More posts</h2>'+cards(related.filter(p=>postPath(p)!==link),8)+'</div></div>'
}
