// Verify Studio-only migration endpoint; no real transfers or accounts.
const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('fs')
let admin=false,copies=0,mode='vercel',blocked=false
const source={objects:2,documents:1,media:1,bytes:100,sourceDigest:'a'.repeat(64)}
const mock={
 '../../../lib/studio-auth':{hasStudioSession:async()=>admin},
 '../../../lib/private-storage':{storageMode:()=>mode},
 '../../../lib/migrate-private-storage':{migrationInventory:async()=>{if(blocked)throw Error('inaccessible');return source},migratePrivateStorage:async digest=>{assert.equal(digest,source.sourceDigest);assert.equal(mode,'vercel-readonly');copies++;return source},migrationMessage:()=> 'Source unavailable. No cutover.'},
 '../../../lib/gallery-seo':{htmlEscape:x=>String(x).replace(/</g,'&lt;')}
}
const out={};new Function('require','exports',ts.transpileModule(fs.readFileSync('app/studio/storage-migration/route.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(id=>mock[id]||require(id),out)
const url='https://example.test/studio/storage-migration',get=()=>out.GET(new Request(url)),post=(body,origin='https://example.test')=>out.POST(new Request(url,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}))
;(async()=>{
 delete process.env.AEMPY_STORAGE_MIGRATION
 assert.equal((await get()).status,404)
 process.env.AEMPY_STORAGE_MIGRATION='enabled'
 assert.equal((await get()).status,401)
 admin=true;let response=await get()
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.deepEqual((await response.json()).source,source)
 blocked=true;assert.equal((await get()).status,503);blocked=false
 assert.equal((await post({action:'copy',sourceDigest:source.sourceDigest})).status,400)
 assert.equal((await post({action:'copy',sourceDigest:source.sourceDigest,confirmFrozen:true},'https://evil.test')).status,403)
 mode='vercel-readonly';response=await post({action:'copy',sourceDigest:source.sourceDigest,confirmFrozen:true})
 assert.equal(response.status,200);assert.equal((await response.json()).cutover,false);assert.equal(copies,1)
 console.log('Storage migration route passed: disabled by default, Studio authentication, origin check, explicit freeze confirmation and no automatic cutover.')
})().catch(e=>{console.error(e);process.exit(1)})
