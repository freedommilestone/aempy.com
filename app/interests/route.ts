import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {seoHtml,htmlResponse} from '../../lib/gallery-seo'
import {withGalleryFooter} from '../../lib/gallery-footer'
export const dynamic='force-dynamic'
export async function GET(req:Request){
 const url=new URL(req.url)
 // People discovery remains its own destination. Every personal-library
 // bookmark now opens the Interests section inside My Profile.
 if(!/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(url.searchParams.get('people')||'')){
  const dest=new URL('/account?view=profile&section=interests',url.origin),add=url.searchParams.get('add')
  if(add&&/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(add))dest.searchParams.set('add',add)
  return new Response(null,{status:307,headers:{Location:dest.pathname+dest.search,'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}})
 }
 const home=await readFile(path.join(process.cwd(),'public/gallery/index.html'),'utf8'),header=home.slice(home.indexOf('<header>'),home.indexOf('</header>')+9)
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Find people | Aempy</title><link rel="stylesheet" href="/gallery/style.css"><link rel="stylesheet" href="/gallery/post-navigation.css"><link rel="stylesheet" href="/gallery/profile.css"><link rel="stylesheet" href="/gallery/interests.css"><link rel="stylesheet" href="/gallery/activity-badge.css"></head><body class="cleanPost">'+header+'<main class="identityPage interestsPage"><a class="identityBack" href="/account">← Account</a><div class="interestHero"><p>SHARED INTERESTS</p><h1>Find people<span>.</span></h1><p>Connect through games, anime and movies you enjoy.</p></div><p id="interestStatus" role="status">Loading your activity…</p><a id="interestSignIn" href="/account?returnTo=%2Finterests" hidden>Open account →</a><section id="interestManage" hidden><button id="interestAdd" class="interestLink interestAdd" type="button">＋ Log activity</button><div class="interestActions browseSearchPanel" id="interestSearchPanel" hidden><label>Find a title<input id="interestSearch" type="search" placeholder="Search games, anime, movies" autocomplete="off"></label><div id="interestResults"></div></div><div id="inviteSetting" class="interestSetting" hidden><label><input type="checkbox" id="allowInvites"> Allow community invitations</label><small>Only from community owners or moderators. Off by default.</small></div><div class="interestListHead"><h2>My Activity</h2><a id="interestProfile" href="/account">View profile →</a></div><nav id="interestTabs" aria-label="Filter library"><button data-kind="all" aria-pressed="true">All</button><button data-kind="game" aria-pressed="false">Games</button><button data-kind="show" aria-pressed="false">Shows &amp; movies</button></nav><div id="interestList"></div></section><section id="interestPeople" hidden><h2 id="interestPeopleTitle">People with this interest</h2><p>Members who chose to share their self-reported activity for this title.</p><a id="interestCommunityLink" class="interestLink" href="/communities">Community &amp; parties →</a><div id="interestPeopleList"></div><a href="/account?view=profile&amp;section=interests">My Profile →</a></section></main><!--site-footer--><script src="/gallery/post-navigation.js"></script><script src="/gallery/activity-badge.js"></script><script src="/gallery/interests.js"></script></body></html>'
 const res=htmlResponse(seoHtml(await withGalleryFooter(html),{title:'Find people | Aempy',description:'Find members with shared games and entertainment interests.',path:'/interests',noindex:true}),200,true)
 res.headers.set('X-Robots-Tag','noindex, nofollow');return res
}
