// Organic feed signals: verified account likes, bounded recent activity,
// conservative playback-normalized evidence and room for new creators.
;(()=>{
 const day=86400000
 const count=value=>Number.isSafeInteger(value)&&value>0?value:0
 const log=value=>Math.log2(1+count(value))
 const normalize=value=>String(value||'').normalize('NFKD').replace(/[®™]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 const postKey=p=>p.art?p.id:p.id+'-'+p.created
 const gameKey=p=>p.mediaTitleId?'title:'+p.mediaTitleId:p.game?'game:'+normalize(p.game):''
 const creatorKey=p=>p.profileId?'profile:'+p.profileId:p.channel?'creator:'+normalize(p.channel):''
 const categoryKey=p=>p.ai?.type?'ai:'+p.ai.type:p.category||''
 // Views are distinct browser playbacks, NOT impressions. Normalize only
 // videos with enough recorded playbacks. Smooth, bound and downweight this
 // signal rather than claiming it measures a conversion rate.
 window.aempyLikeQuality=(row,views,article)=>{
  const likes=count(row?.liked),recent=Math.min(likes,count(row?.recentLikes))
  const played=count(views)
  const evidence=!article&&played>=20?Math.min(4,16*Math.max(0,(Math.min(likes,played)+1)/(played+20)-.05))*Math.min(1,played/80):0
  return {lifetime:2.5*log(likes)+evidence,recent:3.5*log(recent)}
 }
 // Build interest evidence from exact post-version likes, not browser views
 // or unverified client counters. Account switches use the new timeline.
 window.aempyLikeAffinity=(catalog,totals)=>{
  const games=new Map(),creators=new Map(),categories=new Map()
  const liked=new Set()
  const add=(map,key)=>{if(key)map.set(key,(map.get(key)||0)+1)}
  for(const p of catalog){
   const key=postKey(p)
   if(p.mine||totals?.[key]?.myLike!==true||liked.has(key))continue
   liked.add(key);add(games,gameKey(p));add(creators,creatorKey(p));add(categories,categoryKey(p))
  }
  const signal=(map,key,self,weight,cap)=>key?Math.min(cap,weight*log(Math.max(0,(map.get(key)||0)-Number(self)))):0
  return p=>{
   const self=liked.has(postKey(p))
   return signal(games,gameKey(p),self,6,12)+signal(creators,creatorKey(p),self,5,10)+signal(categories,categoryKey(p),self,1.5,4)-(self?3:0)
  }
 }
 // Reserve an occasional organic position for recently published community
 // content with little measured engagement. Never inject sponsored posts or
 // reorder the current viewport on a like; applied only at normal ranking time.
 window.aempyExploreFeed=(ranked,{totals,counts,viewsAvailable=false,now=Date.now()}={})=>{
  if(!Array.isArray(ranked)||ranked.length<5||!totals)return ranked
  const candidates=ranked.filter(p=>{
   const age=now-p.created,row=totals[postKey(p)]
   return !p.art&&!p.mine&&!p.sponsored&&Number.isFinite(age)&&age>=0&&age<=7*day&&count(row?.liked)<=2&&row?.myLike!==true&&(!viewsAvailable||p.article||count(counts?.get(p.id))<40)
  }).sort((a,b)=>b.created-a.created||String(a.id).localeCompare(String(b.id)))
  const used=new Set(),out=[]
  let next=0,explore=0
  while(out.length<ranked.length){
   let pick
   if(out.length%5===4){
    while(explore<candidates.length&&used.has(candidates[explore]))explore++
    pick=candidates[explore++]
   }
   if(!pick){
    while(used.has(ranked[next]))next++
    pick=ranked[next++]
   }
   used.add(pick);out.push(pick)
  }
  return out
 }
})()
