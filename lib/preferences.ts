import {get,put} from '@/lib/private-storage'
import {createHash} from 'node:crypto'
import {normalizeGame,isConsoleGame,isMobileGame,isGameBoyGame,type DiscoverGame} from './discover-catalog'
import {mediaTitles} from './media-directory'
import type {PublicPost} from './gallery-posts'
export const interestTopics=[
 {id:'mmorpg',label:'MMORPGs',icon:'⚔',genres:['MMORPG','Massively Multiplayer']},
 {id:'rpg',label:'RPG & adventure',icon:'◇',genres:['RPG','Adventure','Action RPG','JRPG']},
 {id:'shooter',label:'Shooters',icon:'◎',genres:['FPS','Shooter','Battle royale','First-person shooter']},
 {id:'strategy',label:'Strategy',icon:'♟',genres:['Strategy','MOBA','RTS','Card Game']},
 {id:'sim',label:'Cozy & simulation',icon:'✿',genres:['Simulation','Farming','Cozy','Casual']},
 {id:'racing',label:'Racing & sports',icon:'◈',genres:['Racing','Sports']},
 {id:'indie',label:'Indie games',icon:'✦',genres:['Indie']},
 {id:'mobile',label:'Mobile games',icon:'▯',platform:'mobile'},
 {id:'console',label:'Console games',icon:'▱',platform:'console'},
 {id:'gameboy',label:'Retro & Game Boy',icon:'▣',platform:'gameboy'},
 {id:'tcg',label:'Trading card games',icon:'♠',genres:['Trading Card Game']},
 {id:'board-games',label:'Board games',icon:'♟',genres:['Board Game']},
 {id:'pc',label:'PC games',icon:'▣',platform:'pc'},
 {id:'guides',label:'Guides & reviews',icon:'▤',categories:['Guides','Reviews','Articles']},
 {id:'highlights',label:'Gaming clips',icon:'▶',categories:['Highlights','Speedruns','Gameplay']},
 {id:'anime',label:'Anime',icon:'✧',media:'anime'},
 {id:'movies',label:'Movies',icon:'▣',media:'movies'},
 {id:'ai-anime',label:'AI anime',icon:'✧',ai:['anime']},
 {id:'ai-shows',label:'AI shows & series',icon:'▣',ai:['show'],series:true},
 {id:'ai-films',label:'AI short films',icon:'▦',ai:['film']},
 {id:'ai-clips',label:'AI clips',icon:'▷',ai:['clip']}
] as const
export type Preferences={topics:string[];games:string[];completed:boolean}
export const blankPreferences:Preferences={topics:[],games:[],completed:false}
const topicIds=new Set<string>(interestTopics.map(t=>t.id))
export function parsePreferences(input:unknown,allowedGames?:Set<string>):Preferences|null{
 if(!input||typeof input!=='object')return null
 const {topics,games,completed}=input as Record<string,unknown>
 if(!Array.isArray(topics)||topics.length>8||!topics.every(t=>typeof t==='string'&&topicIds.has(t))||!Array.isArray(games)||games.length>12||!games.every(g=>typeof g==='string'&&/^[a-z0-9-]{1,80}$/.test(g)&&(!allowedGames||allowedGames.has(g)))||typeof completed!=='boolean')return null
 return {topics:[...new Set(topics as string[])],games:[...new Set(games as string[])],completed}
}
const preferencePath=(uid:string)=>'community/preferences/'+createHash('sha256').update('aempy-preferences:'+uid).digest('hex')+'.json'
export async function readPreferences(uid:string){
 const blob=await get(preferencePath(uid),{access:'private',useCache:false})
 const value=blob?.stream?parsePreferences(await new Response(blob.stream).json()):blankPreferences
 if(!value)throw Error('Preferences unavailable')
 return {value,etag:blob?.blob.etag}
}
export async function savePreferences(uid:string,value:Preferences){
 for(let attempt=0;attempt<4;attempt++){
  const {etag}=await readPreferences(uid)
  try{await put(preferencePath(uid),JSON.stringify(value),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return}
  catch(e){if(attempt===3)throw e}
 }
}
export function preferenceSignals(value:Preferences,games:DiscoverGame[]){
 const selected=new Set(value.games),topics=new Set(value.topics)
 const descriptors=interestTopics.filter(t=>topics.has(t.id))
 const genres=new Set(descriptors.flatMap(t=>'genres' in t?t.genres.map(normalizeGame):[]))
 const exact=[...new Set(games.filter(g=>selected.has(String(g.id))).flatMap(g=>g.aliases))]
 const platforms=new Set(descriptors.flatMap(t=>'platform' in t?[t.platform]:[]))
 const related=[...new Set(games.filter(g=>g.genres.some(x=>genres.has(normalizeGame(x)))||genres.has(normalizeGame(g.genre))||platforms.has('mobile')&&isMobileGame(g)||platforms.has('console')&&isConsoleGame(g)||platforms.has('gameboy')&&isGameBoyGame(g)||platforms.has('pc')&&(g.steam||g.platforms?.some(p=>/^(Windows|macOS|Linux|PC)/i.test(p)))).flatMap(g=>g.aliases))]
 const categories=[...new Set(descriptors.flatMap(t=>'categories' in t?[...t.categories]:[]))]
 const ai=[...new Set(descriptors.flatMap(t=>'ai' in t?[...t.ai]:[]))]
 const mediaKinds=new Set(descriptors.flatMap(t=>'media' in t?[t.media]:[]))
 const media=mediaTitles.filter(t=>mediaKinds.has('anime')&&t.anime||mediaKinds.has('movies')&&t.format==='movie').map(t=>t.id)
 return {exact,related,categories,ai,media,series:descriptors.some(t=>'series' in t&&t.series)}
}
export function creatorSuggestions(posts:PublicPost[]){
 const creators=new Map<string,{channel:string;label:string;avatar?:string;profileId?:string;posts:number;latest:number;sample:string;game:string;aiTypes:string[]}>()
 for(const p of posts){
  const old=creators.get(p.channel)
  if(old){old.posts++;if(p.ai&&!old.aiTypes.includes(p.ai.type))old.aiTypes.push(p.ai.type);if(p.created>old.latest){old.latest=p.created;old.sample=p.id;old.game=p.game}}
  else creators.set(p.channel,{channel:p.channel,label:p.username?'@'+p.username:p.channelLabel||p.channel,profileId:p.profileId,avatar:p.channelAvatar,posts:1,latest:p.created,sample:p.id,game:p.game,aiTypes:p.ai?[p.ai.type]:[]})
 }
 return [...creators.values()].sort((a,b)=>b.posts-a.posts||b.latest-a.latest||a.label.localeCompare(b.label)).slice(0,40).map(({latest,...p})=>p)
}
