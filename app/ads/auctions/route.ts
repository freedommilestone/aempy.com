import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {withGalleryFooter} from '../../../lib/gallery-footer'
import {seoHtml} from '../../../lib/gallery-seo'
export const dynamic='force-dynamic'
export async function GET(){
 const read=(name:string)=>readFile(path.join(process.cwd(),'public/gallery',name),'utf8')
 const [home,page]=await Promise.all([read('index.html'),read('ads-auctions.html')])
 const header=home.slice(home.indexOf('<header>'),home.indexOf('</header>')+9)
 return new Response(seoHtml(await withGalleryFooter(page.replace('<!--header-->',()=>header)),{path:'/ads/auctions',title:'Placement auctions | Aempy',description:'Plan sealed offers for featured game and entertainment placements.',noindex:true}),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}})
}
