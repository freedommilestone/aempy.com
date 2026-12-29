export const aiKinds={anime:'Anime',show:'Shows',film:'Films',clip:'Clips'} as const
export const aiUses={generated:'AI-generated',assisted:'AI-assisted'} as const
export type AIKind=keyof typeof aiKinds
export type AIUse=keyof typeof aiUses
export type AIInput={type:AIKind;aiUse:AIUse;seriesTitle?:string;episode?:number}
export type AIPost=AIInput&{sourceChannel:string;seriesId?:string}
export const AI_TOPIC='AI Entertainment'
export const validSeriesId=(id:string)=>/^[a-z0-9][a-z0-9-]{0,59}-[a-f0-9]{16}$/.test(id)
const clean=(v:unknown,max:number)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[<>\x00-\x1f]/.test(v.trim())?v.trim():null
export function parseAIInput(value:unknown):AIInput|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null
 const x=value as Record<string,unknown>
 if(typeof x.type!=='string'||!Object.hasOwn(aiKinds,x.type)||typeof x.aiUse!=='string'||!Object.hasOwn(aiUses,x.aiUse)||x.rightsConfirmed!==true)return null
 const rawTitle=x.seriesTitle??'',title=rawTitle===''?undefined:clean(rawTitle,80)
 if(rawTitle!==''&&!title)return null
 const episode=x.episode
 if(title&&(!Number.isInteger(episode)||Number(episode)<1||Number(episode)>9999)||!title&&episode!==undefined&&episode!==null&&episode!=='')return null
 return {type:x.type as AIKind,aiUse:x.aiUse as AIUse,...(title?{seriesTitle:title,episode:Number(episode)}:{})}
}
// Only project validated, public metadata; do not return the publisher's attestation or private identity.
export function publicAI(value:unknown):AIPost|undefined{
 if(!value||typeof value!=='object')return undefined
 const x=value as Record<string,unknown>
 const input=parseAIInput({...x,rightsConfirmed:true})
 const source=typeof x.sourceChannel==='string'&&x.sourceChannel.trim().length>0&&x.sourceChannel.trim().length<=90&&!/[\x00-\x1f]/.test(x.sourceChannel)?x.sourceChannel.trim():null
 if(!input||!source)return undefined
 if(input.seriesTitle&&(typeof x.seriesId!=='string'||!validSeriesId(x.seriesId)))return undefined
 return {...input,sourceChannel:source,...(input.seriesTitle?{seriesId:x.seriesId as string}:{})}
}
export function seriesKey(title:string){return title.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()}
export function seriesSlug(title:string){
 return title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60).replace(/-$/,'')||'series'
}
export type SeriesEntry<T extends {ai?:AIPost;created:number;id:string}>={
 id:string;title:string;posts:T[];latest:number
}
export function seriesGroups<T extends {ai?:AIPost;created:number;id:string}>(posts:T[]):SeriesEntry<T>[]{
 const groups=new Map<string,T[]>()
 for(const p of posts){const id=p.ai?.seriesId;if(id&&p.ai?.seriesTitle){const rows=groups.get(id)||[];rows.push(p);groups.set(id,rows)}}
 return [...groups].map(([id,rows])=>{
  const ordered=rows.slice().sort((a,b)=>(a.ai!.episode||0)-(b.ai!.episode||0)||a.created-b.created)
  return {id,title:ordered[0].ai!.seriesTitle!,posts:ordered,latest:Math.max(...rows.map(p=>p.created))}
 }).sort((a,b)=>b.latest-a.latest)
}
