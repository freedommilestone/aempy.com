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
  return new Response(await withGalleryFooter(page.replace("<!--header-->",header).replace("<!--games-->",()=>JSON.stringify({asOf:catalog.asOf,games}).replaceAll("<","\\u003c"))), {
    headers:{"Content-Type":"text/html; charset=utf-8"}
  });
}
