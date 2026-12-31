// Visual examples are UI only. They are never catalog posts, engagement,
// payment records or indexed content. No video soundtrack is imported.
import {steamSnapshot,type DirectoryEntry} from './discover-metrics'
import verifiedPortraits from '../app/games/portrait-covers.json'
import type {Audience} from './age'
import {htmlEscape as e} from './gallery-seo'

const portraitIds=new Set(verifiedPortraits.appIds)
type PreviewFrame={url:string;label:string;portrait:boolean;fallback?:string}
const bySteamId=new Map(steamSnapshot.games.map(g=>[String(g.id),g]))
// Guest/teen visitors retain the existing public covers, but unreviewed
// gameplay screenshots are not exposed before age eligibility is confirmed.
// A small set of nonviolent game storefront screenshots can be shown to all.
const familyScreens=new Set(['413150','1551360','255710','227300'])
export function gamePreviewFrames(g:DirectoryEntry,audience:Audience):PreviewFrame[]{
 const id=String(g.id)
 // Prefer source-matched, verified Steam library covers rather than cropping
 // a wide capsule into a poster. Existing artwork is the failure fallback.
 const portrait=g.steam&&!g.portrait&&/^\d+$/.test(id)&&portraitIds.has(id)?'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'+id+'/library_600x900.jpg':null
 const art:PreviewFrame[]=portrait?[{url:portrait,label:'Game artwork',portrait:true,...(g.art?{fallback:g.art}:{})}]:g.art?[{url:g.art,label:'Game artwork',portrait:!!g.portrait}]:[]
 const steam=bySteamId.get(String(g.id))
 const shots=(audience==='adult'||familyScreens.has(String(g.id)))&&steam?
  (steam.shots||[]).filter(s=>typeof s==='string'&&/^https:\/\/(?:shared\.akamai\.steamstatic\.com|cdn\.akamai\.steamstatic\.com|cdn\.cloudflare\.steamstatic\.com|shared\.fastly\.steamstatic\.com|cdn\.fastly\.steamstatic\.com)\/[^?#]+\.(?:jpg|jpeg|png)(?:\?[^#]*)?$/i.test(s)).slice(0,3).map(url=>({url,label:'Steam store screenshot',portrait:false})): []
 return [...art,...shots].filter((f,i,a)=>a.findIndex(x=>x.url===f.url)===i)
}
export const previewButton=(title:string,frames:{url:string}[],kind:'video'|'short'='video')=>'data-sample-title="'+e(title)+'" data-sample-kind="'+kind+'" data-sample-images="'+e(JSON.stringify(frames.map(f=>f.url)))+'"'
type Example={title:string;game:string;kind:'video'|'short'|'article';art:string;frames?:string[];text?:string;motion?:string}
const examples:Example[]=[
 {title:'A relaxing evening on the farm',game:'Stardew Valley',kind:'video',motion:'farm',art:'/gallery/clips/farm.webp',frames:['/gallery/clips/farm.webp','/gallery/games/413150.jpg']},
 {title:'One perfect drive through the countryside',game:'Forza Horizon 5',kind:'short',motion:'car',art:'/gallery/clips/car.webp',frames:['/gallery/clips/car.webp','/gallery/games/1551360.jpg']},
 {title:'Five things to consider before starting a new farm',game:'Stardew Valley',kind:'article',art:'/gallery/games/413150.jpg',text:'Choose a farm layout that fits the way you like to play. Start with a small crop plot, explore the town, talk to villagers and keep some time for fishing or mining. Set a small goal for each in-game day rather than trying to do everything at once. This is an illustrative sample article, not a community submission.'},
 {title:'Designing a city from the ground up',game:'Cities: Skylines',kind:'video',motion:'city',art:'/gallery/games/255710.jpg',frames:['/gallery/games/255710.jpg']},
]
const titleIcon='<span class="samplePlay" aria-hidden="true"></span>'
export function sampleHomeHtml(){
 return '<div class="sampleFeedNotice" data-nosnippet><strong>Sample feed</strong><span>Example posts only · No live engagement or payments</span></div>'+examples.map(p=>{
 const format=p.kind==='article'?'Article':p.kind==='short'?'Short':'Video'
 const attrs=p.kind==='article'?'data-sample-title="'+e(p.title)+'" data-sample-kind="article" data-sample-text="'+e(p.text)+'"':previewButton(p.title,(p.frames||[p.art]).map(url=>({url})),p.kind)
 const meta='<div class="sampleHomeMeta"><span class="sampleAvatar" aria-hidden="true">a.</span><div><strong>'+e(p.title)+'</strong><small>Aempy sample · '+e(p.game)+' · '+format+'</small></div></div>'
 const motion=p.motion?' data-sample-motion="'+e(p.motion)+'"':''
 const media='<button type="button" class="sampleHomeMedia '+(p.kind==='short'?'samplePortrait':'')+'" '+attrs+motion+' aria-label="'+e((p.kind==='article'?'Read sample: ':'Play silent sample: ')+p.title)+'"><img src="'+e(p.art)+'" alt="" loading="lazy" decoding="async"><span class="sampleFormat">Sample '+format.toLowerCase()+'</span>'+(p.kind==='article'?'<span class="sampleArticleLabel">Read article →</span>':titleIcon)+'</button>'
 return '<article class="clip homeClip sampleHomeClip" data-nosnippet>'+media+meta+(p.kind==='article'?'<p class="sampleArticleExcerpt">A few practical ideas for finding your own pace in a new game.</p>':'')+'</article>'
 }).join('')
}
