import {readFile} from 'node:fs/promises';
import path from 'node:path';
export const dynamic='force-static';
export async function GET(){
 const read=(file:string)=>readFile(path.join(process.cwd(),'public/gallery',file),'utf8');
 const [spotlight,page]=await Promise.all([read('index.html'),read('videos.html')]);
 const header=spotlight.slice(spotlight.indexOf('<header>'),spotlight.indexOf('</header>')+9)
   .replace('href="/"','href="/" aria-current="page"')
   .replace("browse('Search')","document.getElementById('videoSearch').focus()");
 return new Response(page.replace('<!--header-->',header),{headers:{'Content-Type':'text/html; charset=utf-8'}});
}
