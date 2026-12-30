import {profileSavedCollections} from '../../../lib/saved-collections'
import {contentAllowed} from '../../../lib/age'
import {legacyBio} from '../../../lib/legacy-follows'
import {getProfilesByChannelKeys} from '../../../lib/public-profile'
import {readAudience} from '../../../lib/age-session'
import {readPublicReposts,repostedPosts,profileCollection,profileCollectionPath} from '../../../lib/repost-discovery'
import {getPublicProfile} from '../../../lib/public-profile'
import {htmlEscape as e,seoHtml,htmlResponse} from '../../../lib/gallery-seo'
import {withGalleryFooter} from '../../../lib/gallery-footer'
import {cards,readPublicCatalog} from '../../../lib/gallery-posts'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
export const dynamic='force-dynamic'
const labels={username:'Username',displayName:'Display name',avatar:'Profile picture'} as const
const date=(s:string)=>new Date(s).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'})
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params,audience=readAudience(req)
 let indexable=false
 let p:Awaited<ReturnType<typeof getPublicProfile>>=null,unavailable=false
 try{p=await getPublicProfile(id)}catch{unavailable=true}
 const home=await readFile(path.join(process.cwd(),'public/gallery/index.html'),'utf8')
 const header=home.slice(home.indexOf('<header>'),home.indexOf('</header>')+9)
 let content='<h1>Profile unavailable</h1><p>This public profile is unavailable.</p><a href="/">Back to Home</a>'
 if(p){
  const catalog=await readPublicCatalog(),all=catalog.posts.filter(x=>x.profileId===id),posts=all.filter(x=>contentAllowed(x,audience)).sort((a,b)=>b.created-a.created)
  indexable=all.some(x=>contentAllowed(x,'guest'))
  const page=Math.max(1,Math.min(67,Math.floor(Number(new URL(req.url).searchParams.get('page')))||1)),offset=(page-1)*30
  let bio:Awaited<ReturnType<typeof legacyBio>>
  try{if(p.channelKey){const unique=await getProfilesByChannelKeys([p.channelKey]);if(unique.get(p.channelKey)?.publicId===id)bio=await legacyBio(p.channelKey,id)}}catch{}
  const about=bio?'<div class="profileBio">'+(bio.bio?'<p>'+e(bio.bio)+'</p>':'')+(bio.location?'<p>'+e(bio.location)+'</p>':'')+(bio.links?.length?'<div class="profileLinks">'+bio.links.map(link=>{try{const url=new URL(link);return /^https?:$/.test(url.protocol)&&!url.username&&!url.password?'<a href="'+e(url.href)+'" target="_blank" rel="noopener noreferrer ugc nofollow">'+e(url.hostname)+' ↗</a>':''}catch{return ''}}).join('')+'</div>':'')+'</div>':''
  const reposts=await readPublicReposts(),collection=profileCollection(repostedPosts(catalog.posts,reposts.shares,audience),id)
  const shelves=await profileSavedCollections(id,catalog.posts).catch(()=>[])
  const publicCollection=(collection.length?'<p><a href="'+e(profileCollectionPath(id))+'">Public reposts · '+collection.length+' '+(collection.length===1?'post':'posts')+' →</a></p>':'')+shelves.map(c=>'<p><a href="'+e(c.href)+'">'+e(c.name)+' · '+c.count+' posts →</a></p>').join('')||'<p>No public collections yet.</p>'
  const rows=Object.entries(labels).map(([key,label])=>{
   const dates=p!.history![key as keyof NonNullable<typeof p.history>]
   return '<section class="identityHistoryRow"><div><h2>'+label+'</h2><p>'+dates.length+' '+(dates.length===1?'change':'changes')+(dates.length?' · Last changed '+e(date(dates.at(-1)!)):' · No recorded changes')+'</p></div>'+(dates.length?'<details><summary>View dates</summary><ol>'+[...dates].reverse().map(d=>'<li><time datetime="'+e(d)+'">'+e(date(d))+'</time></li>').join('')+'</ol></details>':'')+'</section>'
  }).join('')
  content='<a class="identityBack" href="/">← Home</a><section class="identityHero">'+(p.avatarUrl?'<img class="identityAvatar" src="'+e(p.avatarUrl)+'" alt="">':'<div class="identityAvatar">'+e(p.displayName.slice(0,1).toUpperCase())+'</div>')+'<div><h1>'+e(p.displayName)+'</h1><p class="profileHandle">@'+e(p.username)+'</p><small>Joined '+e(date(p.createdAt!))+'</small>'+about+'</div></section><section class="interestShowcase profileSocial" data-profile-social="'+e(id)+'"><div id="profileSocialStatus" role="status"></div><div id="profileSocialCounts"></div></section><nav class="profileTabs" aria-label="Profile sections"><a href="#profilePosts">Posts</a><a href="#profileInterests">Interests</a><a href="#profileCollections">Collections</a><a href="#profileAbout">About</a></nav><section class="interestShowcase profilePostShelf" id="profilePosts"><div class="profileShelfHeading"><h2>Posts</h2><span>'+posts.length+' available</span></div>'+(posts.length?'<div class="profilePostGrid">'+cards(posts.slice(offset,offset+30))+'</div>':'<p>No available posts yet.</p>')+(page>1?'<a class="profilePageLink" href="?page='+Math.max(1,page-1)+'#profilePosts">← Previous</a>':'')+(posts.length>offset+30?'<a class="profilePageLink" href="?page='+(page+1)+'#profilePosts">More posts →</a>':'')+'</section><section class="interestShowcase" id="profileInterests" data-interest-profile="'+e(id)+'"><h2>Games &amp; shows</h2><p>Shared interests and achievements.</p><div id="interestPublic" aria-live="polite"></div><div id="interestInvite" class="interestInvite" hidden></div></section><section class="interestShowcase" id="profileCollections"><h2>Public collections</h2>'+publicCollection+'</section><details class="identityTransparency" id="profileAbout"><summary>About this account</summary><p>Identity change history is recorded automatically since '+e(date(p.trackingSince!))+'. Dates are in UTC. Prior values and private account details are not displayed.</p>'+rows+'</details>'
 }
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Public profile | Aempy</title><link rel="stylesheet" href="/gallery/style.css"><link rel="stylesheet" href="/gallery/post-navigation.css"><link rel="stylesheet" href="/gallery/videos.css"><link rel="stylesheet" href="/gallery/profile.css"><link rel="stylesheet" href="/gallery/interests.css"></head><body class="cleanPost">'+header+'<main class="identityPage">'+content+'</main><!--site-footer--><script src="/gallery/post-navigation.js"></script><script>window.setupPostNavigation()</script><script src="/gallery/interests.js"></script></body></html>'
 const res=htmlResponse(seoHtml(await withGalleryFooter(html,audience),{path:'/profile/'+id,title:p?p.displayName+' (@'+p.username+') | Aempy':'Profile unavailable | Aempy',description:p?'Explore posts and shared interests by @'+p.username+' on Aempy.':'Profile unavailable.',noindex:!indexable}),p?200:unavailable?503:404,!indexable)
 res.headers.set('Cache-Control','private, no-store');res.headers.set('Vary','Cookie, Authorization');return res
}
