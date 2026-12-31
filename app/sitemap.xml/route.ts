import {savedCollectionSitemapEntries} from '../../lib/saved-collections'
import {readCommunities,listedCommunity} from '../../lib/communities'
import {contentAllowed} from '../../lib/age'
import {editorialId,hiddenPost,readVisibility} from '../../lib/post-moderation'
import {readPublicReposts,repostedPosts,topicCollections,meaningfulCollection,personalCollections,playerCollectionPath,profileCollectionPath} from '../../lib/repost-discovery'
import {existingPublicProfileIds} from '../../lib/public-profile'
import {mediaTitles,mediaPath} from '../../lib/media-directory'
import {seriesGroups} from '../../lib/entertainment'
import {readDirectory,detailedGame} from '../../lib/game-directory'
import {popularGamePages} from '../../lib/discover-catalog'
import {canonical,htmlEscape as e,publicPages,summary} from '../../lib/gallery-seo'
import {readPublicCatalog,postPath,creatorPath,gameMatch,thumb,player,postDescription} from '../../lib/gallery-posts'
export const dynamic='force-dynamic'
export async function GET(){
 const [{posts,available},directory,reposts,communities]=await Promise.all([readPublicCatalog(),readDirectory(),readPublicReposts(),readCommunities().catch(()=>null)])
 const savedCollections=available?await savedCollectionSitemapEntries(posts).catch(()=>({available:false,entries:[]})):{available:false,entries:[]}
 const urls=new Map<string,string>()
 let decisions:Awaited<ReturnType<typeof readVisibility>>
 try{decisions=await readVisibility()}catch{return new Response('Sitemap temporarily unavailable',{status:503,headers:{'Retry-After':'60'}})}
 for(const path of Object.keys(publicPages))if(path!=='/collections'&&(path!=='/articles/'+editorialId||!hiddenPost(editorialId,0,decisions)))urls.set(path,'')
 if(communities)for(const c of communities.state.communities)if(listedCommunity(c)&&c.review==='approved'){
  urls.set('/communities/'+c.slug,'')
  const key=c.titleKey
  if(key&&(directory.games.some(g=>key==='game:'+g.id)||mediaTitles.some(t=>key==='show:'+t.id)))urls.set('/communities/title/'+encodeURIComponent(key),'')
 }
 if(!communities&&process.env.VERCEL_ENV==='production')return new Response('Sitemap temporarily unavailable',{status:503,headers:{'Retry-After':'60'}})
 for(const g of directory.games)if(detailedGame(g)||popularGamePages.some(p=>p.id===g.id)||posts.some(p=>gameMatch(p,g)))urls.set('/game/'+g.id,'')
 for(const title of mediaTitles)urls.set(mediaPath(title),'')
 for(const series of seriesGroups(posts.filter(p=>contentAllowed(p,'guest'))))urls.set('/series/'+series.id,'')
 for(const p of posts.filter(p=>contentAllowed(p,'guest'))){
  urls.set(creatorPath(p),'')
  const video=p.article?'':'<video:video><video:thumbnail_loc>'+e(thumb(p))+'</video:thumbnail_loc><video:title>'+e(summary(p.title,100))+'</video:title><video:description>'+e(postDescription(p))+'</video:description><video:player_loc>'+e(player(p))+'</video:player_loc></video:video>'
  urls.set(postPath(p),video)
 }
 const eligibleReposts=repostedPosts(posts,reposts.shares,'guest')
 const qualifiedTopics=topicCollections(eligibleReposts,directory.games).filter(c=>meaningfulCollection(c.items,true))
 if(qualifiedTopics.length||savedCollections.entries.length)urls.set('/collections','')
 for(const entry of savedCollections.entries)urls.set(entry.path,'<lastmod>'+e(new Date(entry.lastModified).toISOString())+'</lastmod>')
 for(const c of qualifiedTopics)urls.set(c.topic.href,'')
 const players=personalCollections(eligibleReposts,'player'),profiles=personalCollections(eligibleReposts,'profile')
 for(const [id,group] of players)if(meaningfulCollection(group)&&!group.some(r=>r.shares.some(s=>s.profileId)))urls.set(playerCollectionPath(id),'')
 const qualifiedProfiles=[...profiles].filter(([,group])=>meaningfulCollection(group)).map(([id])=>id)
 if(qualifiedProfiles.length){
  try{for(const id of await existingPublicProfileIds(qualifiedProfiles))urls.set(profileCollectionPath(id),'')}
  catch{if(process.env.VERCEL_ENV==='production')return new Response('Sitemap temporarily unavailable',{status:503,headers:{'Retry-After':'60'}})}
 }
 // If the private content store is temporarily unreachable, do not tell crawlers that all community URLs disappeared.
 if((!available||!directory.available||!reposts.available||!savedCollections.available)&&process.env.VERCEL_ENV==='production')return new Response('Sitemap temporarily unavailable',{status:503,headers:{'Retry-After':'60'}})
 const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">'+[...urls].map(([path,video])=>'<url><loc>'+e(canonical(path))+'</loc>'+video+'</url>').join('\n')+'</urlset>'
 return new Response(xml,{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=60, s-maxage=300'}})
}
