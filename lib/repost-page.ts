import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {type Audience,contentAllowed} from './age'
import {readPublicCatalog,postPath,channelPath,thumb} from './gallery-posts'
import {readDirectory} from './game-directory'
import {getPublicProfile} from './public-profile'
import {readPublicReposts,repostedPosts,topicCollections,topicById,meaningfulCollection,playerCollection,profileCollection,validPlayer,validRepostProfile,playerCollectionPath,profileCollectionPath,type RepostPost,type RepostCollection} from './repost-discovery'
import {canonical,htmlEscape as e,seoHtml,publicPages} from './gallery-seo'
import {withGalleryFooter} from './gallery-footer'
import {readSavedCollections,publicSavedCollections,savedCollectionPath} from './saved-collections'

const plural=(n:number,word:string)=>n+' '+word+(n===1?'':'s')
const titleCard=(r:RepostPost,playerId?:string)=>{
 const p=r.post
 return '<article class="repostCollectionCard" data-collection-post="'+e(p.id)+'"><a class="repostCover" href="'+e(postPath(p))+'">'+(p.article?'<span>ARTICLE</span>':'<img alt="" loading="lazy" src="'+e(thumb(p))+'">')+'</a><div class="repostCardText"><a class="repostCardTitle" href="'+e(postPath(p))+'">'+e(p.title)+'</a><a class="repostOriginalCreator" href="'+e(channelPath(p.channel))+'">'+e(p.channelLabel||p.channel)+'</a><small>'+e(p.game)+' · '+e(p.category)+'</small>'+(playerId?'<button class="repostUndo" type="button" data-undo-repost="'+e(p.id)+'" hidden>Undo repost</button>':'<span class="repostCount">'+e(plural(r.shares.length,'public repost'))+'</span>')+'</div><a class="repostOpen" href="'+e(postPath(p))+'" aria-label="Open original post '+e(p.title)+'">›</a></article>'
}
function topicCard(c:RepostCollection){
 const p=c.items[0].post
 return '<a class="repostTopic" href="'+e(c.topic.href)+'"><span class="repostTopicArt">'+(p.article?'<span>ARTICLE</span>':'<img src="'+e(thumb(p))+'" alt="" loading="lazy">')+'</span><span class="repostTopicText"><strong>'+e(c.topic.name)+'</strong><small>'+e(plural(c.items.length,'reposted post'))+'</small></span><span aria-hidden="true">›</span></a>'
}
const empty=(available:boolean,text:string)=>'<div class="repostEmpty"><h2>'+(available?'Nothing to show yet':'Collections temporarily unavailable')+'</h2><p>'+e(available?text:'Please try again shortly. No unavailable posts are displayed.')+'</p><a class="repostPrimary" href="/">Browse Home →</a></div>'
const cardList=(items:RepostPost[],playerId?:string)=>'<div class="repostCollectionGrid">'+items.map(item=>titleCard(item,playerId)).join('')+'</div>'
const schema=(title:string,description:string,canonicalPath:string,items:RepostPost[])=>({'@context':'https://schema.org','@type':'CollectionPage',name:title,description,url:canonical(canonicalPath),mainEntity:{'@type':'ItemList',numberOfItems:items.length,itemListElement:items.map((x,i)=>({'@type':'ListItem',position:i+1,name:x.post.title,url:canonical(postPath(x.post))}))}})
async function shell(content:string,info:{path:string;title:string;description:string;noindex?:boolean;schema?:unknown},status=200,audience?:Audience){
 const home=await readFile(path.join(process.cwd(),'public/gallery/index.html'),'utf8')
 const header=home.slice(home.indexOf('<header>'),home.indexOf('</header>')+9).replace('location.reload()', "location.href='/'").replace('>Discover<',' aria-current="page">Discover<')
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Collections | Aempy</title><link rel="stylesheet" href="/gallery/style.css"><link rel="stylesheet" href="/gallery/post-navigation.css"><link rel="stylesheet" href="/gallery/repost-collections.css"></head><body class="cleanPost repostCollectionPage">'+header+'<main class="repostCollectionMain">'+content+'</main><!--site-footer--><script src="/gallery/post-navigation.js"></script><script src="/gallery/repost-collections.js"></script></body></html>'
 return new Response(seoHtml(await withGalleryFooter(html,audience),info),{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Vary':'Cookie, Authorization',...(info.noindex?{'X-Robots-Tag':'noindex, follow'}:{})}})
}
async function data(audience:Audience){
 const [catalog,reposts,directory]=await Promise.all([readPublicCatalog(),readPublicReposts(),readDirectory()])
 const available=catalog.available&&reposts.available&&directory.available
 return {available,items:repostedPosts(catalog.posts,reposts.shares,audience),guest:repostedPosts(catalog.posts,reposts.shares,'guest'),games:directory.games,posts:catalog.posts.filter(p=>contentAllowed(p,audience))}
}
const heading=(name:string,subtitle:string,back=true)=> (back?'<a class="repostBack" href="/collections">← Collections</a>':'')+'<div class="repostCollectionHeading"><div><div class="repostEyebrow">COLLECTIONS</div><h1>'+e(name)+'<span>.</span></h1><p>'+e(subtitle)+'</p></div><a class="repostPrimary" href="/create">＋ Create post</a></div>'
const explanation='<div class="repostExplanation"><h2>Reposts support original creators</h2><p>Public reposts collect links to the original post. Views and any eligible paid comments stay on the original post, not a copy. Repost shelves are based on actual public reposts. Member-created collections contain only explicitly selected posts and are reviewed before going public. Ordinary saves stay private.</p></div>'
export async function collectionsPage(audience:Audience){
 const [d,saved]=await Promise.all([data(audience),readSavedCollections().catch(()=>null)])
 const topics=topicCollections(d.items,d.games),guestTopics=topicCollections(d.guest,d.games).filter(c=>meaningfulCollection(c.items,true))
 const curated=saved&&d.available?publicSavedCollections(saved.state.collections,d.posts):[]
 const info=publicPages['/collections'],list=topics.map(topicCard).join('')
 const curatedCards=curated.map(c=>'<a class="repostTopic" href="'+e(savedCollectionPath(c.id))+'"><span class="repostTopicArt">'+(c.items[0].article?'<span>ARTICLE</span>':'<img alt="" src="'+e(thumb(c.items[0]))+'" loading="lazy">')+'</span><span class="repostTopicText"><strong>'+e(c.name)+'</strong><small>'+e(c.description)+' · '+e(plural(c.items.length,'post'))+'</small></span><span aria-hidden="true">›</span></a>').join('')
 const content=heading('Collections','Find games, anime, movies and AI originals through selected posts and reposts. Every card opens the original creator’s content.',false)+'<div class="repostTopicActions"><a class="repostPrimary" href="/collections/manage">＋ My collections</a></div><div class="repostListHeading"><h2>Public saved collections</h2><span>'+e(plural(curated.length,'collection'))+'</span></div>'+(curated.length?'<label class="repostLookup">Search public collections <input id="savedCollectionSearch" type="search" placeholder="Search by name or topic"></label><p id="savedCollectionNoMatches" hidden>No matching collections.</p><div class="repostTopicGrid" id="savedCollectionGrid">'+curatedCards+'</div>':'<p class="repostEmpty">Create your own private collection or submit an eligible selection for public review.</p>')+(topics.length?'<div class="repostListHeading"><h2>Browse reposts by topic</h2><span>'+e(plural(topics.length,'topic'))+'</span></div><div class="repostTopicGrid">'+list+'</div>':empty(d.available,'Repost a favorite to help other people discover the original creator.'))+explanation
 const links=[...topics.map(c=>({name:c.topic.name,url:canonical(c.topic.href)})),...curated.map(c=>({name:c.name,url:canonical(savedCollectionPath(c.id))}))]
 const schema={'@context':'https://schema.org','@type':'CollectionPage',name:info.title,description:info.description,url:canonical('/collections'),mainEntity:{'@type':'ItemList',numberOfItems:links.length,itemListElement:links.map((c,i)=>({'@type':'ListItem',position:i+1,...c}))}}
 return shell(content,{path:'/collections',...info,noindex:!d.available||!saved||!guestTopics.length&&!curated.length,schema},200,audience)
}
export async function topicPage(kind:string,id:string,audience:Audience){
 const d=await data(audience),topic=topicById(kind,id,d.games)
 if(!topic)return shell(heading('Collection unavailable','This topic is not listed.')+empty(d.available,'Explore other collections.'),{path:'/collections',title:'Collection unavailable | Aempy',description:'This collection is not listed.',noindex:true},d.available?404:503,audience)
 const items=topicCollections(d.items,d.games).find(c=>c.topic.href===topic.href)?.items||[]
 const guests=topicCollections(d.guest,d.games).find(c=>c.topic.href===topic.href)?.items||[]
 const title=topic.name+' reposts and creator posts | Aempy',description='Discover original '+topic.name+' videos, articles and creator posts that have been publicly reposted on Aempy.'
 const content=heading(topic.name,'Public reposts lead to the original videos, guides, reviews and creator posts.')+'<div class="repostTopicActions"><a class="repostSecondary" href="'+e(topic.sourceHref)+'">Explore '+e(topic.name)+' →</a></div><div class="repostListHeading"><h2>Reposted content</h2><span>'+e(plural(items.length,'post'))+'</span></div>'+(items.length?cardList(items):empty(d.available,'Help build this collection by reposting a related public creator post.'))+explanation
 return shell(content,{path:topic.href,title,description,noindex:!d.available||!meaningfulCollection(guests,true),schema:schema(title,description,topic.href,items)},200,audience)
}
export async function playerPage(id:string,audience:Audience){
 if(!validPlayer(id))return shell(heading('Collection unavailable','This public collection is unavailable.')+empty(true,'Try a different collection.'),{path:'/collections',title:'Collection unavailable | Aempy',description:'Collection unavailable.',noindex:true},404,audience)
 const d=await data(audience),items=playerCollection(d.items,id),guests=playerCollection(d.guest,id)
 // A pseudonymous collection stays pseudonymous. No public profile IDs or
 // account names are emitted here, even if individual new shares are linked.
 const name='Player '+id.slice(0,7),title=name+' | Public repost collection | Aempy',description='Publicly reposted creator posts selected by '+name+' on Aempy.'
 const content=heading(name,'Public repost collection · Original creators retain credit.')+'<div class="repostTopicActions"><button type="button" class="repostSecondary" id="collectionFollow" data-player="'+e(id)+'" hidden>Follow player</button><a class="repostSecondary" href="/?player='+e(id)+'">Open interactive timeline →</a></div><div id="collectionStatus" role="status"></div><div class="repostListHeading"><h2>Public reposts</h2><span>'+e(plural(items.length,'post'))+'</span></div>'+(items.length?cardList(items,id):empty(d.available,'No eligible public reposts from this player are currently available.'))+explanation
 return shell(content,{path:playerCollectionPath(id),title,description,noindex:!d.available||!meaningfulCollection(guests)||guests.some(r=>r.shares.some(s=>!!s.profileId)),schema:schema(title,description,playerCollectionPath(id),items)},items.length?200:d.available?404:503,audience)
}
export async function profilePage(id:string,audience:Audience){
 if(!validRepostProfile(id))return shell(heading('Collection unavailable','This public collection is unavailable.')+empty(true,'Try a different collection.'),{path:'/collections',title:'Collection unavailable | Aempy',description:'Collection unavailable.',noindex:true},404,audience)
 const d=await data(audience)
 let profile:Awaited<ReturnType<typeof getPublicProfile>>=null,available=d.available
 try{profile=await getPublicProfile(id)}catch{available=false}
 const items=profile?profileCollection(d.items,id):[],guest=profile?profileCollection(d.guest,id):[]
 if(!profile||!items.length)return shell(heading('Collection unavailable','No eligible public collection is available.')+empty(available,'Browse collections.'),{path:profileCollectionPath(id),title:'Collection unavailable | Aempy',description:'Collection unavailable.',noindex:true},available?404:503,audience)
 const name=profile.displayName,title=name+' | Public repost collection | Aempy',description='Discover creator posts that '+name+' chose to include on their public Aempy profile.'
 const content=heading(name,'Public repost collection · @'+profile.username)+'<div class="repostTopicActions"><a class="repostSecondary" href="/profile/'+e(id)+'">About this account →</a>'+(d.posts.some(p=>p.profileId===id)?'<a class="repostSecondary" href="'+e(channelPath(profile.channelKey!))+'">View channel →</a>':'')+'</div><div class="repostListHeading"><h2>Public reposts</h2><span>'+e(plural(items.length,'post'))+'</span></div>'+cardList(items)+explanation
 return shell(content,{path:profileCollectionPath(id),title,description,noindex:!available||!meaningfulCollection(guest),schema:schema(title,description,profileCollectionPath(id),items)},200,audience)
}
