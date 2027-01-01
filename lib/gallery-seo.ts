export const siteOrigin='https://www.aempy.com'
export const htmlEscape=(value:unknown)=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export const jsonScript=(value:unknown)=>JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029')
export const canonical=(path:string)=>siteOrigin+path
export const summary=(value:string,max=158)=>{const plain=value.replace(/\s+/g,' ').trim();return plain.length>max?plain.slice(0,max-1).trimEnd()+'…':plain}
type Seo={path:string;title:string;description:string;image?:string;type?:string;schema?:unknown;noindex?:boolean}
export const siteDescription='Discover gaming videos, gameplay guides, highlights and indie games. Watch, create and support gaming creators through paid comments on Aempy.'
export const siteTitle='Aempy | Gaming videos, creators and game discovery'
const defaultImage=canonical('/og.png')
export function seoHtml(html:string,info:Seo){
 const url=canonical(info.path),image=info.image||defaultImage
 const tag=(name:string,value:string,property=false)=>'<meta '+(property?'property':'name')+'="'+name+'" content="'+htmlEscape(value)+'">'
 const head=[
  '<title>'+htmlEscape(info.title)+'</title>',
  tag('description',summary(info.description,160)),
  '<link rel="canonical" href="'+htmlEscape(url)+'">',
  ...(info.noindex?[tag('robots','noindex, follow')]:[]),
  tag('og:type',info.type||'website',true),tag('og:site_name','Aempy',true),tag('og:url',url,true),
  tag('og:title',info.title,true),tag('og:description',summary(info.description,200),true),tag('og:image',image,true),
  tag('twitter:card','summary_large_image'),tag('twitter:title',info.title),tag('twitter:description',summary(info.description,200)),tag('twitter:image',image),
  ...(info.schema?['<script type="application/ld+json">'+jsonScript(info.schema)+'</script>']:[])
 ].join('\n')
 // Replace the existing title and description, rather than adding conflicting tags.
 return html.replace(/<meta\s+name=["']description["'][^>]*>\s*/i,'').replace(/<title>[\s\S]*?<\/title>/i,()=>head)
}
export function htmlResponse(html:string,status=200,privatePage=false){
 return new Response(html,{status,headers:{'Content-Type':'text/html; charset=utf-8',...(privatePage?{'X-Robots-Tag':'noindex, follow','Cache-Control':'private, no-store'}:{}),...(status===503?{'Retry-After':'60'}:{})}})
}
export const publicPages:Record<string,{title:string;description:string;image?:string}>={
 '/':{title:siteTitle,description:siteDescription},
 '/discover/watch':{title:'Discover | What to watch: anime, movies and AI originals | Aempy',description:'Discover anime series, movies and original AI entertainment with official references, creator reviews and commentary.'},
 '/entertainment/anime':{title:'Anime directory | Anime series, films and creators | Aempy',description:'Explore anime titles from One Piece and Naruto to Studio Ghibli films, official references, reviews and creator posts.'},
 '/entertainment/movies':{title:'Movie directory | Films, reviews and creator content | Aempy',description:'Discover movies from science fiction and action to animation, official references and original creator reviews.'},
 '/entertainment/ai':{title:'AI Originals | Anime, shows, films and clips | Aempy',description:'Discover creator-disclosed original AI-generated and AI-assisted entertainment, anime, shows, films, clips and episodic series. Support eligible independent creators.'},
 '/communities':{title:'Communities & parties | Games and entertainment | Aempy',description:'Join title communities through public activity badges and create smaller parties for gaming, anime and movies.'},
 '/collections':{title:'Public collections | Gaming, anime, movies and AI | Aempy',description:'Discover original creator posts through reviewed saved-post collections and public reposts. Explore curated topics and find the original content.'},
 '/games/gameboy':{title:'Game Boy game directory | GB, GBC and GBA classics | Aempy',description:'Browse original Game Boy, Game Boy Color and Game Boy Advance games, Pokémon classics, retro gameplay, guides and official references.'},
 '/games/board-games':{title:'Board game directory | Tabletop games and game nights | Aempy',description:'Find tabletop board games including CATAN, Ticket to Ride, Chess and Wingspan. Explore source-backed game information, creator guides and communities.'},
 '/games/tcg':{title:'Trading card game directory | Pokémon, One Piece, MTG & more | Aempy',description:'Discover physical and digital trading card games, deck guides, matches, card openings and collectors. Explore official card game resources and creators.'},
 '/games/console':{title:'Console game directory | PlayStation, Xbox and Nintendo | Aempy',description:'Discover PlayStation, Xbox, Nintendo Switch and Switch 2 games. Browse official console game listings, platforms, gameplay videos and creator content.'},
 '/games/crypto':{title:'Crypto game directory | Blockchain and Web3 games | Aempy',description:'Discover blockchain and Web3 video games, verified official information, gameplay videos and creator content. Informational listings, not investment advice.'},
 '/games/mobile':{title:'Mobile game directory | iOS and Android games | Aempy',description:'Discover mobile games for iOS and Android, including MMORPGs, RPGs, strategy and multiplayer titles. Explore official US app store links and gaming creators.'},
 '/discover':{title:'Discover | Game directory, MMORPGs and indie titles | Aempy',description:'Discover PC, console, mobile, Game Boy, trading card, blockchain, MMORPG and indie games, official links, creator videos and Steam charts. Browse the Aempy game directory or submit a game.'},
 '/creator-spotlight':{title:'Creator spotlight | Gaming and indie game creators | Aempy',description:'Discover gaming creators, indie games and AI tools, and learn more about the people building them.'},
 '/newsletter':{title:'The Creator Briefing | Gaming and AI newsletter | Aempy',description:'Explore Aempy’s Creator Briefing on indie games, AI tools and creator stories.'},
 '/advertise':{title:'Advertise on Aempy | Reach gaming creators and viewers',description:'Learn how paid comments, sponsored post boosts and game promotions help advertisers reach the gaming community.'},
 '/developers':{title:'Developer documentation | Aempy',description:'Integrate with Aempy using secure agent publishing, API examples, public data, troubleshooting and private developer support.'},
 '/agents':{title:'Publish with AI agents | Aempy',description:'Connect your AI assistant with a revocable posting key to publish authorized videos, Shorts and articles on your creator profile.'},
 '/why-aempy':{title:'Why Aempy | Creator monetization without audience minimums',description:'Compare paid comments on Aempy with YouTube, Twitch, X, Instagram, Facebook, Snapchat and TikTok. No minimum followers, views or watch hours to qualify.'},
 '/how-it-works':{title:'How Aempy works | Watch, create and support gaming creators',description:'Discover gaming content, publish a post, support creators through paid comments and promote content on Aempy.'},
 '/about':{title:'About Aempy | Supporting gaming creators',description:'Learn about Aempy’s mission to help gaming creators and indie developers get discovered and earn from their content.'},
 '/help':{title:'Aempy help and safety | Support and reporting',description:'Find help with accounts, posting, creator support, privacy and reporting content on Aempy.'},
 '/community-guidelines':{title:'Community guidelines | Aempy',description:'Read Aempy’s community guidelines for respectful participation, authentic engagement, paid comments and sponsored posts.'},
 '/privacy':{title:'Privacy notice | Aempy',description:'Learn how Aempy handles account, content, payment and usage information.'},
 '/terms':{title:'Terms of use | Aempy',description:'Read the terms for using Aempy’s content platform, creator support and advertising features.'},
 '/articles/ai-tools-for-indie-game-developers':{title:'5 AI tools every indie game developer should know | Aempy',description:'Explore five AI tools for indie game development, from quest design and art to animation and testing.',image:canonical('/gallery/story/village.webp')}
}
export function publicPage(html:string,path:string){
 const info=publicPages[path]
 return info?seoHtml(html,{path,...info,type:path.startsWith('/articles/')?'article':'website',schema:path==='/articles/ai-tools-for-indie-game-developers'?{'@context':'https://schema.org','@type':'Article',headline:'5 AI tools every indie game developer should know',description:info.description,image:info.image,author:{'@type':'Person',name:'Jake Zheng'},datePublished:'2025-01-16',publisher:{'@type':'Organization',name:'Aempy',url:siteOrigin},mainEntityOfPage:canonical(path)}:undefined}):html
}
