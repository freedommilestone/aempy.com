// Private, bounded source metadata. None of these actor maps is returned by
// timeline or subscriptions APIs. Duplicate toggles do not create new notices.
export const noticeWindow=30*86400000
export const noticeDay=86400000
export type ActorNotices=Record<string,number>
export type SaveNotice={count:number;availableAt:number}
export function recordActor(existing:ActorNotices|undefined,actor:string,now=Date.now()){
 const entries=Object.entries(existing||{}).filter(([,at])=>Number.isFinite(at)&&at>=now-noticeWindow&&at<=now)
 const next=Object.fromEntries(entries)
 if(!Object.hasOwn(next,actor))next[actor]=now
 return Object.fromEntries(Object.entries(next).sort((a,b)=>b[1]-a[1]).slice(0,200))
}
export function saveMilestones(existing:SaveNotice[]|undefined,count:number,now=Date.now()){
 // No identity, per-saver timestamp or individual notice. A coarse milestone
 // becomes visible only from 00:00 UTC on the following day.
 const thresholds=[3,5,10,25,50,100,250,500,1000,2500,5000,10000]
 const next=(existing||[]).filter(x=>thresholds.includes(x.count)&&Number.isFinite(x.availableAt))
 const max=next.length?Math.max(...next.map(x=>x.count)):0
 const crossed=thresholds.filter(n=>n>max&&n>count-1&&n<=count)
 if(crossed.length)next.push({count:crossed[crossed.length-1],availableAt:(Math.floor(now/noticeDay)+1)*noticeDay})
 return next.slice(-thresholds.length)
}
export function recordPlayerFollow(existing:Record<string,ActorNotices>|undefined,target:string,actor:string,now=Date.now()){
 const next={...existing,[target]:recordActor(existing?.[target],actor,now)}
 return Object.fromEntries(Object.entries(next).sort((a,b)=>Math.max(0,...Object.values(b[1]))-Math.max(0,...Object.values(a[1]))).slice(0,500))
}
