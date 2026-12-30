// No payment or database writes: this endpoint accurately reflects the
// pre-launch account balance, with the no-money demo kept separate.
const ts=require('typescript'),fs=require('fs'),assert=require('node:assert/strict')
const out={}
new Function('require','exports',ts.transpileModule(fs.readFileSync('app/credits/balance/route.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(name=>{
 if(name.endsWith('/member'))return {verifiedMember:async req=>{const t=req.headers.get('authorization');if(t==='Bearer outage')throw Error('outage');return t==='Bearer adult'?{id:'mock-uuid'}:null}}
 return require(name)
},out)
;(async()=>{
 for(const [token,status] of [[null,401],['invalid',401],['outage',503],['adult',200]]){
  const r=await out.GET(new Request('https://www.aempy.com/credits/balance?user=someone-else&balance=999999',{headers:token?{Authorization:'Bearer '+token}:{}}))
  assert.equal(r.status,status);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('vary'),'Authorization')
  const body=await r.json()
  if(status===200)assert.deepEqual(body,{availableCredits:0,mode:'demo_only',checkoutAvailable:false})
  else assert.equal(body.availableCredits,undefined)
 }
 assert.equal(out.POST,undefined)
 console.log('Credit balance passed: authenticated zero live credit, no simulated balance or personal data, no write route, unavailable is not zero.')
})().catch(e=>{console.error(e);process.exit(1)})
