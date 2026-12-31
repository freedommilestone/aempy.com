export type Post = { externalUrl?: string; relatedUrl?: string; id: string; title: string; channel: string; channelLabel?:string; profileId?:string; username?:string; sourceChannel?:string; channelAvatar?:string; game: string; category: string; created: number; art?: string; article?: boolean; short?: boolean; mine?: boolean; description?: string; flags?: number; ai?: unknown }
export type Reaction = { liked: number; videos: number; myLike?: boolean; mySave?: boolean }
export type Channel = { channel: string; count: number; following: boolean; managedByMe?: boolean; draft?: {bio:string;location:string;links:string[];showBio:boolean;showLocation:boolean;showLinks:boolean}; profile?: {bio?:string;location?:string;links?:string[]} }
export type History = { opened: string[]; watched: string[]; liked: string[]; videos: string[] }
export const emptyHistory: History = {opened:[],watched:[],liked:[],videos:[]}
export function postKey(p: Post) { return p.art ? p.id : p.id+'-'+p.created }
export function postHref(p: Post) { return (p.article?'/articles/':'/watch/')+p.id }
export function channelHref(name: string) { return '/channel/@'+encodeURIComponent(name) }
export function catalog(community: Post[], picks: Post[]) {
  const map=new Map<string,Post>()
  for(const p of [...community,...picks])if(!map.has(p.id)&&/^[\w-]{11}$/.test(p.id))map.set(p.id,p)
  return [...map.values()]
}
export function byHistory(posts: Post[], ids: string[]) {
  const map=new Map(posts.map(p=>[p.id,p]))
  return [...new Set(ids)].reverse().flatMap(id=>{const p=map.get(id);return p?[p]:[]})
}
export function selection(posts:Post[], totals:Record<string,Reaction>|null, history:History, field:'liked'|'videos') {
  const legacy=new Set(history[field])
  return posts.filter(p=>legacy.has(p.id)||!!totals?.[postKey(p)]?.[field==='liked'?'myLike':'mySave'])
}
export function creatorPosts(posts:Post[],channels:Channel[],playerName:string) {
  const managed=new Set(channels.filter(c=>c.managedByMe).map(c=>c.channel))
  return posts.filter(p=>p.mine&&(p.profileId||p.article||p.ai)&&p.channel===playerName||managed.has(p.channel))
}
export function aggregate(posts:Post[],totals:Record<string,Reaction>|null,counts:Record<string,number>|null) {
  return {
   posts:posts.length,
   videos:posts.filter(p=>!p.article).length,
   views:counts?posts.filter(p=>!p.article).reduce((n,p)=>n+(counts[p.id]??0),0):null,
   likes:totals?posts.reduce((n,p)=>n+(totals[postKey(p)]?.liked??0),0):null,
   saves:totals?posts.reduce((n,p)=>n+(totals[postKey(p)]?.videos??0),0):null,
  }
}
export function readHistory(storage:Pick<Storage,'getItem'>,id:string):History {
 const out={...emptyHistory}
 for(const name of Object.keys(out) as (keyof History)[]){
  try{const data:unknown=JSON.parse(storage.getItem('aempy-'+id+'-'+name)||'[]')
   out[name]=Array.isArray(data)?data.filter((x):x is string=>typeof x==='string'&&/^[\w-]{11}$/.test(x)).slice(-100):[]
  }catch{out[name]=[]}
 }
 return out
}
