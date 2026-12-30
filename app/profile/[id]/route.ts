import {readAudience} from '../../../lib/age-session'
import {readPublicReposts,repostedPosts,profileCollection,profileCollectionPath} from '../../../lib/repost-discovery'
import {getPublicProfile} from '../../../lib/public-profile'
import {htmlEscape as e,seoHtml,htmlResponse} from '../../../lib/gallery-seo'
import {withGalleryFooter} from '../../../lib/gallery-footer'
import {channelPath,readPublicCatalog} from '../../../lib/gallery-posts'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
export const dynamic='force-dynamic'
const labels={username:'Username',displayName:'Display name',channelName:'Channel name',avatar:'Profile picture'} as const
const date=(s:string)=>new Date(s).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'})
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params
 let p:Awaited<ReturnType<typeof getPublicProfile>>=null,unavailable=false
 try{p=await getPublicProfile(id)}catch{unavailable=true}
 const home=await readFile(path.join(process.cwd(),'public/gallery/index.html'),'utf8')
 const header=home.slice(home.indexOf('<header>'),home.indexOf('</header>')+9)
 let content='<h1>Profile unavailable</h1><p>This public profile is unavailable.</p><a href="/">Back to Home</a>'
 if(p){
  const catalog=await readPublicCatalog(),hasChannel=catalog.posts.some(x=>x.profileId===id)
  const reposts=await readPublicReposts(),collection=profileCollection(repostedPosts(catalog.posts,reposts.shares,readAudience(req)),id)
  const publicCollection=collection.length?'<p><a href="'+e(profileCollectionPath(id))+'">Public repost collection · '+collection.length+' '+(collection.length===1?'post':'posts')+' →</a></p>':''
  const rows=Object.entries(labels).map(([key,label])=>{
   const dates=p!.history![key as keyof NonNullable<typeof p.history>]
   return '<section class="identityHistoryRow"><div><h2>'+label+'</h2><p>'+dates.length+' '+(dates.length===1?'change':'changes')+(dates.length?' · Last changed '+e(date(dates.at(-1)!)):' · No recorded changes')+'</p></div>'+(dates.length?'<details><summary>View dates</summary><ol>'+[...dates].reverse().map(d=>'<li><time datetime="'+e(d)+'">'+e(date(d))+'</time></li>').join('')+'</ol></details>':'')+'</section>'
  }).join('')
  content='<a class="identityBack" href="/">← Home</a><section class="identityHero">'+(p.avatarUrl?'<img class="identityAvatar" src="'+e(p.avatarUrl)+'" alt="">':'<div class="identityAvatar">'+e(p.displayName.slice(0,1).toUpperCase())+'</div>')+'<div><p class="identityEyebrow">PUBLIC AEMPY PROFILE</p><h1>'+e(p.displayName)+'</h1><p>@'+e(p.username)+'</p><p>Channel: '+e(p.channelName)+'</p><small>Profile created '+e(date(p.createdAt!))+'</small>'+(hasChannel?'<p><a href="'+e(channelPath(p.channelKey!))+'">View channel →</a></p>':'')+publicCollection+'</div></section><section class="interestShowcase profileSocial" data-profile-social="'+e(id)+'"><div id="profileSocialStatus" role="status"></div><div id="profileSocialCounts"></div></section><section class="interestShowcase" data-interest-profile="'+e(id)+'"><h2>Games &amp; shows</h2><p>Personal badges, shared by this member.</p><div id="interestPublic" aria-live="polite"></div><div id="interestInvite" class="interestInvite" hidden></div></section><section class="identityTransparency"><h2>About this account</h2><p>Identity change history is recorded automatically since '+e(date(p.trackingSince!))+'. Dates are in UTC. Prior values and private account details are not displayed.</p>'+rows+'</section>'
 }
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Public profile | Aempy</title><link rel="stylesheet" href="/gallery/style.css"><link rel="stylesheet" href="/gallery/post-navigation.css"><link rel="stylesheet" href="/gallery/profile.css"><link rel="stylesheet" href="/gallery/interests.css"></head><body class="cleanPost">'+header+'<main class="identityPage">'+content+'</main><!--site-footer--><script src="/gallery/post-navigation.js"></script><script>window.setupPostNavigation()</script><script src="/gallery/interests.js"></script></body></html>'
 return htmlResponse(seoHtml(await withGalleryFooter(html,readAudience(req)),{path:'/profile/'+id,title:p?p.displayName+' (@'+p.username+') | Aempy':'Profile unavailable | Aempy',description:'Public identity and recorded change history on Aempy.',noindex:true}),p?200:unavailable?503:404,true)
}
