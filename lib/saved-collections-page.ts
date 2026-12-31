import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {readPublicCatalog,postPath,creatorPath,thumb,type PublicPost} from './gallery-posts'
import {collectionPosts,meaningfulSavedCollection,readSavedCollections,savedCollectionPath} from './saved-collections'
import {canonical,htmlEscape as e,seoHtml} from './gallery-seo'
import {withGalleryFooter} from './gallery-footer'
import {saveHistoryPage} from './save-history-page'
const heading=(title:string,body:string)=>'<a class="repostBack" href="/collections">← Collections</a><div class="repostCollectionHeading"><div><div class="repostEyebrow">SAVED COLLECTIONS</div><h1>'+e(title)+'<span>.</span></h1><p>'+e(body)+'</p></div></div>'
async function shell(content:string,info:{path:string;title:string;description:string;noindex?:boolean;schema?:unknown},status=200,manage=false){
 const home=await readFile(path.join(process.cwd(),'public/gallery/index.html'),'utf8')
 const header=home.slice(home.indexOf('<header>'),home.indexOf('</header>')+9)
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Saved Collections | Aempy</title><link rel="stylesheet" href="/gallery/style.css"><link rel="stylesheet" href="/gallery/post-navigation.css"><link rel="stylesheet" href="/gallery/repost-collections.css"><link rel="stylesheet" href="/gallery/saved-collections.css"></head><body class="cleanPost repostCollectionPage"><header-placeholder></header-placeholder><main class="repostCollectionMain">'+content+'</main><!--site-footer--><script src="/gallery/post-navigation.js"></script><script src="/gallery/'+(manage?'saved-collections.js':'repost-collections.js')+'"></script></body></html>'
 return new Response(seoHtml(await withGalleryFooter(html.replace('<header-placeholder></header-placeholder>',()=>header)),info),{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Vary':'Cookie, Authorization',...(info.noindex?{'X-Robots-Tag':'noindex, follow'}:{}),...(status===503?{'Retry-After':'60'}:{})}})
}
const empty=(available:boolean)=>heading('Collection unavailable',available?'This collection is not public or no longer has eligible posts.':'Collections temporarily unavailable. Please try again.')+'<a class="repostPrimary" href="/collections">Browse collections</a>'
export async function savedCollectionPage(id:string){
 if(!/^[a-f0-9]{32}$/.test(id))return shell(empty(true),{path:'/collections',title:'Collection unavailable | Aempy',description:'This collection is unavailable.',noindex:true},404)
 const fallback={path:savedCollectionPath(id),title:'Collection unavailable | Aempy',description:'This collection is unavailable.',noindex:true}
 try{
  const [{state},catalog]=await Promise.all([readSavedCollections(),readPublicCatalog()])
  if(!catalog.available)return shell(empty(false),fallback,503)
  const c=state.collections.find(row=>row.id===id&&row.status==='approved'&&row.auto?.kind!=='saved')
  if(!c)return shell(empty(true),fallback,404)
  const posts=collectionPosts(c,catalog.posts,'guest')
  if(!posts.length)return shell(empty(true),fallback,404)
  const title=c.name+' | Saved post collection | Aempy'
  const schema={'@context':'https://schema.org','@type':'CollectionPage',name:c.name,description:c.description,url:canonical(savedCollectionPath(id)),mainEntity:{'@type':'ItemList',numberOfItems:posts.length,itemListElement:posts.map((p,i)=>({'@type':'ListItem',position:i+1,name:p.title,url:canonical(postPath(p))}))}}
  const card=(p:PublicPost)=>'<article class="repostCollectionCard"><a class="repostCover" href="'+e(postPath(p))+'">'+(p.article?'<span>'+(p.externalUrl?'LINK':'ARTICLE')+'</span>':'<img src="'+e(thumb(p))+'" loading="lazy" alt="">')+'</a><div class="repostCardText"><a class="repostCardTitle" href="'+e(postPath(p))+'">'+e(p.title)+'</a><a class="repostOriginalCreator" href="'+e(creatorPath(p))+'">'+e(p.channelLabel||p.channel)+'</a><small>'+e(p.game)+' · '+e(p.category)+'</small></div><a class="repostOpen" href="'+e(postPath(p))+'" aria-label="Open original post '+e(p.title)+'">›</a></article>'
  const content=heading(c.name,c.description)+(c.profileId&&/^[a-f0-9]{64}$/.test(c.profileId)?'<div class="repostTopicActions"><a href="/profile/'+e(c.profileId)+'" class="repostSecondary">View curator profile →</a></div>':'')+'<div class="repostListHeading"><h2>Selected posts</h2><span>'+posts.length+' '+(posts.length===1?'post':'posts')+'</span></div><div class="repostCollectionGrid">'+posts.map(card).join('')+'</div><div class="repostExplanation"><h2>Support the original creators</h2><p>This public collection includes explicitly selected, reviewed posts. Every link opens the original post, where creator attribution and eligible engagement remain. Private saved lists are never disclosed. Curators may choose to link this reviewed collection to their public profile. <a href="/help">Help &amp; safety</a></p></div>'
  return shell(content,{path:savedCollectionPath(id),title,description:c.description,schema,noindex:!meaningfulSavedCollection(posts)})
 }catch{return shell(empty(false),fallback,503)}
}
export async function manageSavedCollectionsPage(){return saveHistoryPage('collections')}
