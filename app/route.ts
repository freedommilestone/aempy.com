import {withGalleryFooter} from "../lib/gallery-footer"
import {readFile} from 'node:fs/promises';
import path from 'node:path';
export const dynamic='force-static';
export async function GET(){
 const read=(file:string)=>readFile(path.join(process.cwd(),'public/gallery',file),'utf8');
 const [spotlight,page,picks]=await Promise.all([read('index.html'),read('videos.html'),read('picks.json')]);
 const header=spotlight.slice(spotlight.indexOf('<header>'),spotlight.indexOf('</header>')+9)
   .replace('href="/"','href="/" aria-current="page"')
   .replace("browse('Search')","document.getElementById('videoSearch').focus()");
 return new Response(await withGalleryFooter(page.replace('<!--header-->',header).replace('<!--curated-picks-->', '<script>window.AEMPY_PICKS='+JSON.stringify(JSON.parse(picks)).replaceAll('<','\\u003c')+';</script>')),{headers:{'Content-Type':'text/html; charset=utf-8'}});
}
