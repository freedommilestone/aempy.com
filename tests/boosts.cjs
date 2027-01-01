const ts=require('typescript'),assert=require('node:assert/strict')
let stored
const blob={get:async()=>stored?{stream:stored,blob:{etag:'v'}}:null,put:async(_,data)=>{stored=data}}
const code=ts.transpileModule(require('fs').readFileSync('lib/boosts.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
const api={},integrity={}
new Function('require','exports',ts.transpileModule(require('fs').readFileSync('lib/payment-integrity.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(require,integrity)
new Function('require','exports',code)(id=>id==='@/lib/private-storage'?blob:id==='./payment-integrity'?integrity:require(id),api)
async function test(){
 const key='E3Huy2cdih0'
 const session={id:'cs_test',mode:'payment',status:'complete',currency:'usd',amount_total:200,payment_status:'unpaid',metadata:{key,product:'aempy-boost',quantity:'250'}}
 await api.activate(session)
 assert.equal(stored,undefined)
 session.payment_status='paid'
 await api.activate({...session,amount_total:10})
 assert.equal(stored,undefined)
 await api.activate(session)
 await api.activate(session)
 const rows=await api.active('first')
 assert.equal(rows.length,1)
 const id=rows[0].campaign
 assert.equal(await api.impression('first',id,key),true)
 assert.equal(await api.impression('first',id,key),false)
 assert.equal((await api.active('first')).length,0)
 assert.equal((await api.progress('cs_test')).remaining,249)
 for(let i=0;i<249;i++)await api.impression(String(i),id,key)
 assert.equal((await api.active('next')).length,0)
 assert.equal(await api.impression('next',id,key),false)
 console.log('Boost activation, deduplication and delivery cap passed')
}
test()
