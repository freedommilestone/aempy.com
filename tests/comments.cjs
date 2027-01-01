// Run with node tests/comments.cjs. Mock storage and Stripe, exercise actual route code.
const ts=require('typescript'),assert=require('node:assert/strict')
const mock={},storage=new Map()
function load(path){
 const code=ts.transpileModule(require('fs').readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 const out={}
 new Function('require','exports',code)(id=>id.endsWith('/security-rate-limit')?require('./security-rate-limit-fixture.cjs'):mock[id]||require(id),out)
 return out
}
let admin=false,checkout,verified,member=true,hasProfile=true,activeUser='test-user',audience='adult',stripeDown=false
mock['../../lib/age-session']=mock['../../../lib/age-session']={readAudience:()=>audience,adultMember:async()=>member}
mock['../../../lib/studio-auth']=mock['../../lib/studio-auth']=mock['./studio-auth']={hasStudioSession:async()=>admin}
mock['next/headers']={cookies:()=>new Map()}
mock['./member']=mock['../../lib/member']={articleAuthor:async()=>null,verifiedMember:async()=>member?{id:activeUser}:null,verifiedProfile:async()=>member?{user:{id:activeUser},profile:hasProfile?{username:'real_player',displayName:'Real Player'}:null}:null}
mock['./profile']=load('lib/profile.ts')
mock['./public-profile']=mock['../../lib/public-profile']={profileIdFromUser:uid=> (uid==='test-user'?'a':'b').repeat(64),profileIdFromHash:()=> 'a'.repeat(64)}
mock['../../lib/credits-preview']=load('lib/credits-preview.ts')
mock['@/lib/private-storage']={
 get:path=>storage.has(path)?{stream:storage.get(path),blob:{etag:'etag'}}:null,
 put:(path,v)=>storage.set(path,v)
}
function verifiedSession(){
 const live=verified.livemode===true,amount=verified.amount_total,creator=Number(verified.metadata.creatorAmount),destination=verified.metadata.destination||'acct_test'
 return {...verified,livemode:live,status:'complete',payment_intent:{object:'payment_intent',id:'pi_'+verified.id,livemode:live,currency:'usd',status:'succeeded',amount,amount_received:amount,transfer_data:{destination,amount:creator},latest_charge:{object:'charge',id:'ch_'+verified.id,payment_intent:'pi_'+verified.id,livemode:live,currency:'usd',paid:true,captured:true,status:'succeeded',amount,amount_captured:amount,amount_refunded:0,refunded:false,disputed:false,transfer:{object:'transfer',id:'tr_'+verified.id,livemode:live,currency:'usd',amount:creator,destination,source_transaction:'ch_'+verified.id,amount_reversed:0,reversed:false}}}}
}
mock.stripe={default:class{
 accounts={retrieve:async()=>{if(stripeDown)throw Error('Stripe unavailable');return {id:'acct_test',capabilities:{transfers:'active'},payouts_enabled:true}}}
 checkout={sessions:{create:async input=>{checkout=input;return {url:'test'}},retrieve:async()=>verifiedSession()}}
 webhooks={constructEvent:(_,signature)=>{if(signature!=='valid')throw Error();return {type:'checkout.session.completed',livemode:verified?.livemode===true,data:{object:verified}}}}
}}
mock['./curated-posts.json']=require('../lib/curated-posts.json')
mock['./post-moderation']=load('lib/post-moderation.ts')
mock['./notification-events']=load('lib/notification-events.ts')
mock['./comment-notices']=load('lib/comment-notices.ts')
mock['./sponsor-url']=mock['../../lib/sponsor-url']=mock['../../../lib/sponsor-url']=load('lib/sponsor-url.ts')
mock['../../lib/comment-sponsors']=mock['../../../lib/comment-sponsors']=load('lib/comment-sponsors.ts')
mock['../../lib/comment-search-policy']=mock['../../../lib/comment-search-policy']=load('lib/comment-search-policy.ts')
mock['../../../lib/post-moderation']=mock['./post-moderation']
mock['../../../lib/age']=load('lib/age.ts')
mock['../../../lib/gallery-posts']={readPublicCatalog:async()=>({moderationAvailable:true,posts:[{id:'E3Huy2cdih0',art:'/fixture.jpg'}]})}
let badgeVisible=true
const badgeOwner='a'.repeat(64),badge='badge:'+badgeOwner+':game:elden-ring:legacy'
mock['./interest-library']={parseBadgeThread:id=>id===badge?{id:badgeOwner,key:'game:elden-ring',version:'legacy',thread:id,href:'/profile/'+badgeOwner+'/badge/game%3Aelden-ring/legacy'}:null,sharedBadge:async id=>badgeVisible&&id===badge?{}:null}
mock['./post-identity']=load('lib/post-identity.ts')
mock['./earnings-ledger']=load('lib/earnings-ledger.ts')
mock['./payment-integrity']=mock['../../../lib/payment-integrity']=load('lib/payment-integrity.ts')
const lib=load('lib/paid-comments.ts')
mock['../../lib/paid-comments']=mock['../../../lib/paid-comments']=lib
const route=load('app/comments/route.ts'),hook=load('app/comments/webhook/route.ts'),click=load('app/comments/click/route.ts')
const id='E3Huy2cdih0'
const send=(action,price=101,extra={})=>route.POST(new Request('https://example.org/comments',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json',authorization:'Bearer test'},body:JSON.stringify({id,action,price,name:'Imposter',username:'fake_handle',message:'Good game',...extra})}))
const notify=signature=>hook.POST(new Request('https://example.org',{method:'POST',headers:{'stripe-signature':signature},body:'fixture'}))
async function badgeTest(){
 process.env.VERCEL_ENV='production';process.env.AEMPY_LIVE_CHECKOUT_VERIFIED='yes';process.env.AEMPY_PAYMENT_HISTORY_RECONCILED='yes';process.env.STRIPE_SECRET_KEY='sk_live_mock';process.env.STRIPE_COMMENT_WEBHOOK_SECRET='mock'
 admin=false;member=true;hasProfile=true;audience='adult';activeUser='test-user';stripeDown=false;badgeVisible=true
 const b=(action,price=200,extra={})=>send(action,price,{id:badge,...extra})
 assert.equal((await b('read')).status,200)
 assert.equal((await b('price',100)).status,400)
 assert.equal((await b('price')).status,200)
 storage.set('comment-payouts/live/badge-profile-'+badgeOwner+'.json','{"id":"acct_test"}')
 assert.equal((await b('checkout')).status,403,'owner must not pay their own badge')
 activeUser='supporter'
 assert.equal((await b('price',300)).status,403)
 assert.equal((await b('checkout',200,{searchConsent:true})).status,400)
 assert.equal((await b('checkout',200,{sponsorUrl:'https://example.org'})).status,400)
 assert.equal((await b('checkout',200)).status,200)
 assert.equal(checkout.payment_intent_data.transfer_data.amount,140)
 assert.equal(checkout.metadata.thread,badge);assert.equal(checkout.metadata.price,'200')
 assert.ok(checkout.success_url.includes('/badge/game%3Aelden-ring/legacy?comments='))
 assert.equal((await (await b('read')).json()).entries.length,0)
 verified={metadata:checkout.metadata,mode:'payment',currency:'usd',payment_status:'paid',amount_total:200,id:'cs_live_badge',created:Math.floor(Date.now()/1000),livemode:true}
 assert.equal((await notify('invalid')).status,400)
 badgeVisible=false
 assert.equal((await b('checkout')).status,404)
 await notify('valid');await notify('valid')
 assert.equal((await lib.read(badge)).thread.entries.length,1,'confirmed checkout retained despite hidden badge')
 const ledger=await mock['./earnings-ledger'].readRecentCreatorEarnings(badgeOwner,Date.now()-86400000,Date.now())
 assert.equal(ledger.length,1,'retries never double count')
 assert.equal(ledger[0].gross,200);assert.equal(ledger[0].share,140);assert.equal(ledger[0].thread,badge)

 assert.equal((await b('read')).status,404)
 badgeVisible=true
 const receipt=(await (await b('read')).json()).entries[0].ref
 assert.equal((await b('owner-reply',200,{ref:receipt,message:'Helpful reply'})).status,403)
 activeUser='test-user'
 assert.equal((await b('owner-reply',200,{ref:receipt,message:'Helpful reply'})).status,200)
 assert.equal((await b('owner-reply',200,{ref:receipt,message:'Updated reply'})).status,200)
 let result=(await (await b('read')).json()).entries
 assert.equal(result.length,2);assert.equal(result.find(e=>e.ownerReply).message,'Updated reply')
 assert.equal(result.find(e=>e.ownerReply).amount,undefined)
 assert.ok(result.every(e=>!e.receipt))
 activeUser='supporter';member=false;assert.equal((await b('read')).status,403)
 console.log('Badge discussion tests passed: owner-only pricing and free replies, live-only checkout, destination amount, hidden badge protection, signed webhook idempotency.')
}
async function test(){
 process.env.STRIPE_SECRET_KEY='sk_test_mock'
 process.env.AEMPY_TEST_CHECKOUT='enabled';process.env.AEMPY_TEST_STORAGE_ISOLATED='yes'
 process.env.AEMPY_CREDITS_DEMO='1'
 process.env.VERCEL_ENV='production'
 assert.equal((await (await send('read')).json()).creditsPreview,false)
 process.env.VERCEL_ENV='preview'
 assert.equal((await (await send('read')).json()).creditsPreview,true)
 member=false
 assert.equal((await send('checkout')).status,403)
 member=true
 hasProfile=false
 const missing=await send('checkout')
 assert.equal(missing.status,409)
 assert.equal((await missing.json()).needsProfile,true)
 hasProfile=true
 assert.deepEqual((await(await send('read')).json()).profile,{username:'real_player',displayName:'Real Player'})
 process.env.STRIPE_COMMENT_WEBHOOK_SECRET='mock'
 assert.equal((await send('price')).status,403)
 admin=true
 assert.equal((await send('price',0)).status,400)
 assert.equal((await send('price')).status,200)
 admin=false
 assert.equal((await send('checkout')).status,409)
 const emptyPreview=await (await send('preview')).json()
 assert.deepEqual(emptyPreview,{count:0,price:101,enabled:false,top:null})
 storage.set('comment-payouts/test/studio-'+id+'.json','{"id":"acct_test"}')
 assert.equal((await send('checkout',100)).status,409)
 assert.equal((await send('checkout')).status,200)
 assert.equal(checkout.payment_intent_data.transfer_data.amount,71)
 assert.equal(checkout.metadata.name,'Real Player')
 assert.equal(checkout.metadata.username,'real_player')
 assert.ok(checkout.success_url.includes('/watch/'+id+'?comments='+id))
 verified={metadata:checkout.metadata,mode:'payment',currency:'usd',payment_status:'unpaid',amount_total:101,id:'cs_test',created:123}
 assert.equal((await notify('invalid')).status,400)
 await notify('valid')
 verified.payment_status='paid'
 verified.amount_total=1
 await notify('valid')
 assert.equal((await lib.read(id)).thread.entries.length,0)
 verified.amount_total=101
 await notify('valid')
 await notify('valid')
 assert.equal((await lib.read(id)).thread.entries.length,1)
 assert.equal((await mock['./comment-notices'].readCommentNotices()).entries.length,0, 'test Stripe sessions must not make real-payment alerts')
 const entry=(await lib.read(id)).thread.entries[0]
 assert.equal(entry.name,'Real Player')
 assert.equal(entry.username,'real_player')
 assert.equal(entry.amount,101)
 assert.ok(entry.confirmedAt>0)
 assert.equal((await(await send('read')).json()).entries[0].amount,101)
 member=false
 const preview=await(await send('preview')).json()
 assert.equal(preview.count,1)
 assert.equal(preview.enabled,true)
 assert.equal(preview.top.amount,101)
 assert.equal(preview.top.name,'Real Player')
 assert.equal(preview.top.username,'real_player')
 assert.equal(preview.top.receipt,undefined)
 assert.equal(preview.top.media,undefined)
 assert.equal(preview.profile,undefined)
 const original=storage.get('comments-test/'+id+'.json')
 await lib.update(id,t=>t.entries.push(
  {receipt:'older-high',name:'Higher supporter',username:'higher',message:'x'.repeat(400),amount:500,created:100},
  {receipt:'legacy',name:'Legacy',message:'Legacy amount unknown',created:9999},
  {receipt:'hidden',name:'',message:'',amount:50000,created:9999}
 ))
 const featured=await(await send('preview')).json()
 assert.equal(featured.count,3)
 assert.equal(featured.top.name,'Higher supporter')
 assert.equal(featured.top.amount,500)
 assert.equal(featured.top.message.length,181)
 assert.equal(featured.top.receipt,undefined)
 storage.set('comments-test/'+id+'.json',original)
 member=true
 const media=load('app/comments/media/route.ts')
 const post=(body)=>route.POST(new Request('https://example.org/comments',{method:'POST',headers:{origin:'https://example.org',authorization:'Bearer test'},body}))
 const upload=bytes=>{
  const data=new FormData()
  data.set('payload',JSON.stringify({id,price:101,message:'',name:'Player',action:'checkout'}))
  data.set('upload',new Blob([bytes]),'image.jpg')
  return post(data)
 }
 assert.equal((await upload('not an image at all')).status,400)
 assert.equal((await upload(new Uint8Array(4000001))).status,413)
 for(const [ext,bytes] of [['jpg',require('fs').readFileSync('public/gallery/games/730.jpg')],['mp4',Buffer.from('0000ftypisom0000')]]){
  assert.equal((await upload(bytes)).status,200)
  assert.ok(checkout.metadata.media.endsWith('.'+ext))
  verified={...verified,id:'cs_'+ext,metadata:checkout.metadata}
  const receipt=require('crypto').createHash('sha256').update(verified.id).digest('hex')
  const ref=lib.commentReference(receipt)
  const get=()=>media.GET(new Request('https://example.org/comments/media?id='+id+'&ref='+ref,{headers:{range:'bytes=0-3'}}))
  assert.equal((await get()).status,404)
  await notify('valid')
  const response=await get()
  assert.equal(response.status,206)
  assert.equal((await response.arrayBuffer()).byteLength,4)
  admin=true
  await route.POST(new Request('https://example.org/comments',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json'},body:JSON.stringify({id,action:'hide',ref})}))
  assert.equal((await get()).status,404)
 }
 // A fixture representing a verified live Stripe session, not a real payment.
 process.env.VERCEL_ENV='production';process.env.AEMPY_LIVE_CHECKOUT_VERIFIED='yes';process.env.AEMPY_PAYMENT_HISTORY_RECONCILED='yes';process.env.STRIPE_SECRET_KEY='sk_live_mock'
 storage.set('comment-payouts/live/studio-'+id+'.json','{"id":"acct_test"}')
 storage.set('comments/'+id+'.json',JSON.stringify({price:101,entries:[]}))
 verified={...verified,id:'cs_live_fixture',livemode:true}
 await notify('valid');await notify('valid')
 const alerts=(await mock['./comment-notices'].readCommentNotices()).entries
 assert.equal(alerts.length,1)
 const liveEntry=(await lib.read(id)).thread.entries.find(e=>e.receipt===require('crypto').createHash('sha256').update(verified.id).digest('hex'))
 assert.equal(alerts[0].at,liveEntry.confirmedAt)

 // Sponsored link validation and actual (mock) live confirmation. Never charge.
 process.env.STUDIO_SESSION_SECRET='test-click-secret'
 admin=false
 storage.set('comment-payouts/live/studio-'+id+'.json','{"id":"acct_test"}')
 const good={message:'Our independent game studio created a useful guide to the world and its mechanics.',searchConsent:true,sponsorUrl:'https://studio-site.com/guide?q=one'}
 const safe=mock['./sponsor-url'].safeSponsorUrl
 for(const url of ['javascript:alert(1)','http://studio-site.com','https://127.0.0.1','https://[::1]/','https://192.168.0.1','https://localhost','https://host.internal','https://studio-site.com:8080','https://foo@studio-site.com','https://foo.com\\@evil.com','https://www.aempy.com','https://studio-site.com/a b','https://studio-site.com/'+('x'.repeat(400))])assert.equal(safe(url),null,url)
 assert.equal(safe(good.sponsorUrl),good.sponsorUrl)
 assert.equal((await send('checkout',101,{...good,sponsorUrl:'javascript:alert(1)'})).status,400)
 assert.equal((await send('checkout',101,{...good,searchConsent:false})).status,400)
 assert.equal((await send('checkout',101,{...good,message:'Too short'})).status,400)
 assert.equal((await send('checkout',101,{...good,message:'Our useful guide is found at https://other-domain.com'})).status,400)
 process.env.VERCEL_ENV='preview';process.env.STRIPE_SECRET_KEY='sk_test_mock'
 assert.equal((await send('checkout',101,good)).status,400)
 process.env.VERCEL_ENV='production';process.env.STRIPE_SECRET_KEY='sk_live_mock'
 assert.equal((await send('checkout',101,good)).status,200)
 assert.equal(checkout.metadata.searchConsent,'yes')
 assert.equal(checkout.metadata.sponsorUrl,good.sponsorUrl)
 verified={metadata:checkout.metadata,mode:'payment',currency:'usd',payment_status:'paid',amount_total:101,id:'cs_sponsor_fixture',created:Math.floor(Date.now()/1000),livemode:true}
 await notify('valid');await notify('valid')
 const raw=(await lib.read(id)).thread.entries.find(e=>e.receipt===require('crypto').createHash('sha256').update(verified.id).digest('hex'))
 assert.equal(raw.live,true);assert.equal(raw.searchConsent,true);assert.equal(raw.sponsorUrl,good.sponsorUrl);assert.match(raw.sponsorId,/^[0-9a-f]{32}$/)
 const ref=lib.commentReference(raw.receipt)
 const ownEntry=async()=>((await(await send('read')).json()).entries.find(e=>e.ref===ref))
 let projected=await ownEntry()
 assert.equal(projected.receipt,undefined);assert.equal(projected.confirmedAt,undefined);assert.equal(projected.searchReview,undefined)
 assert.equal(projected.searchStatus,'pending');assert.equal(projected.sponsorUrl,undefined);assert.equal(projected.sponsorClicks,0)
 const track=(ip='192.0.2.1',headers={},body={post:id,id:raw.sponsorId})=>click.POST(new Request('https://example.org/comments/click',{method:'POST',headers:{'origin':'https://example.org','sec-fetch-site':'same-origin','content-type':'application/json','x-vercel-forwarded-for':ip,...headers},body:JSON.stringify(body)}))
 assert.equal((await track()).status,404,'pending sponsor not trackable')
 const policy=mock['../../lib/comment-search-policy']
 await lib.update(id,t=>{const e=t.entries.find(e=>e.receipt===raw.receipt);e.searchReview={status:'approved',version:policy.searchVersion(e),at:Date.now()}})
 projected=await ownEntry()
 assert.equal(projected.searchStatus,'approved');assert.equal(projected.sponsorUrl,good.sponsorUrl)
 assert.equal((await track('192.0.2.1',{'origin':'https://evil.example'})).status,403)
 assert.equal((await track('192.0.2.1',{}, {post:id,id:'f'.repeat(32)})).status,404)
 audience='guest';assert.equal((await track()).status,404,'adult-only post never counted for guests');audience='adult'
 assert.equal((await track()).status,204);assert.equal((await track()).status,204)
 assert.equal((await track('192.0.2.2')).status,204)
 assert.equal((await ownEntry()).sponsorClicks,2)
 const clicks=storage.get('comment-sponsor-clicks/'+raw.sponsorId+'.json')
 assert.ok(!clicks.includes('192.0.2.1')&&!clicks.includes('192.0.2.2')&&!clicks.includes(activeUser))
 activeUser='another-user'
 projected=await ownEntry();assert.equal(projected.sponsorClicks,undefined);assert.equal(projected.searchStatus,undefined);assert.equal(projected.mine,undefined)
 assert.equal((await send('search-withdraw',101,{ref})).status,404)
 activeUser='test-user'
 stripeDown=true
 assert.equal((await send('search-withdraw',101,{ref})).status,200)
 stripeDown=false
 projected=await ownEntry();assert.equal(projected.sponsorUrl,undefined);assert.equal(projected.searchStatus,undefined);assert.equal(projected.sponsorClicks,2)
 assert.equal((await track('192.0.2.3')).status,404)
 admin=true
 assert.equal((await send('hide',101,{ref})).status,200)
 assert.equal(await ownEntry(),undefined)
 // Network dedup state rotates by UTC day and never grows beyond its cap.
 const tracker=mock['../../lib/comment-sponsors'],networkId='d'.repeat(32),day=new Date('2026-12-29T12:00:00Z'),nextDay=new Date('2026-12-30T12:00:00Z')
 storage.set('comment-sponsor-clicks/'+networkId+'.json',JSON.stringify({day:'2026-12-29',count:500,seen:Array.from({length:500},(_,i)=>i.toString(16).padStart(64,'0'))}))
 assert.equal(await tracker.recordSponsorClick(networkId,'192.0.2.1',day),false)
 assert.equal(await tracker.recordSponsorClick(networkId,'192.0.2.1',nextDay),true)
 assert.equal(await tracker.recordSponsorClick(networkId,'192.0.2.1',nextDay),false)
 const rotated=(await tracker.readSponsorClicks(networkId)).row;assert.equal(rotated.count,501);assert.equal(rotated.seen.length,1)
 console.log('Paid comment route tests passed: secure sponsored URLs, live consent, approval-only links, private receipt projection, click deduplication, age gate, owner metrics, withdrawal and hide')
}
async function memberEarningsTest(){
 const crypto=require('crypto'),id='Video000001',key=id+'-100',owner='member:'+'1'.repeat(64),profile='a'.repeat(64)
 const payout=crypto.createHash('sha256').update('comments:'+owner).digest('hex')
 storage.set('community/videos.json',JSON.stringify([{id,owner,created:100,channel:'Player 1111111',reports:[]}]))
 storage.set('comments/'+key+'.json',JSON.stringify({price:300,entries:[]}))
 storage.set('comment-payouts/live/'+payout+'.json',JSON.stringify({id:'acct_test'}))
 member=true;activeUser='supporter';admin=false;audience='adult'
 assert.equal((await send('checkout',300,{id})).status,200)
 assert.equal(checkout.metadata.recipientProfileId,profile)
 assert.equal(checkout.metadata.creatorAmount,'210')
 verified={metadata:checkout.metadata,mode:'payment',currency:'usd',payment_status:'paid',amount_total:300,id:'cs_member_removed',created:Math.floor(Date.now()/1000),livemode:true}
 storage.delete('community/videos.json')
 await notify('valid');await notify('valid')
 let rows=await mock['./earnings-ledger'].readRecentCreatorEarnings(profile,Date.now()-86400000,Date.now())
 assert.equal(rows.filter(r=>r.thread===key).length,1)
 assert.equal(rows.find(r=>r.thread===key).share,210)
 verified={...verified,id:'cs_self',metadata:{...verified.metadata,profileId:profile}}
 await notify('valid')
 verified={...verified,id:'cs_test',livemode:false,metadata:{...verified.metadata,profileId:'b'.repeat(64)}}
 process.env.VERCEL_ENV='preview';process.env.STRIPE_SECRET_KEY='sk_test_mock';await notify('valid')
 rows=await mock['./earnings-ledger'].readRecentCreatorEarnings(profile,Date.now()-86400000,Date.now())
 assert.equal(rows.filter(r=>r.thread===key).length,1,'self/test checkout not income')
 console.log('Member post earnings ledger tests passed: checkout metadata, confirmed payment retained after removal, deduplication, self/test exclusion.')
}
async function freshPaymentGate(){
 process.env.AEMPY_STORAGE_BACKEND='supabase-fresh'
 delete process.env.AEMPY_PAYMENT_HISTORY_RECONCILED
 assert.equal(lib.payment(),null)
 process.env.AEMPY_PAYMENT_HISTORY_RECONCILED='yes'
 assert.ok(lib.payment())
 delete process.env.AEMPY_STORAGE_BACKEND;delete process.env.AEMPY_PAYMENT_HISTORY_RECONCILED
}
test().then(badgeTest).then(memberEarningsTest).then(freshPaymentGate).catch(e=>{console.error(e);process.exit(1)})
