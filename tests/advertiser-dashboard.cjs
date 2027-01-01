const ts=require('typescript'),assert=require('node:assert/strict'),fs=require('fs'),crypto=require('node:crypto')
const docs=new Map();let counter=0,conflict=false,eligible='1990-01-01'
const db={
 get:async key=>docs.has(key)?{stream:docs.get(key).data,blob:{etag:docs.get(key).etag}}:null,
 put:async(key,data,opts)=>{if(conflict){conflict=false;throw Error('simulated race')}const old=docs.get(key);if(old?opts.ifMatch!==old.etag:opts.allowOverwrite||opts.ifMatch)throw Error('conflict');docs.set(key,{data,etag:String(++counter)})}
}
const alice='a0000000-0000-4000-8000-000000000001',bob='b0000000-0000-4000-8000-000000000002'
const mock={'@/lib/private-storage':db,'../../../lib/member':{memberContext:async req=>{const id=req.headers.get('authorization')?.slice(7);if(![alice,bob].includes(id))return null;return {user:{id},client:{from(){return this},select(){return this},eq(){return this},maybeSingle:async()=>({data:{birth_date:eligible},error:null})}}}}}
function load(file){const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;const exp={};new Function('require','exports',code)(id=>id.endsWith("/security-rate-limit")?require("./security-rate-limit-fixture.cjs"):mock[id]||require(id),exp);return exp}
mock['./payment-integrity']=mock['../../../lib/payment-integrity']=load('lib/payment-integrity.ts')
const boost=mock['./boosts']=load('lib/boosts.ts')
mock['./sponsor-url']=load('lib/sponsor-url.ts')
mock['../../../lib/age']=load('lib/age.ts')
const campaign=mock['../../../lib/advertiser-campaigns']=load('lib/advertiser-campaigns.ts')
const route=load('app/ads/api/route.ts')
const post=(owner,body,origin='https://www.aempy.com')=>route.POST(new Request('https://www.aempy.com/ads/api',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(owner?{Authorization:'Bearer '+owner}:{})},body:JSON.stringify(body)}))
const ad={kind:'game',title:'Indie game',sponsor:'Studio',pitch:'Explore a beautiful world.',url:'https://studio.itch.io/game',theme:'forest',quantity:'250'}
async function run(){
 const id=crypto.randomUUID()
 assert.equal((await post(null,{action:'read'})).status,401)
 assert.equal((await post(null,{action:'opportunities'})).status,401)
 assert.equal((await post(null,{action:'auction-read'})).status,401)
 assert.equal((await post(alice,{action:'read'},'https://evil.example')).status,403)
 eligible='2016-01-01';assert.equal((await post(alice,{action:'read'})).status,403);assert.equal((await post(alice,{action:'opportunities'})).status,403);assert.equal((await post(alice,{action:'auction-read'})).status,403);eligible='1990-01-01'
 assert.equal((await post(alice,{action:'checkout',id,draft:ad})).status,400)
 for(const url of ['https://evil.example/app/730','javascript:alert(1)','https://abc.itch.io/game?x=1','https://store.steampowered.com.evil.org/app/730']){
  assert.equal((await post(alice,{action:'create',id,draft:{...ad,url}})).status,400)
 }
 conflict=true
 const create=await post(alice,{action:'create',id,draft:ad})
 assert.equal(create.status,200);assert.equal((await create.json()).draft.version,1)
 assert.equal((await campaign.readAdReviews()).rows.length,0)
 assert.equal((await post(alice,{action:'request-review',id,version:1})).status,400)
 assert.equal((await post(bob,{action:'request-review',id,version:1,consent:true})).status,409)
 assert.equal((await post(alice,{action:'request-review',id,version:1,consent:true})).status,200)
 const review=(await campaign.readAdReviews()).rows[0]
 assert.equal(review.status,'pending')
 assert.equal(await campaign.approvedGameDraft(alice,ad,'250'),false)
 assert.equal((await campaign.decideAdReview(review.id,review.version,'approved','Reviewed destination and disclosure')).status,200)
 assert.equal(await campaign.approvedGameDraft(alice,ad,'250'),true)
 assert.equal(await campaign.approvedGameDraft(alice,ad,'1000'),false)
 assert.equal(await campaign.approvedGameDraft(bob,ad,'250'),false)
 assert.equal((await post(alice,{action:'withdraw-review',id,version:1})).status,200)
 assert.equal(await campaign.approvedGameDraft(alice,ad,'250'),false)
 const path='game-ad-drafts/'+alice+'/campaigns-v1.json'
 assert.ok(docs.has(path))
 await post(alice,{action:'create',id,draft:{...ad,title:'Repeat cannot overwrite'}})
 const id2=crypto.randomUUID()
 assert.equal((await post(alice,{action:'create',id:id2,draft:{kind:'boost',title:'Promote video',url:'/watch/FYH9n37B7Yw',quantity:'1000'}})).status,200)
 assert.equal((await post(alice,{action:'create',id:crypto.randomUUID(),draft:{kind:'comment',title:'Comment',pitch:'Relevant information',url:'https://www.aempy.com/articles/Article0001'}})).status,200)
 assert.equal((await post(alice,{action:'create',id:crypto.randomUUID(),draft:{kind:'entertainment',title:'My show',sponsor:'Studio',pitch:'Episode one',url:'https://studio.com/show'}})).status,200)
 assert.equal(campaign.fields({kind:'boost',title:'x',url:'https://evil.com/watch/FYH9n37B7Yw',quantity:'250'}),null)
 assert.equal(campaign.fields({kind:'entertainment',title:'x',sponsor:'x',pitch:'x',url:'https://127.0.0.1/'}),null)
 assert.equal((await post(bob,{action:'edit',id,version:1,draft:ad})).status,404)
 assert.equal((await post(bob,{action:'archive',id,version:1})).status,404)
 let result=await (await post(alice,{action:'read'})).json()
 assert.equal(result.drafts.length,4);assert.equal(result.drafts.find(x=>x.id===id).title,'Indie game')
 assert.equal((await (await post(bob,{action:'read'})).json()).drafts.length,0)
 assert.equal((await post(alice,{action:'edit',id,version:0,draft:ad})).status,409)
 assert.equal((await post(alice,{action:'edit',id,version:1,draft:{...ad,title:'Revised'}})).status,200)
 assert.equal((await post(alice,{action:'archive',id,version:2})).status,200)
 assert.equal((await post(alice,{action:'edit',id,version:3,draft:ad})).status,409)
 assert.equal((await post(alice,{action:'restore',id,version:3})).status,200)
 assert.equal((await post(alice,{action:'edit',id,version:3,draft:ad})).status,409)
 // Legacy single draft is accessible without mutating it. No test receipt
 // belongs in the live advertiser summary, even when the app uses test keys.
 await db.put('game-ad-drafts/'+alice+'.json',JSON.stringify({ad,quantity:'250'}),{allowOverwrite:false})
 const session={id:'cs_test_fixture',mode:'payment',status:'complete',currency:'usd',amount_total:200,payment_status:'paid',metadata:{...ad,key:'game-'+crypto.randomUUID(),product:'aempy-game-ad',owner:alice,quantity:'250'}}
 await boost.activate(session)
 result=await (await post(alice,{action:'read'})).json()
 assert.equal(result.delivery.length,0);assert.equal(result.legacyDraft.title,ad.title)
 const digest=x=>crypto.createHash('sha256').update(x).digest('hex')
 // Synthetic live-ledger fixture: only the owner sees confirmed results.
 const row={ad,owner:alice,key:session.metadata.key,total:250,remaining:230,receipt:digest('fixture-live-receipt'),day:'2026-12-31',seen:[],paidCents:200,clicks:{count:4,day:'2026-12-31',seen:[]}}
 await db.put('community/boosts-live.json',JSON.stringify([row]),{allowOverwrite:false})
 result=await (await post(alice,{action:'read'})).json()
 assert.deepEqual(result.delivery.map(x=>[x.delivered,x.clicks,x.paidCents]),[[20,4,200]])
 assert.equal((await (await post(bob,{action:'read'})).json()).delivery.length,0)
 assert.ok(!JSON.stringify(result).includes('fixture-live-receipt'));assert.ok(!JSON.stringify(result.delivery).includes(alice))
 const [offer]=await boost.active('visitor',true)
 assert.ok(offer)
 assert.equal(await boost.recordAdClick('visitor',offer.campaign,offer.key),true)
 assert.equal(await boost.recordAdClick('visitor',offer.campaign,offer.key),false)
 assert.equal(await boost.recordAdClick('other',offer.campaign,'wrong'),false)
 assert.equal(await boost.impression('visitor',offer.campaign,offer.key),true)
 assert.equal(await boost.impression('visitor',offer.campaign,offer.key),false)
 assert.equal((await boost.progress(session.id)).remaining,249)
 console.log('Advertiser API: authenticated adult ownership, no checkout, four formats, CAS retry, edit/archive/restore, legacy draft, live-only delivery, click and impression deduplication passed.')
}
run().catch(e=>{console.error(e);process.exit(1)})
