// Run with node tests/comments.cjs. Mock storage and Stripe, exercise actual route code.
const ts=require('typescript'),assert=require('node:assert/strict')
const mock={},storage=new Map()
function load(path){
 const code=ts.transpileModule(require('fs').readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 const out={}
 new Function('require','exports',code)(id=>mock[id]||require(id),out)
 return out
}
let admin=false,checkout,verified,member=true,hasProfile=true
mock['../../lib/age-session']=mock['../../../lib/age-session']={readAudience:()=> 'adult',adultMember:async()=>member}
mock['../../../lib/studio-auth']=mock['../../lib/studio-auth']=mock['./studio-auth']={hasStudioSession:async()=>admin}
mock['next/headers']={cookies:()=>new Map()}
mock['./member']=mock['../../lib/member']={articleAuthor:async()=>null,verifiedMember:async()=>member?{id:'test-user'}:null,verifiedProfile:async()=>member?{user:{id:'test-user'},profile:hasProfile?{username:'real_player',displayName:'Real Player'}:null}:null}
mock['./profile']=load('lib/profile.ts')
mock['../../lib/public-profile']={profileIdFromUser:()=> 'a'.repeat(64)}
mock['../../lib/credits-preview']=load('lib/credits-preview.ts')
mock['@vercel/blob']={
 get:path=>storage.has(path)?{stream:storage.get(path),blob:{etag:'etag'}}:null,
 put:(path,v)=>storage.set(path,v)
}
mock.stripe={default:class{
 accounts={retrieve:async()=>({id:'acct_test',capabilities:{transfers:'active'},payouts_enabled:true})}
 checkout={sessions:{create:async input=>{checkout=input;return {url:'test'}},retrieve:async()=>verified}}
 webhooks={constructEvent:(_,signature)=>{if(signature!=='valid')throw Error();return {type:'checkout.session.completed',livemode:verified?.livemode===true,data:{object:verified}}}}
}}
mock['./curated-posts.json']=require('../lib/curated-posts.json')
mock['./post-moderation']=load('lib/post-moderation.ts')
mock['./notification-events']=load('lib/notification-events.ts')
mock['./comment-notices']=load('lib/comment-notices.ts')
const lib=load('lib/paid-comments.ts')
mock['../../lib/paid-comments']=mock['../../../lib/paid-comments']=lib
const route=load('app/comments/route.ts'),hook=load('app/comments/webhook/route.ts')
const id='E3Huy2cdih0'
const send=(action,price=101)=>route.POST(new Request('https://example.org/comments',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json',authorization:'Bearer test'},body:JSON.stringify({id,action,price,name:'Imposter',username:'fake_handle',message:'Good game'})}))
const notify=signature=>hook.POST(new Request('https://example.org',{method:'POST',headers:{'stripe-signature':signature}}))
async function test(){
 process.env.STRIPE_SECRET_KEY='sk_test_mock'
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
 const original=storage.get('comments/'+id+'.json')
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
 storage.set('comments/'+id+'.json',original)
 member=true
 const media=load('app/comments/media/route.ts')
 const post=(body)=>route.POST(new Request('https://example.org/comments',{method:'POST',headers:{origin:'https://example.org'},body}))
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
  const get=()=>media.GET(new Request('https://example.org/comments/media?id='+id+'&receipt='+receipt,{headers:{range:'bytes=0-3'}}))
  assert.equal((await get()).status,404)
  await notify('valid')
  const response=await get()
  assert.equal(response.status,206)
  assert.equal((await response.arrayBuffer()).byteLength,4)
  admin=true
  await route.POST(new Request('https://example.org/comments',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json'},body:JSON.stringify({id,action:'hide',receipt})}))
  assert.equal((await get()).status,404)
 }
 // A fixture representing a verified live Stripe session, not a real payment.
 process.env.STRIPE_SECRET_KEY='sk_live_mock'
 verified={...verified,id:'cs_live_fixture',livemode:true}
 await notify('valid');await notify('valid')
 const alerts=(await mock['./comment-notices'].readCommentNotices()).entries
 assert.equal(alerts.length,1)
 const liveEntry=(await lib.read(id)).thread.entries.find(e=>e.receipt===require('crypto').createHash('sha256').update(verified.id).digest('hex'))
 assert.equal(alerts[0].at,liveEntry.confirmedAt)
 console.log('Paid comment route tests passed')
}
test()
