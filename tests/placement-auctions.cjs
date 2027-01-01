const ts=require('typescript'),assert=require('node:assert/strict'),fs=require('fs')
const {randomUUID}=require('node:crypto')
const docs=new Map();let revision=0,conflict=false,authorized=false
const db={get:async k=>docs.has(k)?{stream:docs.get(k).body,blob:{etag:docs.get(k).etag}}:null,put:async(k,body,opts)=>{if(conflict){conflict=false;throw Error('race')}const old=docs.get(k);if(old?opts.ifMatch!==old.etag:opts.ifMatch||opts.allowOverwrite)throw Error('race');docs.set(k,{body,etag:String(++revision)})}}
const mocks={'server-only':{},'@/lib/private-storage':db,'./boosts':{creative:v=>/^https:\/\/studio\.itch\.io\/[a-z]+$/.test(v.url)?v:null,plans:{250:200},advertiserDelivery:async()=>[],gameEnabled:()=>false},'./sponsor-url':{safeSponsorUrl:v=>/^https:\/\/studio\.com\/[a-z]+$/.test(v)?v:null},'../../../lib/studio-auth':{hasStudioSession:async()=>authorized}}
function load(file){const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;const exp={};new Function('require','exports',code)(id=>mocks[id]||require(id),exp);return exp}
mocks['./advertiser-campaigns']=load('lib/advertiser-campaigns.ts')
const model=mocks['../../../lib/placement-auctions']=load('lib/placement-auctions.ts')
mocks['../../../lib/admin-pages']={adminPage:(title,content,status=200)=>new Response(content,{status}),privateHeaders:{'Cache-Control':'private, no-store'},redirectAdmin:()=>new Response(null,{status:303,headers:{Location:'/login?next=admin'}})}
mocks['../../../lib/gallery-seo']={htmlEscape:x=>String(x).replaceAll('<','&lt;').replaceAll('"','&quot;')}
const admin=load('app/admin/auctions/route.ts')
const now=Date.UTC(2027,0,1,12),id=model.nextRound(now),close=model.roundDate(id)
const owners=Array.from({length:5},()=>randomUUID()),creative={title:'Game launch',sponsor:'Studio',pitch:'Explore our upcoming game',url:'https://studio.itch.io/game',theme:'forest'}
const bid=(owner,lot,maxCents,version=0,extra={},time=now)=>model.submitAuctionBid(owner,{action:'auction-submit',round:id,lot,maxCents,version,creative:lot==='game'?creative:{...creative,url:'https://studio.com/show'},nonbinding:true,...extra},()=>time)
async function run(){
 assert.equal(id,'2027-01-04');assert.equal(model.nextRound(close),'2027-01-11');assert.ok(!model.validRound('2027-02-30'))
 assert.equal((await bid(owners[0],'game',199)).status,400)
 assert.equal((await bid(owners[0],'game',250)).status,400)
 assert.equal((await bid(owners[0],'game',50100)).status,400)
 assert.equal((await bid(owners[0],'game',500,0,{nonbinding:false})).status,400)
 assert.equal((await bid(owners[0],'game',500,0,{creative:{...creative,url:'https://evil.example'}})).status,400)
 conflict=true
 const prices=[1000,800,600,400]
 for(const [i,price] of prices.entries()){
  const made=await bid(owners[i],'game',price,0,{},now+i)
  assert.equal(made.status,200)
  assert.equal((await model.reviewAuctionBid(id,made.bid.id,1,'approved','Rights and destination reviewed',()=>now+100)).status,200)
 }
 assert.equal((await bid(owners[0],'game',900,0)).status,409)
 const revised=await bid(owners[0],'game',1000,2,{},now+200)
 assert.equal(revised.bid.review,'pending')
 assert.equal((await model.reviewAuctionBid(id,revised.bid.id,1,'approved','Stale',()=>now+201)).status,409)
 assert.equal((await model.reviewAuctionBid(id,revised.bid.id,3,'approved','Updated version reviewed',()=>now+201)).status,200)
 const other=await bid(owners[0],'entertainment',300)
 assert.equal(other.status,200)
 const withdrew=await model.submitAuctionBid(owners[0],{action:'auction-withdraw',round:id,lot:'entertainment',version:1},()=>now+300)
 assert.equal(withdrew.bid.review,'withdrawn')
 assert.equal((await model.submitAuctionBid(owners[4],{action:'auction-withdraw',round:id,lot:'game',version:2},()=>now+300)).status,409)
 assert.equal((await model.reviewAuctionBid(id,other.bid.id,1,'approved','stale',()=>now+301)).status,409)
 const round=(await model.readRound(id)).round,alloc=model.allocate(round.bids)
 assert.deepEqual(alloc.map(a=>a.priceCents),[500,500,500]);assert.deepEqual(alloc.map(a=>a.rank),[1,2,3])
 let response=await model.auctionSnapshot(owners[0],now)
 const market=await model.auctionMarket(now);assert.equal(market.lots[0].approved,4);assert.ok(!JSON.stringify(market).includes('maxCents'));assert.ok(!JSON.stringify(market).includes(owners[0]));
 assert.equal(response.lots[0].approved,4);assert.equal(response.bids.length,2);assert.equal(response.paymentAvailable,false)
 assert.ok(!JSON.stringify(response).includes(owners[1]));assert.ok(!JSON.stringify(response).includes(round.bids[1].id));assert.ok(!JSON.stringify(response).includes('"maxCents":800'))
 assert.equal((await model.finalizeAuction(id,round.revision,'Premature',()=>now)).status,409)
 assert.equal((await bid(owners[4],'game',900,0,{},close)).status,409)
 assert.equal((await model.reviewAuctionBid(id,round.bids[0].id,round.bids[0].version,'rejected','Too late',()=>close)).status,409)
 assert.equal((await model.finalizeAuction(id,round.revision-1,'Stale',()=>close)).status,409)
 assert.equal((await model.finalizeAuction(id,round.revision,'Lock preview',()=>close)).status,200)
 assert.equal((await model.finalizeAuction(id,round.revision+1,'Duplicate',()=>close)).status,409)
 response=await model.auctionSnapshot(owners[0],close+1)
 const result=response.bids.find(b=>b.lot==='game')
 assert.equal(result.outcome,'provisional-winner');assert.deepEqual(result.allocation,{rank:1,priceCents:500})
 const loser=await model.auctionSnapshot(owners[3],close+1);assert.equal(loser.bids[0].outcome,'not-allocated')
 const tied=round.bids.filter(b=>b.lot==='game').map((b,i)=>({...b,maxCents:500,submittedAt:now+i}))
 assert.deepEqual(model.allocate(tied).map(a=>a.priceCents),[500,500,500])
 assert.equal(model.allocate(tied.slice(0,2))[0].priceCents,200)
 assert.equal((await admin.GET(new Request('https://www.aempy.com/admin/auctions'))).status,303)
 assert.equal((await admin.POST(new Request('https://www.aempy.com/admin/auctions',{method:'POST'}))).status,403)
 // Finalization persisted only the private auction round, no payment or delivery writes.
 assert.ok([...docs.keys()].every(k=>k.startsWith('game-ad-drafts/auctions-v1/')))
 console.log('Auction tests passed: fair sealed clearing, ties/reserve, bid ownership, CAS retry, versioned review, withdrawal, closure/finalization, no charges and private results.')
}
run().catch(e=>{console.error(e);process.exit(1)})
