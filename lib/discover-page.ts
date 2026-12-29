import {twitchSnapshot,isMobileGame,isConsoleGame,isBlockchainGame,isGameBoyGame,isTCG,isTabletopGame,consoleFamily} from "./discover-catalog"
import {discoverMetrics,steamSnapshot,type DirectoryEntry} from "./discover-metrics"
import {seoHtml,canonical,publicPages,htmlEscape as e,jsonScript} from "./gallery-seo"
import {readDirectory} from "./game-directory"
import {readPublicCatalog} from "./gallery-posts"
import {withGalleryFooter} from "./gallery-footer"
import {readFile} from "node:fs/promises"
import path from "node:path"

type Category='all'|'mobile'|'console'|'crypto'|'gameboy'|'tcg'
const categoryInfo={
 all:{title:'Discover games',subtitle:'Find a game, see its activity and explore creator content.',listTitle:'All games',listInfo:'Browse across platforms and genres.'},
 mobile:{title:'Mobile games',subtitle:'Discover games for iOS and Android, official store links and gameplay.',listTitle:'Mobile games',listInfo:'Official mobile sources; US store links where verified.'},
 console:{title:'Console games',subtitle:'Find games for PlayStation, Xbox, Nintendo Switch and Switch 2.',listTitle:'Console games',listInfo:'Check official sources for compatible consoles and editions.'},
 gameboy:{title:'Game Boy games',subtitle:'Explore Game Boy, Game Boy Color and Game Boy Advance classics.',listTitle:'Game Boy games',listInfo:'Original handheld editions and official references; availability varies.'},
 tcg:{title:'Trading card games',subtitle:'Discover physical and digital card games, deck guides, openings and creator content.',listTitle:'Trading card games',listInfo:'Tabletop and digital games; physical card prices and availability vary.'},
 crypto:{title:'Crypto games',subtitle:'Browse blockchain and Web3 games, gameplay and creators.',listTitle:'Crypto games',listInfo:'Informational game listings, not investment recommendations. Aempy payments stay in USD.'}
}
const compact=(n:number)=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(n)
const date=(t:number)=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const art=(g:DirectoryEntry,cls='discoverArt')=>'<span class="'+cls+(g.portrait?' portrait':'')+'"><span class="artFallback" aria-hidden="true">'+e(g.name.split(/\s+/).slice(0,3).map(s=>s[0]).join('').toUpperCase())+'</span>'+(g.art?'<img src="'+e(g.art)+'" alt="" loading="lazy" decoding="async">':'')+'</span>'
function card(g:DirectoryEntry){
 const devices=g.devices.length?g.devices.slice(0,3).join(' · ')+(g.devices.length>3?' +'+(g.devices.length-3):''):'Platform unlisted'
 const steam=g.steamSample?'<strong title="'+e(g.steamSample.players.toLocaleString('en-US')+' Steam players, sampled '+new Date(g.steamSample.at).toISOString())+'">'+e(compact(g.steamSample.players))+'</strong><small>Steam · '+e(date(g.steamSample.at))+'</small>':'<span class="discoverDash" title="Steam data not available">—</span>'
 const count=g.postCount===null?'<span class="discoverDash" title="Post count unavailable">—</span>':'<strong>'+e((g.partialPosts?'≥':'')+g.postCount)+'</strong><small>'+e(g.postCount===1?'post':'posts')+'</small>'
 return '<div class="discoverTile"><a class="discoverGameLink" href="/game/'+e(g.id)+'"><div class="discoverIdentity">'+art(g)+'<div class="discoverGameText"><strong>'+e(g.name)+'</strong><span class="discoverMeta">'+e(g.genre)+(g.dev?' · '+e(g.dev):'')+'</span><span class="discoverMobileMeta">'+e(devices)+'</span></div></div><div class="discoverDevice">'+e(devices)+'</div><div class="discoverSteam">'+steam+'</div><div class="discoverPosts">'+count+'</div></a><button type="button" class="discoverStar" data-discover-save="'+e(g.id)+'" aria-label="Save '+e(g.name)+'" aria-pressed="false">☆</button></div>'
}
function spotlight(entries:DirectoryEntry[]){
 const twitch=entries.find(g=>g.top),steam=[...entries].filter(g=>g.steamSample).sort((a,b)=>b.steamSample!.players-a.steamSample!.players)[0]
 const withPosts=entries.filter(g=>(g.postCount||0)>0).sort((a,b)=>b.postCount!-a.postCount!)
 const top=withPosts[0]
 const tile=(mode:string,label:string,g:DirectoryEntry|undefined,detail:string)=>'<button class="discoverInsight" type="button" data-discover-mode="'+mode+'" aria-label="'+e(label)+'"><span class="insightLabel">'+e(label)+' <span aria-hidden="true">›</span></span><span class="insightBody">'+(g?art(g,'insightArt'):'')+'<span><strong>'+e(g?.name||'Explore games')+'</strong><small>'+e(detail)+'</small></span></span></button>'
 return tile('twitch','Popular on Twitch',twitch,'Selected · '+date(Date.parse(twitchSnapshot.asOf+'T00:00:00Z')))+tile('steam','Most played on Steam',steam,steam?.steamSample?compact(steam.steamSample.players)+' players · '+date(steam.steamSample.at):'No sample available')+tile('content','Games with posts',top,withPosts.length?withPosts.length+' games'+(top?.partialPosts?' · known posts':' on Aempy'):'Find creator content')
}
export async function renderDiscover(category:Category='all'){
 const read=(file:string)=>readFile(path.join(process.cwd(),"public/gallery",file),"utf8")
 const [home,page,directory,publicCatalog]=await Promise.all([read("index.html"),read("games.html"),readDirectory(),readPublicCatalog()])
 const all=directory.games
 const listing=category==='mobile'?all.filter(isMobileGame):category==='console'?all.filter(isConsoleGame):category==='crypto'?all.filter(isBlockchainGame):category==='gameboy'?all.filter(isGameBoyGame):category==='tcg'?all.filter(isTCG).sort((a,b)=>Number(isTabletopGame(b))-Number(isTabletopGame(a))):all
 const entries=discoverMetrics(listing,publicCatalog.posts,publicCatalog.available)
 const pagePath=category==='all'?'/games':'/games/'+category
 const header=home.slice(home.indexOf("<header>"),home.indexOf("</header>")+9).replace("location.reload()","location.href='/'").replace("browse('Search')","document.getElementById('discoverQuery').focus()").replace(">Discover Games<",' aria-current="page">Discover Games<')
 const rows=steamSnapshot.games.map(g=>'<tr><td><a href="/game/'+g.id+'">'+e(g.name)+'</a></td><td>'+e(g.dev)+'</td><td>'+e(g.genres.join(', '))+'</td></tr>').join('')
 const genres=[...new Set(entries.flatMap(g=>[g.genre,...g.genres]))].filter(x=>!['Free To Play','Early Access'].includes(x)).sort()
 const infoCopy=categoryInfo[category]
 let template=page.replace('<!--discover-heading-->',e(infoCopy.title)+'<span>.</span>').replace('<!--discover-subtitle-->',e(infoCopy.subtitle)).replace('<!--discover-total-->',e(entries.length+' games'))
 .replace('<!--discover-list-title-->',e(infoCopy.listTitle)).replace('<!--discover-list-info-->',e(infoCopy.listInfo))
 .replace('<!--discover-genres-->',()=>genres.map(g=>'<option value="'+e(g)+'">'+e(g)+'</option>').join(''))
 .replace('<!--discover-insights-->',()=>category==='all'?spotlight(entries):'')
 .replace('<!--discover-cards-->',()=>entries.map(card).join(''))
 .replace('<!--discover-count-->',e(entries.length+' games'))
 .replace('<!--discover-data-->',()=>jsonScript({games:entries,...twitchSnapshot,postsAvailable:publicCatalog.available,steamAsOf:steamSnapshot.asOf}))
 if(category!=='all')template=template.replace('data-discover-mode="all" aria-pressed="true"','data-discover-mode="all" aria-pressed="false"').replace('data-discover-mode="'+category+'" href="/games/'+category+'"','data-discover-mode="'+category+'" href="/games/'+category+'" aria-current="page"').replace('id="discoverInsights"','id="discoverInsights" hidden').replace('id="openCharts"','id="openCharts" hidden').replace(/<details id="aiTools"[\s\S]*?<\/main>/,'</main>')
 else template=template.replace('<thead id="columns"></thead>','<thead id="columns"><tr><th>Game</th><th>Developer</th><th>Genre</th></tr></thead>').replace('<tbody id="rows"></tbody>',()=>'<tbody id="rows">'+rows+'</tbody>')
 const html=await withGalleryFooter(template.replace("<!--header-->",header))
 const info=publicPages[pagePath]
 const schema={'@context':'https://schema.org','@type':'CollectionPage',name:info.title,description:info.description,url:canonical(pagePath),mainEntity:{'@type':'ItemList',numberOfItems:listing.length,itemListElement:listing.map((g,i)=>({'@type':'ListItem',position:i+1,name:g.name,url:canonical('/game/'+g.id)}))}}
 return new Response(seoHtml(html,{path:pagePath,...info,schema}),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':directory.available&&publicCatalog.available?'public, max-age=60, s-maxage=60':'no-store'}})
}
