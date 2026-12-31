// Aempy organic discovery: current deduplicated engagement weighted by the
// Aempy publication date, verified recent likes and recent reposts. No ad/boost money,
// user preferences, or fabricated event counts enter this ranking.
;(()=>{
 const day=86400000
 const number=v=>Number.isFinite(v)&&v>0?v:0
 const log=v=>Math.log2(1+number(v))
 const when=v=>Number.isFinite(v.created)?v.created:0
 window.aempyRankTrending=(items,{counts,totals,shares,now=Date.now(),viewsAvailable=false,reactionsAvailable=false}={})=>{
  let hasActivity=false
  const scored=items.map(p=>{
   const key=p.art?p.id:p.id+'-'+p.created
   const views=viewsAvailable&&!p.article?number(counts?.get(p.id)):0
   const row=reactionsAvailable?totals?.[key]:null
   const likes=number(row?.liked),saves=number(row?.videos)
   const quality=window.aempyLikeQuality?.(row,views,p.article)||{lifetime:2*log(likes),recent:0}
   // Recent verified activity is separate from lifetime counts; only
   // observed timestamps enter velocity.
   const recent=(reactionsAvailable?shares?.get(key)||[]:[]).reduce((sum,r)=>{
    if(!Number.isFinite(r.time)||r.time>now||now-r.time>7*day)return sum
    return sum+1/(1+(now-r.time)/day)
   },0)
   if(views||likes||saves||recent)hasActivity=true
   const age=Math.max(0,(now-when(p))/day)
   const score=(log(views)+quality.lifetime+2.5*log(saves))/(1+age/7)+quality.recent+3*log(recent)
   return {p,score}
  })
  scored.sort((a,b)=>b.score-a.score||when(b.p)-when(a.p)||String(a.p.id).localeCompare(String(b.p.id)))
  return {items:scored.map(r=>r.p),hasActivity,complete:viewsAvailable&&reactionsAvailable,available:viewsAvailable||reactionsAvailable}
 }
})()
