import {twitchSnapshot,isMobileGame,isConsoleGame,isBlockchainGame,isGameBoyGame,isTCG,isTabletopGame,consoleFamily} from "./discover-catalog"
import {discoverMetrics,steamSnapshot,type DirectoryEntry} from "./discover-metrics"
import {seoHtml,canonical,publicPages,htmlEscape as e,jsonScript} from "./gallery-seo"
import {readDirectory} from "./game-directory"
import {readPublicCatalog} from "./gallery-posts"
import {contentAllowed,type Audience} from './age'
import {discoverContent,readDiscoverEngagement,type DiscoverPreview} from './discover-content'
import {ratingMarkup} from './rating-markup'
import {gamePreviewFrames,previewButton} from './sample-previews'
import {withGalleryFooter} from "./gallery-footer"
import {readFile} from "node:fs/promises"
import path from "node:path"

type Category='all'|'mobile'|'console'|'crypto'|'gameboy'|'tcg'
const categoryInfo={
 all:{title:'Discover',subtitle:'Find your next game.',listTitle:'All games',listInfo:'Explore gameplay and community posts.'},
 mobile:{title:'Mobile games',subtitle:'Discover games for iOS and Android, official store links and gameplay.',listTitle:'Mobile games',listInfo:'Official mobile sources; US store links where verified.'},
 console:{title:'Console games',subtitle:'Find games for PlayStation, Xbox, Nintendo Switch and Switch 2.',listTitle:'Console games',listInfo:'Check official sources for compatible consoles and editions.'},
 gameboy:{title:'Game Boy games',subtitle:'Explore Game Boy, Game Boy Color and Game Boy Advance classics.',listTitle:'Game Boy games',listInfo:'Original handheld editions and official references; availability varies.'},
 tcg:{title:'Trading card games',subtitle:'Discover physical and digital card games, deck guides, openings and creator content.',listTitle:'Trading card games',listInfo:'Tabletop and digital games; physical card prices and availability vary.'},
 crypto:{title:'Crypto games',subtitle:'Browse blockchain and Web3 games, gameplay and creators.',listTitle:'Crypto games',listInfo:'Informational game listings, not investment recommendations. Aempy payments stay in USD.'}
}
const art=(g:DirectoryEntry,cls='discoverArt')=>'<span class="'+cls+(g.portrait?' portrait':'')+'"><span class="artFallback" aria-hidden="true">'+e(g.name.split(/\s+/).slice(0,3).map(s=>s[0]).join('').toUpperCase())+'</span>'+(g.art?'<img src="'+e(g.art)+'" alt="" loading="lazy" decoding="async">':'')+'</span>'
type ContentEntry=DirectoryEntry&{previews:DiscoverPreview[];userPostCount:number;frames:ReturnType<typeof gamePreviewFrames>}
function card(g:ContentEntry){
 const slides=g.frames.map(f=>'<a class="discoverGameSlide'+(f.portrait?' portrait':f.label==='Game artwork'?' artwork':'')+'" href="/game/'+e(g.id)+'"><img src="'+e(f.url)+'" alt="'+e(g.name+' '+f.label.toLowerCase())+'" loading="lazy" decoding="async"><small>'+e(f.label)+'</small></a>')
 if(!slides.length)slides.push('<a class="discoverGameSlide noArt" href="/game/'+e(g.id)+'"><strong>'+e(g.name)+'</strong><small>Artwork not available</small></a>')
 const sample='<button type="button" class="discoverGameSlide discoverSampleSlide" '+previewButton(g.name+' · sample video',g.frames)+' aria-label="'+e('Play sample video for '+g.name)+'">'+(g.frames[0]?'<img src="'+e(g.frames[0].url)+'" alt="" loading="lazy" decoding="async">':'<strong>'+e(g.name)+'</strong>')+'<span class="samplePlay" aria-hidden="true"></span><small>Sample video · '+(g.frames.length?'Image preview':'Layout example')+'</small></button>'
 const rail='<div class="discoverGameRailWrap"><div class="discoverGameRail" tabindex="0" role="region" aria-label="'+e(g.name+' image and video carousel')+'">'+slides.slice(0,1).join('')+sample+slides.slice(1).join('')+'</div><div class="discoverGameRailNav"><button type="button" data-rail-dir="-1" aria-label="Previous preview">‹</button><button type="button" data-rail-dir="1" aria-label="Next preview">›</button></div></div>'

 const info=g.decision.facts.filter(f=>['steam','review','posts'].includes(f.kind)).map(f=>'<span class="discoverInlineFact discoverFact-'+e(f.kind)+(f.kind==='steam'?' discoverSteam':f.kind==='posts'?' discoverPosts has-posts':'')+(f.tone?' '+e(f.tone):'')+'"><strong'+(f.title?' title="'+e(f.title)+'"':'')+'>'+e(f.value)+'</strong> <small>'+e(f.kind==='steam'?'Steam players (sample)':f.label)+'</small></span>').join('')
 const previews=g.previews.map(p=>'<a class="discoverPostPreview" href="'+e(p.href)+'"><span class="discoverPostMedia '+e(p.kind)+'">'+(p.image?'<img src="'+e(p.image)+'" alt="" loading="lazy" decoding="async">':'')+'<span class="discoverPostFormat">'+(p.kind==='article'?'Article':p.kind==='short'?'Short':'<span class="discoverVideoPlay" aria-hidden="true"></span>')+'</span></span><strong>'+e(p.title)+'</strong><small>'+e(p.creator)+(p.community?'':' · Featured')+'</small></a>').join('')
 return '<div class="discoverTile discoverContentRow'+(previews?' has-content':'')+'">'+rail+'<div class="discoverGameHeader"><a class="discoverGameLink" href="/game/'+e(g.id)+'"><div class="discoverIdentity">'+art(g)+'<div class="discoverGameText"><strong>'+e(g.name)+'</strong><span class="discoverMeta">'+e(g.genre)+'</span>'+(info?'<div class="discoverInlineFacts">'+info+'</div>':'')+'</div><span class="discoverGameArrow" aria-hidden="true">›</span></div></a>'+ratingMarkup(String(g.id),g.name,true)+'</div>'+(previews?'<div class="discoverContentShelf" aria-label="'+e(g.name)+' posts">'+previews+'</div>':'')+'</div>'
}
const sampleAds=[
 {name:'Stardew Valley',pitch:'Build a farm, meet neighbors and unwind at your own pace.',theme:'forest'},
 {name:'Forza Horizon 5',pitch:'Race, explore and collect cars in an open world.',theme:'night'},
 {name:'Cities: Skylines',pitch:'Plan neighborhoods, design roads and grow a city.',theme:'sunset'},
 {name:'Terraria',pitch:'Craft, explore and discover a pixel-art sandbox.',theme:'forest'}
]
function sponsoredSamples(entries:DirectoryEntry[]){
 return sampleAds.flatMap(sample=>{
  const g=entries.find(x=>x.name===sample.name)
  if(!g)return []
  return ['<a class="gameAd sampleGameAd featuredGame '+e(sample.theme)+'" href="/game/'+e(g.id)+'" data-sample-placement="true"><span class="featureArtwork" aria-hidden="true">'+(g.art?'<img src="'+e(g.art)+'" alt="" loading="lazy" decoding="async">':'')+'</span><span class="featureShade" aria-hidden="true"></span><small class="featureDisclosure">Sample placement · Not paid</small><div class="featureCopy"><strong>'+e(g.name)+'</strong><span class="featurePitch">'+e(sample.pitch)+'</span><b>Explore game →</b></div></a>']
 }).join('')
}
export async function renderDiscover(category:Category='all',audience:Audience='guest'){
 const read=(file:string)=>readFile(path.join(process.cwd(),"public/gallery",file),"utf8")
 const [home,page,directory,publicCatalog,engagement]=await Promise.all([read("index.html"),read("games.html"),readDirectory(),readPublicCatalog(),readDiscoverEngagement()])
 const all=directory.games
 const listing=category==='mobile'?all.filter(isMobileGame):category==='console'?all.filter(isConsoleGame):category==='crypto'?all.filter(isBlockchainGame):category==='gameboy'?all.filter(isGameBoyGame):category==='tcg'?all.filter(isTCG).sort((a,b)=>Number(isTabletopGame(b))-Number(isTabletopGame(a))):all
 const eligible=publicCatalog.posts.filter(p=>contentAllowed(p,audience))
 const content=new Map(discoverContent(listing,eligible,audience,engagement.activity,engagement.views).map(c=>[c.id,c]))
 // Server and client share the same content-first default order. Preserve all
 // directory records, even those with no eligible posts or recorded metrics.
 const entries:ContentEntry[]=discoverMetrics(listing,eligible,publicCatalog.available).map(g=>({...g,...content.get(String(g.id))!,id:g.id,frames:gamePreviewFrames(g,audience)})).sort((a,b)=>Number(b.userPostCount>0)-Number(a.userPostCount>0)||Number(b.previews.length>0)-Number(a.previews.length>0)||b.userPostCount-a.userPostCount)
 const samples=sponsoredSamples(entries)
 const pagePath=category==='all'?'/discover':'/games/'+category
 const header=home.slice(home.indexOf("<header>"),home.indexOf("</header>")+9).replace("location.reload()","location.href='/'").replace("browse('Search')","document.getElementById('discoverSearchPanel').hidden=false;document.getElementById('discoverQuery').focus()").replace(">Discover<",' aria-current="page">Discover<')
 const rows=steamSnapshot.games.map((g,i)=>'<tr><td>'+(i+1)+'</td><td><a href="/game/'+g.id+'">'+e(g.name)+'</a></td><td>'+e(g.dev)+'</td><td>'+e(g.genres.join(', '))+'</td></tr>').join('')
 const genres=[...new Set(entries.flatMap(g=>[g.genre,...g.genres]))].filter(x=>!['Free To Play','Early Access'].includes(x)).sort()
 const infoCopy=categoryInfo[category]
 let template=page.replace('<!--discover-heading-->',e(infoCopy.title)+'<span>.</span>').replace('<!--discover-subtitle-->',e(infoCopy.subtitle)).replace('<!--discover-total-->',e(entries.length+' games'))
 .replace('<!--sponsored-disclosure-->',samples?'Example placements · No paid sponsorship':'Includes paid placements').replace('<!--sponsored-hidden-->',samples?'':'hidden').replace('<!--sponsored-samples-->',()=>samples)
 .replace('<!--discover-list-title-->',e(infoCopy.listTitle)).replace('<!--discover-list-info-->',e(infoCopy.listInfo))
 .replace('<!--discover-genres-->',()=>genres.map(g=>'<option value="'+e(g)+'">'+e(g)+'</option>').join(''))
 .replace('<!--discover-platform-label-->',e(category==='all'?'All platforms':({mobile:'Mobile',console:'Console',crypto:'Crypto',gameboy:'Game Boy',tcg:'TCG'} as const)[category]))
 .replace('<!--discover-cards-->',()=>entries.map(card).join(''))
 .replace('<!--discover-count-->',e(entries.length+' games'))
 .replace('<!--discover-post-notice-->',publicCatalog.available?'hidden':'').replace('<!--discover-post-notice-text-->',publicCatalog.available?'':'Posts are temporarily unavailable. Game information is still available.')
 .replace('<!--discover-data-->',()=>jsonScript({games:entries.map(g=>({...g,decision:{facts:g.decision.facts.filter(f=>['review','steam','posts'].includes(f.kind))}})),...twitchSnapshot,postsAvailable:publicCatalog.available,steamAsOf:steamSnapshot.asOf}))
 if(category!=='all')template=template.replace('data-discover-mode="all" aria-pressed="true"','data-discover-mode="all" aria-pressed="false"').replace('data-discover-mode="'+category+'" href="/games/'+category+'"','data-discover-mode="'+category+'" href="/games/'+category+'" aria-current="page"').replace(/<!--ai-feature-start-->[\s\S]*?<!--ai-feature-end-->/,'').replace(/<!--steam-chart-start-->[\s\S]*?<!--steam-chart-end-->/,'').replace('id="steamTools"','id="directorySources"').replace('Data sources &amp; Steam charts','Data sources')
 else template=template.replace('<thead id="columns"></thead>','<thead id="columns"><tr><th>#</th><th>Game</th><th>Developer</th><th>Genre</th></tr></thead>').replace('<tbody id="rows"></tbody>',()=>'<tbody id="rows">'+rows+'</tbody>')
 const html=await withGalleryFooter(template.replace("<!--header-->",header),audience)
 const info=publicPages[pagePath]
 const schema={'@context':'https://schema.org','@type':'CollectionPage',name:info.title,description:info.description,url:canonical(pagePath),mainEntity:{'@type':'ItemList',numberOfItems:listing.length,itemListElement:entries.map((g,i)=>({'@type':'ListItem',position:i+1,name:g.name,url:canonical('/game/'+g.id)}))}}
 return new Response(seoHtml(html,{path:pagePath,...info,schema}),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Vary':'Cookie, Authorization'}})
}
