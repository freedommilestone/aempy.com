import catalog from '../app/games/catalog.json'
import extra from '../app/games/discover-extra.json'
export type DiscoverGame={id:string|number;name:string;genre:string;genres:string[];aliases:string[];art:string|null;portrait:boolean;official:string;twitch:string|null;steam:boolean;tracked:boolean;free:boolean|null;top:boolean;dev?:string;description?:string}
export const normalizeGame=(value:string)=>value.normalize('NFKD').replace(/[®™]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
export const twitchSnapshot={asOf:extra.asOf,source:extra.source}
const topIds=new Set(extra.top.map(String))
const topNames:Record<number,string>={730:'Counter-Strike',2694490:'Path of Exile 2',3240220:'Grand Theft Auto V',570:'Dota 2',2357570:'Overwatch',2767030:'Marvel Rivals',381210:'Dead by Daylight',1422450:'Deadlock',1172470:'Apex Legends',252490:'Rust',359550:'Rainbow Six Siege',578080:'PUBG: BATTLEGROUNDS',1364780:'Street Fighter 6',1245620:'ELDEN RING'}
const names:Record<number,string>={730:'Counter-Strike 2',578080:'PUBG: BATTLEGROUNDS',1245620:'Elden Ring',3240220:'Grand Theft Auto V Enhanced'}
const alias:Record<number,string[]>={730:['cs2','counterstrike','counterstrike2'],570:['dota2'],578080:['pubg','pubgbattlegrounds','playerunknownsbattlegrounds'],413150:['stardewvalley'],1245620:['eldenring'],3240220:['gta5','gtav','grand theft auto v','grand theft auto 5'],2357570:['overwatch2','overwatch'],359550:['r6','rainbow six siege'],1172470:['apex legends'],2694490:['poe2','path of exile 2'],238960:['poe','path of exile']}
const missingTwitchArt=new Set(['ROB RUN'])
const twitchArtIds:Record<string,string>={'Grand Theft Auto VI':'1867279146_IGDB','AION 2':'771448419_IGDB'}
const slug=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
const twitchUrl=(name:string)=>'https://www.twitch.tv/directory/category/'+slug(name)
const cover=(name:string)=>'https://static-cdn.jtvnw.net/ttv-boxart/'+encodeURIComponent(twitchArtIds[name]||name)+'-285x380.jpg'
const steamUrl=(id:number)=>'https://store.steampowered.com/app/'+id+'/'
const steamArt=(id:number)=>'https://cdn.cloudflare.steamstatic.com/steam/apps/'+id+'/header.jpg'
const genreFor=(g:typeof catalog.games[number])=>g.genres.includes('Indie')?'Indie':g.genres.includes('RPG')?'RPG':g.genres.find(k=>k!=='Free To Play'&&k!=='Early Access')||'Game'
const steam:DiscoverGame[]=catalog.games.map(g=>{
 const name=names[g.id]||g.name.replace(/[®™]/g,'').trim(),genre=genreFor(g)
 return {id:g.id,name,genre,genres:g.genres,aliases:[normalizeGame(name),...(alias[g.id]||[]).map(normalizeGame)],art:'/gallery/games/'+g.id+'.jpg',portrait:false,official:steamUrl(g.id),twitch:topNames[g.id]?twitchUrl(topNames[g.id]):null,steam:true,tracked:true,free:g.free,top:topIds.has(String(g.id)),dev:g.dev,description:g.desc}
})
const newGames:DiscoverGame[]=extra.games.map(g=>{
 const isSteam=typeof g.id==='number'
 return {id:g.id,name:g.name,genre:g.genre,genres:[g.genre],aliases:[normalizeGame(g.name),...g.aliases.map(normalizeGame)],art:isSteam?steamArt(g.id as number):missingTwitchArt.has(g.twitch)?null:cover(g.twitch),portrait:!isSteam,official:g.official||(isSteam?steamUrl(g.id as number):twitchUrl(g.twitch)),twitch:twitchUrl(g.twitch),steam:isSteam,tracked:false,free:g.free,top:topIds.has(String(g.id))}
})
const all=[...steam,...newGames]
export const discoverGames=[...extra.top.map(id=>all.find(g=>String(g.id)===String(id))).filter((g):g is DiscoverGame=>!!g),...newGames.filter(g=>!g.top),...steam.filter(g=>!g.top)]
export const gameById=(id:string)=>discoverGames.find(g=>String(g.id)===id)
export const popularGamePages=[730,570,578080,413150,1245620].map(id=>gameById(String(id))!)
