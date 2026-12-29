;(()=>{const norm=v=>String(v||'').normalize('NFKD').replace(/[®™]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 window.aempyInterestSignals=value=>{
  const safe=(v,max=5000)=>new Set(Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.length<=120).slice(0,max):[])
  return {exact:safe(value?.exact),related:safe(value?.related),categories:safe(value?.categories,20),ai:safe(value?.ai,10),media:safe(value?.media),series:value?.series===true}
 }
 window.aempyInterestScore=(post,signals)=>{
  const game=norm(post.game)
  return (post.mediaTitleId?0:signals.exact.has(game)?20:signals.related.has(game)?10:0)+(signals.categories.has(post.category)?8:0)+(post.mediaTitleId&&signals.media.has(post.mediaTitleId)?18:0)+(post.ai&&signals.ai.has(post.ai.type)?18:0)+(post.ai?.seriesId&&signals.series?10:0)
 }
})()
