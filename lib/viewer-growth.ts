// Keep the existing id -> lifetime browser IDs format intact. One reserved
// metadata record adds bounded daily *new browser* counts in the same CAS
// write, so retries and refreshes cannot inflate the new growth series.
export const trendKey='__aempy_viewer_growth_v1'
export const dayMs=86400000
const keyPattern=/^[-\w]{11}(?:-\d+)?$/
export type ViewGrowth={version:1;startedAt:number;rows:Record<string,Record<string,number>>}
export type ViewerStore=Record<string,unknown>
const day=(n:number)=>String(Math.floor(n/dayMs))
const validCount=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0
export function growthData(store:ViewerStore):ViewGrowth|null{
 const v=store[trendKey] as ViewGrowth|undefined
 return v?.version===1&&Number.isSafeInteger(v.startedAt)&&v.startedAt>0&&v.rows&&typeof v.rows==='object'&&!Array.isArray(v.rows)?v:null
}
export function recordNewViewer(store:ViewerStore,id:string,key:string,hash:string,now=Date.now()){
 if(!/^[-\w]{11}$/.test(id)||!keyPattern.test(key)||!key.startsWith(id))throw Error('Invalid view subject')
 const ids=Array.isArray(store[id])?store[id] as string[]:[]
 if(ids.includes(hash))return {count:ids.length,changed:false}
 ids.push(hash);store[id]=ids
 const before=growthData(store),old=before&&before.startedAt<=now?before:null,from=Math.floor(now/dayMs)-21
 const rows:ViewGrowth['rows']={}
 // Retain only current time buckets and a bounded set of recently viewed posts.
 for(const [k,values] of Object.entries(old?.rows||{})){
  if(!keyPattern.test(k)||!values||typeof values!=='object')continue
  const keep=Object.fromEntries(Object.entries(values).filter(([d,n])=>/^\d+$/.test(d)&&Number(d)>=from&&Number(d)<=Math.floor(now/dayMs)&&validCount(n)))
  if(Object.keys(keep).length)rows[k]=keep
 }
 const current=rows[key]??={},d=day(now)
 current[d]=Math.min(Number.MAX_SAFE_INTEGER,(current[d]||0)+1);rows[key]=current
 const newest=Object.entries(rows).sort(([ka,a],[kb,b])=>Math.max(...Object.keys(b).map(Number))-Math.max(...Object.keys(a).map(Number))||Number(kb===key)-Number(ka===key)).slice(0,1000)
 store[trendKey]={version:1,startedAt:old?.startedAt||now,rows:Object.fromEntries(newest)} satisfies ViewGrowth
 return {count:ids.length,changed:true}
}
export function lifetimeViews(store:ViewerStore){
 return Object.fromEntries(Object.entries(store).filter(([id,ids])=>/^[-\w]{11}$/.test(id)&&Array.isArray(ids)).map(([id,ids])=>[id,(ids as unknown[]).length]))
}
export function completeWindows(now:number){
 const end=Math.floor(now/dayMs)*dayMs
 return {end,recentStart:end-7*dayMs,priorStart:end-14*dayMs}
}
export function observedViewWindows(store:ViewerStore,key:string,created:number,now:number){
 const g=growthData(store),w=completeWindows(now)
 // The collection began mid-day; the first incomplete day is never used.
 if(!g||g.startedAt>w.priorStart||created>w.priorStart||!Object.hasOwn(g.rows,key))return null
 const buckets=g.rows[key];let recent=0,prior=0
 for(const [date,n] of Object.entries(buckets)){
  if(!/^\d+$/.test(date)||!validCount(n))return null
  const at=Number(date)*dayMs
  if(at>=w.recentStart&&at<w.end)recent+=n
  else if(at>=w.priorStart&&at<w.recentStart)prior+=n
 }
 return {recent,prior}
}
