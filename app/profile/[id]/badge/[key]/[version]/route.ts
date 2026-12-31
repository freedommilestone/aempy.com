import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {badgeThread,parseBadgeThread} from '../../../../../../lib/interest-library'
import {seoHtml,htmlResponse,htmlEscape as e} from '../../../../../../lib/gallery-seo'
import {withGalleryFooter} from '../../../../../../lib/gallery-footer'
export const dynamic='force-dynamic'
export async function GET(_req:Request,{params}:{params:Promise<{id:string;key:string;version:string}>}){
 const {id,key,version}=await params,thread=badgeThread(id,key,version),parsed=parseBadgeThread(thread)
 if(!parsed)return new Response('Badge unavailable',{status:404,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}})
 const home=await readFile(path.join(process.cwd(),'public/gallery/index.html'),'utf8'),header=home.slice(home.indexOf('<header>'),home.indexOf('</header>')+9)
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Interest discussion | Aempy</title><link rel="stylesheet" href="/gallery/style.css"><link rel="stylesheet" href="/gallery/post-navigation.css"><link rel="stylesheet" href="/gallery/profile.css"><link rel="stylesheet" href="/gallery/interests.css"><link rel="stylesheet" href="/gallery/activity-badge.css"><link rel="stylesheet" href="/gallery/comments.css"></head><body class="cleanPost"><!--header--><main class="identityPage badgePage" data-badge="'+e(thread)+'"><a class="identityBack" href="/profile/'+e(id)+'">← Profile</a><p id="badgeStatus" role="status">Loading badge…</p><section id="badgeIdentity" class="identityHero" hidden></section><section id="badgeDiscussion" class="interestShowcase" hidden><h2>Ask &amp; support</h2><p>Connect over shared interests. Paid comments support the member who earned this self-reported badge.</p><div class="discussion" id="badgeThread"></div></section></main><!--site-footer--><script src="/gallery/post-navigation.js"></script><script src="/gallery/comments.js"></script><script src="/gallery/activity-badge.js"></script><script src="/gallery/badge-discussion.js"></script></body></html>'
 const response=htmlResponse(seoHtml(await withGalleryFooter(html.replace('<!--header-->',header)),{path:parsed.href,title:'Interest badge discussion | Aempy',description:'Discussion about a member’s shared interests.',noindex:true}),200,true)
 response.headers.set('X-Robots-Tag','noindex, nofollow');return response
}
