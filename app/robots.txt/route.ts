import {canonical} from '../../lib/gallery-seo'
export const dynamic='force-static'
export async function GET(){
 return new Response('# Public search and browsing crawlers may access directory pages.\nUser-agent: OAI-SearchBot\nUser-agent: Claude-SearchBot\nUser-agent: Claude-User\nUser-agent: Googlebot\nUser-agent: Bingbot\nAllow: /\n\nUser-agent: *\nAllow: /\nSitemap: '+canonical('/sitemap.xml')+'\n',{headers:{'Content-Type':'text/plain; charset=utf-8'}})
}
