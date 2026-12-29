import {contentAllowed} from '../../lib/age'
import {editorialId,hiddenPost,readVisibility} from '../../lib/post-moderation'
import {mediaTitles,mediaPath} from '../../lib/media-directory'
import {seriesGroups} from '../../lib/entertainment'
import {readDirectory,detailedGame} from '../../lib/game-directory'
import {popularGamePages} from '../../lib/discover-catalog'
import {canonical,htmlEscape as e,publicPages,summary} from '../../lib/gallery-seo'
import {readPublicCatalog,postPath,channelPath,gameMatch,thumb,player,postDescription} from '../../lib/gallery-posts'
export const dynamic='force-dynamic'
export async function GET(){
 const [{posts,available},directory]=await Promise.all([readPublicCatalog(),readDirectory()])
 const urls=new Map<string,string>()
 let decisions:Awaited<ReturnType<typeof readVisibility>>
 try{decisions=await readVisibility()}catch{return new Response('Sitemap temporarily unavailable',{status:503,headers:{'Retry-After':'60'}})}
 for(const path of Object.keys(publicPages))if(path!=='/articles/'+editorialId||!hiddenPost(editorialId,0,decisions))urls.set(path,'')
 for(const g of directory.games)if(detailedGame(g)||popularGamePages.some(p=>p.id===g.id)||posts.some(p=>gameMatch(p,g)))urls.set('/game/'+g.id,'')
 for(const title of mediaTitles)urls.set(mediaPath(title),'')
 for(const series of seriesGroups(posts.filter(p=>contentAllowed(p,'guest'))))urls.set('/series/'+series.id,'')
 for(const p of posts.filter(p=>contentAllowed(p,'guest'))){
  urls.set(channelPath(p.channel),'')
  const video=p.article?'':'<video:video><video:thumbnail_loc>'+e(thumb(p))+'</video:thumbnail_loc><video:title>'+e(summary(p.title,100))+'</video:title><video:description>'+e(postDescription(p))+'</video:description><video:player_loc>'+e(player(p))+'</video:player_loc></video:video>'
  urls.set(postPath(p),video)
 }
 // If the private content store is temporarily unreachable, do not tell crawlers that all community URLs disappeared.
 if((!available||!directory.available)&&process.env.VERCEL_ENV==='production')return new Response('Sitemap temporarily unavailable',{status:503,headers:{'Retry-After':'60'}})
 const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">'+[...urls].map(([path,video])=>'<url><loc>'+e(canonical(path))+'</loc>'+video+'</url>').join('\n')+'</urlset>'
 return new Response(xml,{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=60, s-maxage=300'}})
}
