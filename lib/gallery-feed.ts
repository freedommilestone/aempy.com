import {popularGamePages,gameById} from './discover-catalog'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {withGalleryFooter} from './gallery-footer'
import {seoHtml,canonical,htmlResponse,htmlEscape as e,jsonScript,siteTitle,siteDescription} from './gallery-seo'
import {readPublicCatalog,detailsFor,postPath,channelPath,gamePages,gameMatch,postDescription,postTitle,postSchema,cards,watchFallback,thumb} from './gallery-posts'
type Page={kind:'home'|'watch'|'article'|'channel'|'game';id?:string;origin?:string}
export async function galleryFeed(page:Page){
 const read=(file:string)=>readFile(path.join(process.cwd(),'public/gallery',file),'utf8')
 const [spotlight,template,picks,catalog]=await Promise.all([read('index.html'),read('videos.html'),read('picks.json'),readPublicCatalog()])
 const {posts,community,available}=catalog
 let currentGame:ReturnType<typeof gameById>
 let status=200, noindex=false, title=siteTitle,description=siteDescription,url='/',image:string|undefined,schema:unknown={'@context':'https://schema.org','@type':'WebSite',name:'Aempy',url:canonical('/')},initial=posts,extra='',mainClass=''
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
  const game=gameById(page.id||'')
  if(!game)return new Response('Game unavailable',{status:404})
  currentGame=game;mainClass='gamePage';url='/game/'+game.id;initial=posts.filter(p=>gameMatch(p,game))
  title=game.name+' gameplay, videos and guides | Aempy';description='Watch '+game.name+' gameplay, guides, trailers and highlights from gaming creators on Aempy.'
  image=game.art?.startsWith('/')?canonical(game.art):game.art||undefined
  schema={'@context':'https://schema.org','@type':'CollectionPage',name:title,url:canonical(url),description}
  if(!initial.length&&!popularGamePages.some(g=>g.id===game.id))noindex=true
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
  .replace('<div id="videos"></div>',()=>'<div id="videos">'+cards(initial)+'</div>')
  .replace('<div id="games"></div>',()=>'<div id="games">'+popularGamePages.map(game=>'<a href="/game/'+game.id+'">'+e(game.name)+'</a>').join('')+'</div>')
  .replace('id="heading">For you','id="heading">'+e(page.kind==='channel'?(status===200?page.id:'Channel unavailable'):page.kind==='game'?gamePages.find(g=>String(g.id)===page.id)?.name+' videos':page.kind==='home'?'Gaming videos and creators':'For you'))
  .replace('<!--curated-picks-->',()=>'<script>window.AEMPY_PICKS='+jsonScript(JSON.parse(picks))+';window.AEMPY_INITIAL_POSTS='+jsonScript(seed)+';window.AEMPY_GAME='+jsonScript(currentGame||null)+';</script>')
 if(page.kind==='watch'||page.kind==='article')html=html.replace('<html lang="en">','<html lang="en" class="seoWatchPage">').replace('<header>','<body class="cleanPost cleanWatch"><header>').replace('<h1 id="heading">For you</h1>','<div id="heading">For you</div>')
 html=seoHtml(await withGalleryFooter(html),{path:url,title,description,image,schema,noindex,type:page.kind==='article'?'article':page.kind==='watch'?'video.other':'website'})
 return htmlResponse(html,status,noindex)
}
