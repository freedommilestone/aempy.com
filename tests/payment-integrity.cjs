// Real Stripe SDK signature verification, synthetic provider reads and in-memory
// CAS storage only. This test cannot create/transfer/refund any real money.
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),Stripe=require('stripe')
const db=new Map(),cache=new Map(),sessions=new Map()
let version=0,failReads=false,providerCalls=0
const digest=s=>crypto.createHash('sha256').update(s).digest('hex')
const recipient='a'.repeat(64),actor='b'.repeat(64),owner='member:'+'1'.repeat(64)
const id='Video000001',key=id+'-100',payee=digest('comments:'+owner),account='acct_creator_fixture',hookSecret='whsec_local_fixture_only'
const stripeForSignatures=new Stripe('sk_test_fixture_not_a_real_key')
const signature=payload=>stripeForSignatures.webhooks.generateTestHeaderString({payload,secret:hookSecret})
const storage={
 get:async k=>{if(failReads)throw Error('storage down');const v=db.get(k);return v?{stream:v.body,blob:{etag:v.etag}}:null},
 put:async(k,body,opts)=>{assert.equal(opts.access,'private');const old=db.get(k);if(old?opts.ifMatch!==old.etag:opts.allowOverwrite||opts.ifMatch)throw Error('conflict');db.set(k,{body,etag:String(++version)})},
 del:async k=>db.delete(k)
}
const store=(k,body)=>db.set(k,{body:JSON.stringify(body),etag:String(++version)})
function load(f){
 f=path.resolve(f);if(cache.has(f))return cache.get(f)
 const out={};cache.set(f,out)
 const code=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 new Function('require','exports',code)(name=>{
  if(name==='stripe')return {__esModule:true,default:class{
   webhooks=stripeForSignatures.webhooks
   checkout={sessions:{retrieve:async id=>{providerCalls++;const s=sessions.get(id);if(!s)throw Error('no fixture');return structuredClone(s)},list:async opt=>({data:[...sessions.values()].filter(s=>s.payment_intent?.id===opt.payment_intent),has_more:false})}}
   charges={retrieve:async id=>structuredClone([...sessions.values()].find(s=>s.payment_intent?.latest_charge?.id===id).payment_intent.latest_charge)}
  }}
  if(name==='server-only')return {}
  if(name==='@/lib/private-storage')return storage
  if(name==='next/headers')return {cookies:async()=>new Map()}
  if(name.endsWith('/studio-auth'))return {hasStudioSession:async()=>false}
  if(name.endsWith('/public-profile'))return {profileIdFromHash:()=>recipient}
  if(name.endsWith('/member'))return {articleAuthor:async()=>null,verifiedMember:async()=>null}
  if(name.startsWith('.')){const abs=path.resolve(path.dirname(f),name);return abs.endsWith('.json')?require(abs):load(abs+'.ts')}
  return require(name)
 },out);return out
}
const api=load('app/comments/webhook/route.ts'),comments=load('lib/paid-comments.ts'),ledger=load('lib/earnings-ledger.ts'),boosts=load('lib/boosts.ts'),integrity=load('lib/payment-integrity.ts')
const now=Math.floor(Date.now()/1000)
const set=(id,opts={})=>{
 const live=opts.live!==false,ad=opts.ad===true,amount=ad?200:300,creator=210
 const metadata=ad?{product:'aempy-boost',key,quantity:'250',owner:'advertiser-test'}:{product:'aempy-comment',paymentVersion:'2',payee,destination:account,thread:key,id:'Video000001',recipientProfileId:recipient,creatorAmount:String(creator),name:'Test Person',username:'fixture_user',profileId:actor,message:'A signed fixture comment.',media:'',price:String(amount)}
 const charge={object:'charge',id:'ch_'+id,payment_intent:'pi_'+id,livemode:live,status:'succeeded',paid:true,captured:true,currency:'usd',amount,amount_captured:amount,amount_refunded:0,refunded:false,disputed:false,...(ad?{}:{transfer:{object:'transfer',id:'tr_'+id,livemode:live,currency:'usd',source_transaction:'ch_'+id,amount:creator,destination:account,amount_reversed:0,reversed:false}})}
 const intent={object:'payment_intent',id:'pi_'+id,livemode:live,status:'succeeded',currency:'usd',amount,amount_received:amount,transfer_data:ad?null:{destination:account,amount:creator},latest_charge:charge}
 const s={id,livemode:live,status:'complete',mode:'payment',payment_status:'paid',currency:'usd',amount_total:amount,created:now,metadata,payment_intent:intent}
 sessions.set(id,s);return s
}
async function event(s,type='checkout.session.completed',opts={}){
 const object=type==='charge.refunded'?{id:s.payment_intent.latest_charge.id}:type.startsWith('charge.dispute.')?{id:'dp_fixture',charge:s.payment_intent.latest_charge.id}:{id:opts.id||s.id}
 const payload=JSON.stringify({id:'evt_fixture',object:'event',created:now,livemode:opts.live??s.livemode,type,data:{object},...(opts.connected?{account:'acct_wrong'}:{})})
 const res=await api.POST(new Request('https://example.test/comments/webhook',{method:'POST',body:payload,headers:{'stripe-signature':opts.bad?'invalid':signature(payload)}}))
 assert.equal(res.headers.get('cache-control'),'private, no-store')
 return res.status
}
const recent=()=>ledger.readRecentCreatorEarnings(recipient,Date.now()-86400000,Date.now())
const current=async s=>(await comments.read(key)).thread.entries.some(e=>e.receipt===digest(s.id))
async function run(){
 // Checkout is disabled until explicit deployment+history+provider verification.
 process.env.STRIPE_SECRET_KEY='sk_live_fixture';process.env.STRIPE_COMMENT_WEBHOOK_SECRET=hookSecret;process.env.VERCEL_ENV='production'
 delete process.env.AEMPY_LIVE_CHECKOUT_VERIFIED;delete process.env.AEMPY_PAYMENT_HISTORY_RECONCILED
 assert.equal(integrity.checkoutAllowed(),false);assert.equal(comments.payment(),null)
 process.env.AEMPY_PAYMENT_HISTORY_RECONCILED='yes'
 assert.equal(integrity.checkoutAllowed(),false)
 process.env.AEMPY_LIVE_CHECKOUT_VERIFIED='yes'
 assert.equal(integrity.checkoutAllowed(),true)
 process.env.VERCEL_ENV='preview';assert.equal(integrity.checkoutAllowed(),false)
 process.env.STRIPE_SECRET_KEY='sk_test_fixture';assert.equal(integrity.checkoutAllowed(),false)
 process.env.AEMPY_TEST_CHECKOUT='enabled';assert.equal(integrity.checkoutAllowed(),false)
 process.env.AEMPY_TEST_STORAGE_ISOLATED='yes';assert.equal(integrity.checkoutAllowed(),true)
 process.env.VERCEL_ENV='production';assert.equal(integrity.checkoutAllowed(),false)
 process.env.STRIPE_SECRET_KEY='sk_live_fixture';delete process.env.AEMPY_LIVE_CHECKOUT_VERIFIED
 assert.equal(comments.payment(),null)
 store('community/videos.json',[{id,created:100,owner,channel:'Demo',reports:[]}])
 store('comment-payouts/live/'+payee+'.json',{id:account});store('comment-payouts/test/'+payee+'.json',{id:account})
 const a=set('cs_live_valid')
 let calls=providerCalls
 assert.equal(await event(a,'checkout.session.completed',{bad:true}),400);assert.equal(providerCalls,calls)
 assert.equal(await event(a,'checkout.session.completed',{connected:true}),200);assert.equal(providerCalls,calls)
 assert.equal(await event(a,'checkout.session.completed',{live:false}),200);assert.equal(providerCalls,calls)
 // Legitimate in-flight receipt still settles while *new* checkout is disabled.
 assert.equal(await event(a),200);assert.equal(await event(a),200)
 assert.equal(await current(a),true);assert.equal((await recent()).length,1)
 assert.equal((await recent())[0].share,210)
 const wrongAmount=set('cs_live_amount');wrongAmount.payment_intent.amount_received=1
 assert.equal(await event(wrongAmount),200);assert.equal(await current(wrongAmount),false)
 const wrongTransfer=set('cs_live_transfer');wrongTransfer.payment_intent.latest_charge.transfer.destination='acct_wrong'
 assert.equal(await event(wrongTransfer),200);assert.equal(await current(wrongTransfer),false)
 const wrongMetadata=set('cs_live_metadata');wrongMetadata.metadata.creatorAmount='299'
 assert.equal(await event(wrongMetadata),200);assert.equal(await current(wrongMetadata),false)
 const wrongRecipient=set('cs_live_recipient');wrongRecipient.metadata.recipientProfileId='c'.repeat(64)
 assert.equal(await event(wrongRecipient),200);assert.equal(await current(wrongRecipient),false)
 const wrongSession=set('cs_live_wrong_session');sessions.set('cs_live_mismatch',wrongSession)
 assert.equal(await event(wrongSession,'checkout.session.completed',{id:'cs_live_mismatch'}),200);assert.equal(await current(wrongSession),false)
 assert.equal((await recent()).length,1);assert.equal((await ledger.readRecentCreatorEarnings('c'.repeat(64),Date.now()-86400000,Date.now())).length,0)
 // Real signed events; not just a mock string that pretends it has a signature.
 a.payment_intent.latest_charge.amount_refunded=100
 assert.equal(await event(a,'charge.refunded'),200);assert.equal(await event(a,'charge.refunded'),200)
 assert.equal(await current(a),false);assert.equal((await recent()).length,0)
 const hidden=JSON.parse(db.get('comments/'+key+'.json').body).entries.find(e=>e.receipt===digest(a.id))
 assert.equal(hidden.paymentHeld,true);assert.equal(hidden.message,'A signed fixture comment.')
 // Duplicate/late event cannot republish, even if a subsequent provider snapshot
 // lacks the hold indicators (unresolved disputes require explicit review).
 a.payment_intent.latest_charge.amount_refunded=0
 assert.equal(await event(a),200);assert.equal(await current(a),false);assert.equal((await recent()).length,0)
 const b=set('cs_live_before_completion')
 assert.equal(await event(b,'charge.dispute.created'),200);assert.equal(await event(b),200)
 assert.equal(await current(b),false);assert.equal((await recent()).length,0)
 const ad=set('cs_live_boost',{ad:true})
 assert.equal(await event(ad),200);assert.equal(await event(ad),200)
 const offer=(await boosts.active('viewer'))[0];assert.ok(offer)
 assert.equal(await boosts.impression('viewer',offer.campaign,key),true)
 assert.equal(await event(ad,'charge.dispute.closed'),200)
 assert.equal((await boosts.active('new-viewer')).length,0);assert.equal(await boosts.impression('new-viewer',offer.campaign,key),false)
 assert.equal(await event(ad),200)
 assert.equal((await boosts.advertiserDelivery('advertiser-test'))[0].paymentHeld,true)
 assert.equal((await boosts.advertiserDelivery('advertiser-test'))[0].delivered,1)
 assert.equal((await boosts.advertiserDelivery('unrelated')).length,0)
 // Valid legacy (without the new metadata version and payee) resolves the
 // unchanged current creator payout mapping; missing legacy mapping is held for review.
 const legacy=set('cs_live_legacy');delete legacy.metadata.paymentVersion;delete legacy.metadata.payee;delete legacy.metadata.destination
 assert.equal(await event(legacy),200);assert.equal(await current(legacy),true)
 // No test events may publish into production, even if a test secret is deployed.
 const test=set('cs_test_wrong_env',{live:false})
 process.env.STRIPE_SECRET_KEY='sk_test_fixture';calls=providerCalls
 assert.equal(await event(test),200);assert.equal(providerCalls,calls);assert.equal(await current(test),false)
 process.env.VERCEL_ENV='preview';assert.equal(await event(test),200)
 assert.equal(await current(test),true);assert.equal((await recent()).length,1)
 process.env.VERCEL_ENV='production';assert.equal(await current(test),false,'shared DB must not expose test comments in production')
 assert.ok(db.has('comments-test/'+key+'.json'))
 process.env.VERCEL_ENV='production';process.env.STRIPE_SECRET_KEY='sk_live_fixture'
 failReads=true
 const later=set('cs_live_retry')
 assert.equal(await event(later),503)
 failReads=false
 assert.equal(await event(later),200);assert.equal(await current(later),true)
 const reviewRecords=[...db.keys()].filter(k=>k.startsWith('payment-review/v1/live/'))
 assert.ok(reviewRecords.length>=7)
 assert(reviewRecords.every(k=>!k.includes('cs_live_')))
 console.log('Payment integrity passed: SDK signatures, exact transfer/recipient/amount, mode separation, in-flight receipt despite closed checkout, replay, refund/dispute hold before and after completion, no transfer/refund API calls, ad and creator isolation, outage retries.')
}
run().catch(e=>{console.error(e);process.exit(1)})
