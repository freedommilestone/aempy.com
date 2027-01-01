// Existing behavior fixtures inject the real limiter and bounded JSON reader
// with an explicitly successful, synthetic RPC. No real DB or network access.
// Dedicated security-rate-limits.cjs and the SQL migration test exercise denial,
// saturation, expiry, privacy and storage outage rather than bypassing the guard.
const ts=require('typescript'),fs=require('node:fs'),assert=require('node:assert/strict')
module.exports={}
new Function('require','exports','process',ts.transpileModule(fs.readFileSync('lib/security-rate-limit.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(id=>{
 if(id==='server-only')return {}
 if(id==='./supabase-private-storage')return {storageClient:()=>({rpc:async(name,args)=>{assert.equal(name,'aempy_reserve_security_quota');assert.match(args.p_subject,/^[a-f0-9]{64}$/);return {data:true}}})}
 return require(id)
},module.exports,{env:{AEMPY_SECURITY_LIMIT_TEST:'1',STUDIO_SESSION_SECRET:'synthetic-fixture-secret'}})
