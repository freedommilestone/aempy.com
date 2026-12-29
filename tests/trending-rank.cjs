const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const context={window:{}};vm.createContext(context);vm.runInContext(fs.readFileSync('public/gallery/trending-rank.js','utf8'),context)
const rank=context.window.aempyRankTrending
const now=Date.UTC(2026,11,29),day=86400000
const recent={id:'Recent00001',created:now-day},old={id:'OldPost0001',created:now-60*day},fresh={id:'Fresh000001',created:now},viral={id:'Viral000001',created:now-2*day}
const posts=[recent,old,fresh,viral]
const key=p=>p.id+'-'+p.created
const counts=new Map([[recent.id,50],[old.id,10000],[viral.id,200]])
const totals={[key(recent)]:{liked:20,videos:10},[key(old)]:{liked:500,videos:300},[key(viral)]:{liked:80,videos:20}}
const shares=new Map([[key(viral),[{time:now-day/2},{time:now-day}]]])
const opts={counts,totals,shares,now,viewsAvailable:true,reactionsAvailable:true}
let result=rank(posts,opts)
assert.equal(result.items[0].id,viral.id)
assert.equal(result.items.at(-1).id,fresh.id)
assert.equal(result.hasActivity,true);assert.equal(result.complete,true)
assert.deepEqual(Array.from(rank(posts.map(p=>({...p,paidBoost:1000000,boosted:true,preferences:99})),opts).items,p=>p.id),Array.from(result.items,p=>p.id))
result=rank(posts,{now,viewsAvailable:true,reactionsAvailable:true,counts:new Map(),totals:{},shares:new Map()})
assert.equal(result.hasActivity,false);assert.equal(result.items[0].id,fresh.id)
result=rank(posts,{now,viewsAvailable:false,reactionsAvailable:false})
assert.equal(result.available,false);assert.deepEqual(Array.from(result.items,p=>p.id),[fresh.id,recent.id,viral.id,old.id])
const resurrected=rank([old,recent],{now,viewsAvailable:false,reactionsAvailable:true,totals:{},shares:new Map([[key(old),[{time:now-day/10},{time:now-day/20}]]])})
assert.equal(resurrected.items[0].id,old.id)
assert.equal(rank([{id:'Article0001',article:true,created:now}],{now,viewsAvailable:true,counts:new Map([['Article0001',1000]])}).hasActivity,false)
console.log('Trending passed: real engagement, date decay, recent reposts, no paid boost input, truthful cold start and unavailable data, no simulated article views.')
