import {discoverGames,DiscoverGame,twitchSnapshot} from "../../lib/discover-catalog"
import {publicPage,htmlEscape as escapeSeo,jsonScript} from "../../lib/gallery-seo"
import {withGalleryFooter} from "../../lib/gallery-footer"
import { readFile } from "node:fs/promises";
import path from "node:path";
import catalog from "./catalog.json";
import original from "./data.json";
const games=catalog.games.map(g=>({...g,history:original.find(x=>x.id===g.id)?.history??g.history}));

function card(g:DiscoverGame){
 const e=escapeSeo
 return '<div class="discoverTile"><a class="discoverGameLink" href="/game/'+e(g.id)+'"><div class="discoverArt'+(g.portrait?' portrait':'')+'">'+(g.art?'<img src="'+e(g.art)+'" alt="" loading="lazy">':'<span>'+e(g.name)+'</span>')+'</div><strong>'+e(g.name)+'</strong></a><button type="button" class="discoverStar" data-discover-save="'+e(g.id)+'" aria-label="Save '+e(g.name)+'" aria-pressed="false">☆</button><div class="discoverMeta">'+e(g.genre)+' · '+(g.steam?'Steam':'Other platforms')+'</div></div>'
}
export const dynamic = "force-static";
export async function GET() {
  const read = (file:string) => readFile(path.join(process.cwd(),"public/gallery",file),"utf8");
  const [home, page] = await Promise.all([read("index.html"), read("games.html")]);
  const header = home.slice(home.indexOf("<header>"),home.indexOf("</header>")+9)
    .replace("location.reload()", "location.href='/'")
    .replace("browse('Search')","document.getElementById('discoverQuery').focus()")
    .replace(">Discover Games<",' aria-current="page">Discover Games<');
  const known=new Set(games.map(g=>g.id))
  const rows=games.map(g=>'<tr><td><a href="'+(known.has(g.id)?'/game/'+g.id:'https://store.steampowered.com/app/'+g.id+'/')+'">'+escapeSeo(g.name)+'</a></td><td>'+escapeSeo(g.dev)+'</td><td>'+escapeSeo(g.genres.join(', '))+'</td></tr>').join('')
  const seeded=page.replace('<!--discover-cards-->',()=>discoverGames.slice(0,24).map(card).join('')).replace('<!--discover-data-->',()=>jsonScript({games:discoverGames.map(({description,...g})=>g),...twitchSnapshot})).replace('<thead id="columns"></thead>','<thead id="columns"><tr><th>Game</th><th>Developer</th><th>Genre</th></tr></thead>').replace('<tbody id="rows"></tbody>',()=>'<tbody id="rows">'+rows+'</tbody>')
  return new Response(publicPage(await withGalleryFooter(seeded.replace("<!--header-->",header).replace("<!--games-->",()=>JSON.stringify({asOf:catalog.asOf,games}).replaceAll("<","\\u003c"))), "/games"), {
    headers:{"Content-Type":"text/html; charset=utf-8"}
  });
}
