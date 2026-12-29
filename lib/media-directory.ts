import data from '../app/entertainment/title-directory.json'
export type MediaTitle={id:string;name:string;format:'series'|'movie';anime:boolean;year:number|null;genres:string[];description:string;sourceUrl:string;sourceName:string;aliases:string[];checked:string}
export const mediaTitles=data.titles as MediaTitle[]
const ids=new Map(mediaTitles.map(t=>[t.id,t]))
export const mediaById=(id:unknown)=>typeof id==='string'?ids.get(id):undefined
export const mediaPath=(t:MediaTitle)=>'/entertainment/title/'+t.id
export const mediaType=(t:MediaTitle)=>t.anime?(t.format==='movie'?'Anime film':'Anime series'):'Movie'
export const mediaMatch=(p:{mediaTitleId?:string;ai?:unknown},t:MediaTitle)=>!p.ai&&p.mediaTitleId===t.id
export function mediaScope(scope:'all'|'anime'|'movies'){
 if(scope!=='all')return mediaTitles.filter(t=>scope==='anime'?t.anime:t.format==='movie')
 const series=mediaTitles.filter(t=>t.format==='series'),films=mediaTitles.filter(t=>t.format==='movie'&&!t.anime),animeFilms=mediaTitles.filter(t=>t.format==='movie'&&t.anime)
 return Array.from({length:Math.max(series.length,films.length,animeFilms.length)},(_,i)=>[series[i],films[i],animeFilms[i]]).flat().filter((t):t is MediaTitle=>!!t)
}
export const publicMediaTitle=(t:MediaTitle)=>({...t,url:'https://www.aempy.com'+mediaPath(t)})
