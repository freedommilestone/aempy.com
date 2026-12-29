import {canonical} from '../../lib/gallery-seo'
export const dynamic='force-static'
export async function GET(){
 return new Response('User-agent: *\nAllow: /\nSitemap: '+canonical('/sitemap.xml')+'\n',{headers:{'Content-Type':'text/plain; charset=utf-8'}})
}
