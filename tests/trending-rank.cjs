const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const context={window:{}};vm.createContext(context);vm.runInContext(fs.readFileSync('public/gallery/like-rank.js','utf8'),context);vm.runInContext(fs.readFileSync('public/gallery/trending-rank.js','utf8'),context)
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
const oldMomentum=rank([old,recent],{now,viewsAvailable:true,reactionsAvailable:true,counts,totals:{[key(old)]:{liked:50,recentLikes:25},[key(recent)]:{liked:4,recentLikes:0}}})
assert.equal(oldMomentum.items[0].id,old.id,'Recent real likes can revive older content')
const q=context.window.aempyLikeQuality
assert.equal(q({liked:1},1,false).lifetime,q({liked:1},0,false).lifetime,'tiny samples cannot create huge rates')
assert.equal(q({liked:15},40,true).lifetime,q({liked:15},0,true).lifetime,'article has no playback denominator')
assert(q({liked:15},40,false).lifetime>q({liked:15},400,false).lifetime,'enough real views rewards stronger response at equal likes')
assert.equal(q({liked:2,recentLikes:999},20,false).recent,q({liked:2,recentLikes:2},20,false).recent)
const affinity=context.window.aempyLikeAffinity
const liked={id:'Liked000001',created:now,game:'Elden Ring',channel:'First creator',category:'Guides'}
const related={id:'Other000001',created:now,game:'ELDEN RING™',channel:'First creator',category:'Guides'}
const unrelated={id:'Unrelated01',created:now,game:'Other game',channel:'Other creator',category:'Gameplay'}
const a=affinity([liked,related,unrelated],{[key(liked)]:{liked:1,myLike:true}})
assert(a(related)>a(unrelated));assert(a(related)>a(liked))
assert.equal(affinity([liked,related],{[key(liked)]:{liked:50,myLike:false}})(related),0)
assert.equal(affinity([liked,related],{[liked.id+'-'+(now-1)]:{liked:50,myLike:true}})(related),0)
const list=Array.from({length:8},(_,i)=>({id:'Candidate'+i,created:now-day,art:i<7?'fixture':undefined}))
const explored=context.window.aempyExploreFeed(list,{now,totals:{}})
assert.equal(explored[4].id,list[7].id);assert.equal(new Set(explored.map(p=>p.id)).size,8)
assert.deepEqual(Array.from(context.window.aempyExploreFeed(list,{now}),p=>p.id),list.map(p=>p.id))
console.log('Trending passed: real engagement, date decay, recent reposts, no paid boost input, truthful cold start and unavailable data, no simulated article views.')
