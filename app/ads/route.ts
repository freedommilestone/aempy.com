import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {withGalleryFooter} from '../../lib/gallery-footer'
import {seoHtml} from '../../lib/gallery-seo'
export const dynamic='force-dynamic'
export async function GET(){
 const read=(file:string)=>readFile(path.join(process.cwd(),'public/gallery',file),'utf8')
 const [home,page]=await Promise.all([read('index.html'),read('ads-dashboard.html')])
 const header=home.slice(home.indexOf('<header>'),home.indexOf('</header>')+9)
 const html=await withGalleryFooter(page.replace('<!--header-->',()=>header))
 return new Response(seoHtml(html,{path:'/ads',title:'Ads dashboard | Aempy',description:'Your private advertiser campaigns and delivery.',noindex:true}),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}})
}
