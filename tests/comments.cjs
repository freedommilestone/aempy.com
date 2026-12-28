// Run with node tests/comments.cjs. Mock storage and Stripe, exercise actual route code.
const ts=require('typescript'),assert=require('node:assert/strict')
const mock={},storage=new Map()
function load(path){
 const code=ts.transpileModule(require('fs').readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 const out={}
 new Function('require','exports',code)(id=>mock[id]||require(id),out)
 return out
}
let admin=false,checkout,verified
mock['../../lib/studio-auth']=mock['./studio-auth']={hasStudioSession:async()=>admin}
mock['next/headers']={cookies:()=>new Map()}
mock['@vercel/blob']={
 get:path=>storage.has(path)?{stream:storage.get(path),blob:{etag:'etag'}}:null,
 put:(path,v)=>storage.set(path,v)
}
mock.stripe={default:class{
 accounts={retrieve:async()=>({id:'acct_test',capabilities:{transfers:'active'},payouts_enabled:true})}
 checkout={sessions:{create:async input=>{checkout=input;return {url:'test'}},retrieve:async()=>verified}}
 webhooks={constructEvent:(_,signature)=>{if(signature!=='valid')throw Error();return {type:'checkout.session.completed',livemode:false,data:{object:verified}}}}
}}
const lib=load('lib/paid-comments.ts')
mock['../../lib/paid-comments']=mock['../../../lib/paid-comments']=lib
const route=load('app/comments/route.ts'),hook=load('app/comments/webhook/route.ts')
const id='E3Huy2cdih0'
const send=(action,price=101)=>route.POST(new Request('https://example.org/comments',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json'},body:JSON.stringify({id,action,price,name:'Player',message:'Good game'})}))
const notify=signature=>hook.POST(new Request('https://example.org',{method:'POST',headers:{'stripe-signature':signature}}))
async function test(){
 process.env.STRIPE_SECRET_KEY='sk_test_mock'
 process.env.STRIPE_COMMENT_WEBHOOK_SECRET='mock'
 assert.equal((await send('price')).status,403)
 admin=true
 assert.equal((await send('price',0)).status,400)
 assert.equal((await send('price')).status,200)
 admin=false
 assert.equal((await send('checkout')).status,409)
 storage.set('comment-payouts/test/studio-'+id+'.json','{"id":"acct_test"}')
 assert.equal((await send('checkout',100)).status,409)
 assert.equal((await send('checkout')).status,200)
 assert.equal(checkout.payment_intent_data.transfer_data.amount,71)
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
 console.log('Paid comment route tests passed')
}
test()
