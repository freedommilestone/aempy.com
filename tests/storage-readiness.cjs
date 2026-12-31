const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('fs')
let state='healthy',calls=0,accesses=[]
const mock={documentTables:['documents','posts','comments'],MIGRATION:'migration',MEDIA_BUCKET:'private-media',storageClient(){
 calls++
 if(state==='missing-key')throw Error('MUST NOT LEAK SECRET')
 return {from(name){return{select(field,options){assert.deepEqual(options,{head:true});accesses.push([name,field]);return{limit(n){assert.equal(n,1);return Promise.resolve({error:state==='database-error'?{message:'MUST NOT LEAK DATABASE ERROR'}:null})}}}}},storage:{getBucket(name){assert.equal(name,'private-media');return Promise.resolve({error:state==='bucket-error'?{message:'MUST NOT LEAK BUCKET ERROR'}:null,data:{public:state==='public-bucket'}})}}}
}}
function load(){
 const out={},code=ts.transpileModule(fs.readFileSync('app/health/storage/route.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 new Function('require','exports',code)(id=>id==='../../../lib/supabase-private-storage'?mock:require(id),out)
 return out
}
;(async()=>{
 const ready=load()
 for(let i=0;i<3;i++){const r=await ready.GET();assert.equal(r.status,200);assert.deepEqual(await r.json(),{destinationReachable:true});assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow')}
 assert.equal(calls,1);assert.deepEqual(accesses,[['documents','path'],['posts','path'],['comments','path'],['migration','id']])
 for(const x of ['missing-key','database-error','bucket-error','public-bucket']){
  state=x;const r=await load().GET();assert.equal(r.status,503);assert.deepEqual(await r.json(),{destinationReachable:false})
 }
 console.log('Storage readiness passed: read-only HEAD probes, private bucket, cached checks, fail-closed and no secret exposure.')
})()
