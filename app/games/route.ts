import {publicPage,htmlEscape as escapeSeo} from "../../lib/gallery-seo"
import {withGalleryFooter} from "../../lib/gallery-footer"
import { readFile } from "node:fs/promises";
import path from "node:path";
import catalog from "./catalog.json";
import original from "./data.json";
const games=catalog.games.map(g=>({...g,history:original.find(x=>x.id===g.id)?.history??g.history}));

export const dynamic = "force-static";
export async function GET() {
  const read = (file:string) => readFile(path.join(process.cwd(),"public/gallery",file),"utf8");
  const [home, page] = await Promise.all([read("index.html"), read("games.html")]);
  const header = home.slice(home.indexOf("<header>"),home.indexOf("</header>")+9)
    .replace("location.reload()", "location.href='/'")
    .replace("browse('Search')","document.getElementById('query').focus()")
    .replace(">Discover Games<",' aria-current="page">Discover Games<');
  const known=new Set([730,570,578080,413150,1245620])
  const rows=games.map(g=>'<tr><td><a href="'+(known.has(g.id)?'/game/'+g.id:'https://store.steampowered.com/app/'+g.id+'/')+'">'+escapeSeo(g.name)+'</a></td><td>'+escapeSeo(g.dev)+'</td><td>'+escapeSeo(g.genres.join(', '))+'</td></tr>').join('')
  const seeded=page.replace('<thead id="columns"></thead>','<thead id="columns"><tr><th>Game</th><th>Developer</th><th>Genre</th></tr></thead>').replace('<tbody id="rows"></tbody>',()=>'<tbody id="rows">'+rows+'</tbody>')
  return new Response(publicPage(await withGalleryFooter(seeded.replace("<!--header-->",header).replace("<!--games-->",()=>JSON.stringify({asOf:catalog.asOf,games}).replaceAll("<","\\u003c"))), "/games"), {
    headers:{"Content-Type":"text/html; charset=utf-8"}
  });
}
