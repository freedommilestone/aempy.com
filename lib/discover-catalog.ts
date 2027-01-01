import catalog from '../app/games/catalog.json'
import extra from '../app/games/discover-extra.json'
import directoryProfiles from '../app/games/directory-profiles.json'
import mobileDirectory from '../app/games/mobile-directory.json'
import platformDirectory from '../app/games/platform-directory.json'
import retroTCG from '../app/games/retro-tcg-directory.json'
import boardDirectory from '../app/games/board-games-directory.json'
export type DiscoverGame={id:string|number;name:string;genre:string;genres:string[];aliases:string[];art:string|null;portrait:boolean;official:string;twitch:string|null;steam:boolean;tracked:boolean;free:boolean|null;top:boolean;dev?:string;description?:string;platforms?:string[];modes?:string[];community?:boolean;sourceDate?:string;releaseStatus?:string;releaseDate?:string;verifiedFacts?:boolean;sourceUrls?:string[];priceNote?:string;mobileStores?:{appStore?:string;googlePlay?:string;officialMobile?:string};mobilePublisher?:string;mobileSourceDate?:string;mobilePriceNote?:string;mobileListing?:boolean;blockchain?:boolean;platformSources?:string[];platformSourceDate?:string}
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
 return {id:g.id,name,genre,genres:g.genres,aliases:[normalizeGame(name),...(alias[g.id]||[]).map(normalizeGame)],art:'/gallery/games/'+g.id+'.jpg',portrait:false,official:steamUrl(g.id),twitch:topNames[g.id]?twitchUrl(topNames[g.id]):null,steam:true,tracked:true,free:g.free,top:topIds.has(String(g.id)),dev:g.dev,description:g.desc,platforms:g.os.map(os=>(({windows:'Windows',mac:'macOS',linux:'Linux'} as Record<string,string>)[os]||os)),modes:g.modes,sourceDate:catalog.asOf}
})
const newGames:DiscoverGame[]=extra.games.map(g=>{
 const isSteam=typeof g.id==='number'
 const profile=(directoryProfiles as Record<string,{developer:string;description:string;platforms:string[];priceNote:string;sources:string[];checked:string;releaseStatus?:string;releaseDate?:string;free?:boolean}>)[String(g.id)]
 return {id:g.id,name:g.name,genre:g.genre,genres:[g.genre],aliases:[normalizeGame(g.name),...g.aliases.map(normalizeGame)],art:isSteam?steamArt(g.id as number):missingTwitchArt.has(g.twitch)?null:cover(g.twitch),portrait:!isSteam,official:g.official||(isSteam?steamUrl(g.id as number):twitchUrl(g.twitch)),twitch:twitchUrl(g.twitch),steam:isSteam,tracked:false,free:g.free,top:topIds.has(String(g.id)),...(profile?{dev:profile.developer,description:profile.description,platforms:profile.platforms,priceNote:profile.priceNote,releaseStatus:profile.releaseStatus,releaseDate:profile.releaseDate,free:profile.free??g.free,sourceDate:profile.checked,sourceUrls:profile.sources,verifiedFacts:true}: {})}
})
const all=[...steam,...newGames]
const originalGames=[...extra.top.map(id=>all.find(g=>String(g.id)===String(id))).filter((g):g is DiscoverGame=>!!g),...newGames.filter(g=>!g.top),...steam.filter(g=>!g.top)]
const mobileById=new Map(mobileDirectory.games.map(g=>[g.id,g]))
const mobileByName=new Map(mobileDirectory.games.flatMap(g=>[g.name,...(g.aliases||[])].map(name=>[normalizeGame(name),g] as const)))
const mappedMobile=new Set<string>()
const iosPrice=(free:boolean)=>free?'Free download on US App Store; optional purchases may apply':'Paid download on US App Store'
const withMobile=(g:DiscoverGame):DiscoverGame=>{
 const m=mobileById.get(String(g.id))||mobileByName.get(normalizeGame(g.name))
 if(!m){
  if(String(g.id)==='fortnite')return {...g,mobileStores:{officialMobile:'https://www.fortnite.com/mobile'},mobileSourceDate:'2026-12-29',mobilePriceNote:'Free to download in supported regions; optional purchases may apply'}
  return g
 }
 mappedMobile.add(m.id)
 return {...g,aliases:[...new Set([...g.aliases,...(m.aliases||[]).map(normalizeGame)])],platforms:[...new Set([...(g.platforms||[]),'iOS','Android'])],mobileStores:{appStore:m.appStore,googlePlay:m.googlePlay},mobilePublisher:m.publisher,mobileSourceDate:m.checked,mobilePriceNote:iosPrice(m.iosDownloadFree),
  // Existing verified editorial profiles are kept; sparse profiles gain original
  // facts from the official mobile listings. Keep PC price and canonical ID.
  description:g.verifiedFacts?g.description:m.description,dev:g.dev||m.publisher,sourceDate:g.sourceDate||m.checked,sourceUrls:[...new Set([...(g.sourceUrls||[g.official]),m.appStore,m.googlePlay])],verifiedFacts:true}
}
const existing=originalGames.map(withMobile)
const standalone:DiscoverGame[]=mobileDirectory.games.filter(m=>!mappedMobile.has(m.id)).map(m=>({
 id:m.id,name:m.name,genre:m.genre,genres:[m.genre],aliases:[normalizeGame(m.name),...(m.aliases||[]).map(normalizeGame)],art:m.icon||null,portrait:true,official:m.appStore,twitch:null,steam:false,tracked:false,free:m.iosDownloadFree,top:false,dev:m.publisher,description:m.description,platforms:['iOS','Android'],sourceDate:m.checked,sourceUrls:[m.appStore,m.googlePlay],verifiedFacts:true,mobileStores:{appStore:m.appStore,googlePlay:m.googlePlay},mobilePublisher:m.publisher,mobileSourceDate:m.checked,mobilePriceNote:iosPrice(m.iosDownloadFree),mobileListing:true,priceNote:iosPrice(m.iosDownloadFree)
}))
type PlatformRecord={id:string;name:string;genre:string;developer:string;platforms:string[];official:string;description:string;aliases:string[];free:boolean|null;existing:boolean;sources:string[];checked:string;blockchain:boolean;priceNote?:string;art?:string}
const platformRows=platformDirectory.games as PlatformRecord[]
const byId=new Map(platformRows.filter(r=>r.existing).map(r=>[r.id,r]))
const withPlatforms=(g:DiscoverGame):DiscoverGame=>{
 const r=byId.get(String(g.id))
 if(!r)return g
 return {...g,platforms:[...new Set([...(g.platforms||[]),...r.platforms])],
  official:g.official===g.twitch?r.official:g.official,dev:g.dev||r.developer,description:g.verifiedFacts?g.description:r.description,sourceDate:g.sourceDate||r.checked,
  sourceUrls:[...new Set([...(g.sourceUrls||[g.official]),...r.sources])],verifiedFacts:true,platformSources:r.sources,platformSourceDate:r.checked}
}
const platformGames:DiscoverGame[]=platformRows.filter(r=>!r.existing).map(r=>({
 id:r.id,name:r.name,genre:r.genre,genres:[r.genre],aliases:[normalizeGame(r.name),...r.aliases.map(normalizeGame)],art:r.art||null,portrait:false,official:r.official,twitch:null,steam:false,tracked:false,free:r.free,top:false,dev:r.developer,description:r.description,platforms:r.platforms,sourceDate:r.checked,sourceUrls:r.sources,verifiedFacts:true,priceNote:r.priceNote,blockchain:r.blockchain,platformSources:r.sources,platformSourceDate:r.checked
}))
const cardGameIds=new Set(retroTCG.existingCardGameIds)
const retroGames:DiscoverGame[]=retroTCG.games.map(r=>({
 id:r.id,name:r.name,genre:r.genre,genres:[r.genre],aliases:[...new Set([normalizeGame(r.name),...r.aliases.map(normalizeGame)])],
 art:null,portrait:false,official:r.official,twitch:null,steam:false,tracked:false,free:r.free,top:false,dev:r.developer,description:r.description,platforms:r.platforms,sourceDate:r.checked,sourceUrls:r.sources,verifiedFacts:true,priceNote:r.priceNote,releaseStatus:'Released'
}))
const boardGames:DiscoverGame[]=boardDirectory.games.map(r=>({
 id:r.id,name:r.name,genre:'Board Game',genres:['Board Game',...r.genres],aliases:[...new Set([normalizeGame(r.name),...r.aliases.map(normalizeGame)])],
 art:null,portrait:false,official:r.official,twitch:null,steam:false,tracked:false,free:null,top:false,dev:r.developer,description:r.description,platforms:['Tabletop'],sourceDate:r.checked,sourceUrls:r.sources,verifiedFacts:true,priceNote:'Physical edition; availability and prices vary.',releaseStatus:'Released'
}))
const withChess=(g:DiscoverGame):DiscoverGame=>String(g.id)===boardDirectory.chess.id?{
 ...g,genres:[...new Set([...g.genres,'Board Game'])],platforms:[...new Set([...(g.platforms||[]),'Tabletop'])],description:boardDirectory.chess.description,
 official:boardDirectory.chess.sources[0],sourceDate:boardDirectory.chess.checked,sourceUrls:[...boardDirectory.chess.sources,g.official],verifiedFacts:true,releaseStatus:'Released'
}:g
export const discoverGames=[...existing.map(withPlatforms),...standalone.map(withPlatforms),...platformGames].map(g=>cardGameIds.has(String(g.id))?{...g,genres:[...new Set([...g.genres,'Trading Card Game'])]}:g).concat(retroGames).map(withChess).concat(boardGames)
export const gameBoyPlatforms=['Game Boy','Game Boy Color','Game Boy Advance']
export const isGameBoyGame=(g:DiscoverGame)=>!!g.platforms?.some(p=>gameBoyPlatforms.includes(p))
export const isTCG=(g:DiscoverGame)=>g.genres.includes('Trading Card Game')||g.genre==='Trading Card Game'
export const isBoardGame=(g:DiscoverGame)=>g.genres.includes('Board Game')||g.genre==='Board Game'
export const isTabletopGame=(g:DiscoverGame)=>!!g.platforms?.includes('Tabletop')
export const consoleFamily=(p:string)=>p.startsWith('PlayStation')?'playstation':p.startsWith('Xbox')?'xbox':p==='Nintendo Switch 2'?'switch2':p.startsWith('Nintendo')?'switch':null
export const isConsoleGame=(g:DiscoverGame)=>!!g.platforms?.some(p=>consoleFamily(p))
export const isBlockchainGame=(g:DiscoverGame)=>g.blockchain===true
export const isMobileGame=(g:DiscoverGame)=>!!(g.platforms?.includes('iOS')||g.platforms?.includes('Android')||g.platforms?.includes('Mobile')||g.mobileStores)
export const gameById=(id:string)=>discoverGames.find(g=>String(g.id)===id)
export const popularGamePages=[730,570,578080,413150,1245620].map(id=>gameById(String(id))!)
