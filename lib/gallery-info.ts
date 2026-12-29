import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {withGalleryFooter} from './gallery-footer'
import {publicPage} from './gallery-seo'

export async function galleryInfo(file:string, replacements:Record<string,string>={}){
 const read=(name:string)=>readFile(path.join(process.cwd(),'public/gallery',name),'utf8')
 const [home,page]=await Promise.all([read('index.html'),read(file)])
 const header=home.slice(home.indexOf('<header>'),home.indexOf('</header>')+9)
 let html=page.replace('<!--header-->',()=>header)
 for(const [tag,value] of Object.entries(replacements))html=html.replace(tag,()=>value)
 return new Response(publicPage(await withGalleryFooter(html),'/'+file.replace(/\.html$/,'')),{headers:{'Content-Type':'text/html; charset=utf-8'}})
}
