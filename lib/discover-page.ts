import {DiscoverGame,twitchSnapshot,isMobileGame,isConsoleGame,isBlockchainGame,consoleFamily} from "./discover-catalog"
import {seoHtml,canonical,publicPages,htmlEscape as escapeSeo,jsonScript} from "./gallery-seo"
import {readDirectory} from "./game-directory"
import {withGalleryFooter} from "./gallery-footer"
import {readFile} from "node:fs/promises"
import path from "node:path"
import catalog from "../app/games/catalog.json"
import original from "../app/games/data.json"
const games=catalog.games.map(g=>({...g,history:original.find(x=>x.id===g.id)?.history??g.history}))

function card(g:DiscoverGame,category:Category){
 const e=escapeSeo
 const platformLabel=category==='console'?[...new Set(g.platforms?.filter(p=>consoleFamily(p)).map(p=>({playstation:'PlayStation',xbox:'Xbox',switch:'Switch',switch2:'Switch 2'}[consoleFamily(p)!]))||[])].join(' / '):category==='mobile'?'Mobile':isBlockchainGame(g)?'Blockchain':g.community?'Community listing':isConsoleGame(g)?'Console':isMobileGame(g)?'Mobile':g.steam?'Steam':'Other platforms'
 return '<div class="discoverTile"><a class="discoverGameLink" href="/game/'+e(g.id)+'"><div class="discoverArt'+(g.portrait?' portrait':'')+'">'+(g.art?'<img src="'+e(g.art)+'" alt="" loading="lazy">':'<span>'+e(g.name)+'</span>')+'</div><strong>'+e(g.name)+'</strong></a><button type="button" class="discoverStar" data-discover-save="'+e(g.id)+'" aria-label="Save '+e(g.name)+'" aria-pressed="false">☆</button><div class="discoverMeta">'+e(g.genre)+' · '+e(platformLabel)+'</div></div>'
}
type Category='all'|'mobile'|'console'|'crypto'
const categoryInfo={
 all:{title:'Discover games',subtitle:'Explore the game directory, official links, gameplay and creators.',listTitle:'Explore games',listInfo:'Steam, console, mobile, blockchain and independent games.'},
 mobile:{title:'Mobile games',subtitle:'Discover games for iOS and Android, official store links and gameplay.',listTitle:'Mobile games',listInfo:'Official mobile sources; US store links where verified. Availability varies by region.'},
 console:{title:'Console games',subtitle:'Discover games for PlayStation, Xbox, Nintendo Switch and Switch 2.',listTitle:'Console games',listInfo:'Browse titles by console family. Check official sources for compatible models and editions.'},
 crypto:{title:'Crypto games',subtitle:'Discover blockchain and Web3 games, gameplay and creators.',listTitle:'Crypto games',listInfo:'Game listings only, not investment recommendations. Digital assets can lose value; Aempy payments stay in USD.'}
}
export async function renderDiscover(category:Category='all'){
 const read=(file:string)=>readFile(path.join(process.cwd(),"public/gallery",file),"utf8")
 const [home,page,directory]=await Promise.all([read("index.html"),read("games.html"),readDirectory()])
 const discoverGames=directory.games
 const listing=category==='mobile'?discoverGames.filter(isMobileGame):category==='console'?discoverGames.filter(isConsoleGame):category==='crypto'?discoverGames.filter(isBlockchainGame):discoverGames
 const pagePath=category==='all'?'/games':'/games/'+category
 const header=home.slice(home.indexOf("<header>"),home.indexOf("</header>")+9)
   .replace("location.reload()","location.href='/'")
   .replace("browse('Search')","document.getElementById('discoverQuery').focus()")
   .replace(">Discover Games<",' aria-current="page">Discover Games<')
 const rows=games.map(g=>'<tr><td><a href="/game/'+g.id+'">'+escapeSeo(g.name)+'</a></td><td>'+escapeSeo(g.dev)+'</td><td>'+escapeSeo(g.genres.join(', '))+'</td></tr>').join('')
 // Render the entire public directory in HTML so each canonical game link is
 // discoverable without JavaScript. The interactive view paginates on hydration.
 let template=page
 const infoCopy=categoryInfo[category]
 template=template.replace('Steam, console, mobile and independent games.',infoCopy.listInfo)
 if(category!=='all')template=template.replace('<h1>Discover games<span>.</span></h1><p>Explore the game directory, official links, gameplay and creators.</p>', '<h1>'+infoCopy.title+'<span>.</span></h1><p>'+infoCopy.subtitle+'</p>').replace('id="discoverTitle">Explore games','id="discoverTitle">'+infoCopy.listTitle).replace('data-discover-mode="all" aria-pressed="true"','data-discover-mode="all" aria-pressed="false"').replace('data-discover-mode="'+category+'" href="/games/'+category+'"','data-discover-mode="'+category+'" href="/games/'+category+'" aria-current="page"').replace('id="openCharts"','id="openCharts" hidden').replace('id="steamTools"','id="steamTools" hidden').replace(/<details id="aiTools"[\s\S]*?<\/main>/,'</main>').replace('<script id="snapshot" type="application/json"><!--games--></script>','').replace('<script src="/gallery/games.js"></script>','')
 if(category==='mobile')template=template.replace('id="mobilePlatformFilters" class="mobilePlatformFilters" role="group" aria-label="Mobile platforms" hidden','id="mobilePlatformFilters" class="mobilePlatformFilters" role="group" aria-label="Mobile platforms"')
 if(category==='console')template=template.replace('id="consolePlatformFilters" class="mobilePlatformFilters" role="group" aria-label="Console platforms" hidden','id="consolePlatformFilters" class="mobilePlatformFilters" role="group" aria-label="Console platforms"')

 const seeded=template.replace('<!--discover-cards-->',()=>listing.map(g=>card(g,category)).join('')).replace('<!--discover-count-->',String(listing.length)+' games').replace('<!--discover-data-->',()=>jsonScript({games:listing.map(({description,...g})=>g),...twitchSnapshot})).replace('<thead id="columns"></thead>','<thead id="columns"><tr><th>Game</th><th>Developer</th><th>Genre</th></tr></thead>').replace('<tbody id="rows"></tbody>',()=>'<tbody id="rows">'+rows+'</tbody>')
 const html=await withGalleryFooter(seeded.replace("<!--header-->",header).replace("<!--games-->",()=>jsonScript({asOf:catalog.asOf,games})))
 const info=publicPages[pagePath]
 const schema={'@context':'https://schema.org','@type':'CollectionPage',name:info.title,description:info.description,url:canonical(pagePath),mainEntity:{'@type':'ItemList',numberOfItems:listing.length,itemListElement:listing.map((g,i)=>({'@type':'ListItem',position:i+1,name:g.name,url:canonical('/game/'+g.id)}))}}
 return new Response(seoHtml(html,{path:pagePath,...info,schema}),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':directory.available?'public, max-age=60, s-maxage=60':'no-store'}})
}
