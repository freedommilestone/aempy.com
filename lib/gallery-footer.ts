import {readFile} from 'node:fs/promises'
import path from 'node:path'

export async function withGalleryFooter(html:string){
 const footer=await readFile(path.join(process.cwd(),'public/gallery/footer.html'),'utf8')
 return html.replace('<!--site-footer-->',()=>footer)
}
