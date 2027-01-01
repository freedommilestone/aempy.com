const ts=require('typescript'),assert=require('node:assert/strict')
const storage=new Map()
let eligibleAdult=true
const mock={'../../lib/age-session':{adultMember:async()=>eligibleAdult},
 '@/lib/private-storage':{get:async path=>storage.has(path)?{stream:storage.get(path),blob:{etag:'1'}}:null,put:async(path,data)=>storage.set(path,data)},
 '@supabase/supabase-js':{createClient:()=>({auth:{getUser:async id=>({data:{user:{id}}})}})}
}
function load(path){
 const code=ts.transpileModule(require('fs').readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 const api={}
 new Function('require','exports',code)(id=>id.endsWith("/security-rate-limit")?require("./security-rate-limit-fixture.cjs"):mock[id]||require(id),api)
 return api
}
mock['./payment-integrity']=mock['../../../lib/payment-integrity']=load('lib/payment-integrity.ts')
const boosts=mock['../../lib/boosts']=load('lib/boosts.ts')
mock['../../lib/advertiser-campaigns']={approvedGameDraft:async()=>false}
const route=load('app/game-ads/route.ts')
const ad={title:'Test game',pitch:'Explore a world.',sponsor:'Author',theme:'forest',url:'https://studio.itch.io/game'}
const send=(id,action)=>route.POST(new Request('https://example.org/game-ads',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json',...(id?{authorization:'Bearer '+id}:{})},body:JSON.stringify({ad,quantity:'250',action})}))
async function test(){
 assert.equal((await send(null,'save')).status,401)
 eligibleAdult=false
 const forbidden=await send('teen','read')
 assert.equal(forbidden.status,403)
 assert.match((await forbidden.json()).error,/eligible adult/)
 assert.equal((await send('teen','save')).status,403)
 eligibleAdult=true
 assert.equal((await send('one','save')).status,200)
 assert.equal((await (await send('two','read')).json()).draft,null)
 assert.deepEqual((await (await send('one','read')).json()).draft.ad,ad)
 assert.equal(boosts.creative({...ad,url:'https://store.steampowered.com.evil.org/app/730'}),null)
 const session={id:'cs_test',mode:'payment',status:'complete',currency:'usd',amount_total:200,payment_status:'unpaid',metadata:{...ad,key:'game-'+crypto.randomUUID(),product:'aempy-game-ad',owner:'one',quantity:'250'}}
 await boosts.activate(session)
 assert.equal((await boosts.active('visitor',true)).length,0)
 session.payment_status='paid'
 await boosts.activate(session)
 await boosts.activate(session)
 assert.equal((await boosts.active('visitor')).length,0)
 const ads=await boosts.active('visitor',true)
 assert.equal(ads.length,1)
 assert.deepEqual(ads[0].ad,ad)
 assert.equal((await boosts.sponsorStats('two')).length,0)
 assert.equal((await boosts.sponsorStats('one')).length,1)
 console.log('Ad isolation, checkout verification and account permissions passed')
}
test()
