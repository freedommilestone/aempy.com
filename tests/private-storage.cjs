// Synthetic storage/provider simulation; no network, credentials or real data.
const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('fs'),crypto=require('crypto')
const doc='aempy_storage_documents',marker='aempy_storage_migration'
const tables={[doc]:new Map(),[marker]:new Map()},files=new Map(),sourceFiles=new Map()
let bucketMade=false,sourceBlocked=false,sourceReadBlocked=false,databaseBlocked=false,sourceReads=0,sourceWrites=0,mediaError=false
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
class Query{
 constructor(table){this.table=table;this.filters=[];this.mode='select';this.fields='*'}
 select(fields='*'){this.fields=fields;return this}
 eq(key,value){this.filters.push(r=>r[key]===value);return this}
 gt(key,value){this.filters.push(r=>r[key]>value);return this}
 like(key,value){this.filters.push(r=>r[key].startsWith(value.slice(0,-1).replace(/\\_/g,'_')));return this}
 order(key){this.orderKey=key;return this}
 range(start,end){this.start=start;this.end=end;return this}
 limit(n){this.max=n;return this}
 insert(row){this.mode='insert';this.row=row;return this}
 upsert(row){this.mode='upsert';this.row=row;return this}
 update(row){this.mode='update';this.row=row;return this}
 result(single){
  if(databaseBlocked)return {data:null,error:{code:'503'}}
  const t=tables[this.table],key=this.table===marker?'id':'path'
  let data=[...t.values()].filter(r=>this.filters.every(f=>f(r)))
  if(this.mode==='insert'||this.mode==='upsert'){
   if(this.mode==='insert'&&t.has(this.row[key]))return {data:null,error:{code:'23505'}}
   t.set(this.row[key],{...this.row,...(this.table!==marker?{size_bytes:Buffer.byteLength(this.row.body)}:{})});data=[t.get(this.row[key])]
  }else if(this.mode==='update'){
   data=data.map(r=>{const updated={...r,...this.row,size_bytes:Buffer.byteLength(this.row.body)};t.set(r[key],updated);return updated})
  }
  if(this.orderKey)data.sort((a,b)=>a[this.orderKey].localeCompare(b[this.orderKey]))
  if(this.start!==undefined)data=data.slice(this.start,this.end+1)
  if(this.max!==undefined)data=data.slice(0,this.max)
  data=data.map(r=>this.fields==='*'?{...r}:Object.fromEntries(this.fields.split(',').map(k=>[k,r[k]])))
  return {data:single?data[0]??null:data,error:null}
 }
 async maybeSingle(){return this.result(true)}
 then(resolve,reject){return Promise.resolve(this.result(false)).then(resolve,reject)}
}
const bucket={
 exists:async path=>{if(mediaError)throw Error('denied');return files.has(path)?{data:true,error:null}:{data:false,error:{code:'NoSuchKey',status:404}}},
 download:async path=>files.has(path)?{data:new Blob([files.get(path)]),error:null}:{data:null,error:{code:'404'}},
 upload:async(path,body,opts)=>{assert.equal(opts.upsert,false);if(files.has(path))return {error:{code:'409'}};files.set(path,Buffer.from(body));return {data:{path},error:null}},
 remove:async paths=>{paths.forEach(p=>files.delete(p));return {error:null}},
 list:async(prefix,opts)=>({data:prefix?[...files.keys()].filter(k=>k.startsWith(prefix+'/')).sort().slice(opts.offset||0,(opts.offset||0)+(opts.limit||100)).map(k=>({name:k.split('/').at(-1),id:'media'})):files.size?[{name:'comment-media',id:null}]:[],error:null})
}
const client={from:name=>new Query(name),storage:{from:()=>bucket,getBucket:async()=>bucketMade?{data:{id:'aempy-private-media',public:false},error:null}:{data:null,error:{code:'404'}},listBuckets:async()=>({data:bucketMade?[{id:'aempy-private-media',public:false}]:[],error:null}),createBucket:async(id,opts)=>{assert.equal(id,'aempy-private-media');assert.equal(opts.public,false);bucketMade=true;return {error:null}}}}
const date=new Date('2026-12-29T12:00:00Z')
function sourceItem(path,body){const bytes=Buffer.from(body);sourceFiles.set(path,{pathname:path,etag:hash(bytes),size:bytes.length,uploadedAt:date,bytes})}
const source={
 list:async()=>{if(sourceBlocked)throw Error('403 Forbidden');return {blobs:[...sourceFiles.values()],hasMore:false}},
 get:async path=>{sourceReads++;if(sourceReadBlocked)throw Error('403 Forbidden');const row=sourceFiles.get(path);return row?{statusCode:200,blob:{...row,contentType:'application/json'},stream:new Response(new Uint8Array(row.bytes)).body}:null},
 put:async()=>{sourceWrites++;return {}},del:async()=>{sourceWrites++}
}
const mock={'server-only':{},'@vercel/blob':source,'@supabase/supabase-js':{createClient:()=>client}},modules={}
function load(path){if(modules[path])return modules[path];const out={};modules[path]=out;new Function('require','exports',ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(id=>mock[id]||require(id),out);return out}
process.env.NEXT_PUBLIC_SUPABASE_URL='https://synthetic.test';process.env.SUPABASE_STORAGE_SECRET_KEY='synthetic-test-key'
const domains=load('lib/storage-domains.ts');mock['./storage-domains']=domains;for(const table of domains.documentTables)tables[table]??=new Map()
const core=load('lib/supabase-private-storage.ts');mock['./supabase-private-storage']=core
const facade=load('lib/private-storage.ts'),migration=load('lib/migrate-private-storage.ts')
const target=core.createSupabasePrivateStorage(client),privateOpts={access:'private',addRandomSuffix:false,allowOverwrite:false,contentType:'application/json'}
const text=async(p)=>{const b=await target.get(p,{access:'private'});return b?new Response(b.stream).text():null}
const p='community/videos.json',m='comment-media/'+'a'.repeat(36)+'.jpg'
;(async()=>{
 assert.throws(()=>core.privatePath('../secret.json'))
 assert.throws(()=>core.privatePath('unknown.bin'))
 await target.put(p,'{"one":1}',privateOpts)
 assert.equal(await text(p),'{"one":1}')
 const etag=(await target.get(p,{access:'private'})).blob.etag
 await assert.rejects(target.put(p,'{"two":2}',privateOpts),core.StorageConflict)
 await assert.rejects(target.put(p,'{}',{...privateOpts,allowOverwrite:true,ifMatch:'stale'}),core.StorageConflict)
 await target.put(p,'{"two":2}',{...privateOpts,allowOverwrite:true,ifMatch:etag})
 await assert.rejects(target.put(p,'{}',{...privateOpts,allowOverwrite:true,ifMatch:etag}),core.StorageConflict)
 await target.put(p,'{"three":3}',{...privateOpts,allowOverwrite:true})
 assert.equal(await text(p),'{"three":3}')
 databaseBlocked=true;await assert.rejects(target.get('missing.json',{access:'private'}));databaseBlocked=false
 assert.equal(await text('missing.json'),null)
 for(const q of ['comments/a.json','comments/b.json','comments/c.json'])await target.put(q,'[]',privateOpts)
 assert.equal(tables.aempy_post_records.size,1);assert.equal(tables.aempy_comment_records.size,3);assert.equal(tables[doc].size,0)
 await target.put('community/unknown-historical.json','{}',privateOpts);assert.equal(tables[doc].size,1)
 const combined=await target.list({prefix:'community/',limit:10});assert.deepEqual(combined.blobs.map(b=>b.pathname),['community/unknown-historical.json',p])
 let page=await target.list({prefix:'comments/',limit:2});assert.equal(page.hasMore,true);assert.deepEqual(page.blobs.map(b=>b.pathname),['comments/a.json','comments/b.json'])
 page=await target.list({prefix:'comments/',limit:2,cursor:page.cursor});assert.equal(page.hasMore,false);assert.equal(page.blobs[0].pathname,'comments/c.json')
 await target.put(m,Buffer.from('test-bytes'),privateOpts);assert.equal(await text(m),'test-bytes');await assert.rejects(target.put(m,Buffer.from('other'),privateOpts))
 mediaError=true;await assert.rejects(target.get(m,{access:'private'}));mediaError=false
 await target.del(m);assert.equal(await text(m),null);await assert.rejects(target.del(p))
 for(const table of domains.documentTables)tables[table].clear()
 sourceItem(p,'{"original":"keep exactly"}');sourceItem('comments/live.json','[{"receipt":"synthetic"}]');sourceItem(m,Buffer.from([1,2,3,4]))
 // Fresh mode is explicit, requires accessible private destination, never
 // certifies a migration and does not touch the inaccessible source.
 process.env.AEMPY_STORAGE_BACKEND='supabase-fresh'
 sourceReadBlocked=true;const freshReads=sourceReads
 await assert.rejects(facade.get(p,{access:'private'}),/bucket unavailable/)
 bucketMade=true;databaseBlocked=true
 await assert.rejects(facade.get(p,{access:'private'}),/status unavailable/)
 databaseBlocked=false
 assert.equal(await facade.get(p,{access:'private'}),null)
 const freshPath='community/interest-library-v1.json'
 const newBadge=await facade.put(freshPath,'{"synthetic":[]}',privateOpts)
 assert.equal(await text(freshPath),'{"synthetic":[]}')
 await facade.put(freshPath,'{"synthetic":[1]}',{...privateOpts,allowOverwrite:true,ifMatch:newBadge.etag})
 await assert.rejects(facade.put(freshPath,'{}',{...privateOpts,allowOverwrite:true,ifMatch:newBadge.etag}),core.StorageConflict)
 assert.equal(tables.aempy_activity_records.size,1);assert.equal(tables[marker].size,0);assert.equal(sourceReads,freshReads);assert.equal(sourceWrites,0)
 databaseBlocked=true;await assert.rejects(facade.get(freshPath,{access:'private'}));databaseBlocked=false
 assert.equal(sourceReads,freshReads)
 tables.aempy_activity_records.clear();sourceReadBlocked=false
 process.env.AEMPY_STORAGE_BACKEND='vercel-readonly';await assert.rejects(facade.put(p,'{}',privateOpts));assert.equal(sourceWrites,0)
 sourceBlocked=true;await assert.rejects(migration.migrationInventory(),/inaccessible/);assert.equal(tables[doc].size,0);sourceBlocked=false
 const plan=await migration.migrationInventory();assert.equal(plan.objects,3)
 sourceReadBlocked=true;await assert.rejects(migration.migratePrivateStorage(plan.sourceDigest),/refusing/);assert.equal(tables[marker].size,0);sourceReadBlocked=false
 process.env.AEMPY_STORAGE_BACKEND='supabase';const reads=sourceReads;await assert.rejects(facade.get(p,{access:'private'}),/not been verified/);assert.equal(sourceReads,reads)
 process.env.AEMPY_STORAGE_BACKEND='vercel-readonly'
 await target.put(p,'{"wrong":true}',privateOpts)
 await assert.rejects(migration.migratePrivateStorage(plan.sourceDigest),/conflicting/);assert.equal(await text(p),'{"wrong":true}');assert.equal(tables[marker].size,0)
 for(const table of domains.documentTables)tables[table].clear()
 await migration.migratePrivateStorage(plan.sourceDigest)
 assert.equal(tables[marker].size,1);assert.equal(tables.aempy_post_records.size,1);assert.equal(tables.aempy_comment_records.size,1);assert.equal(tables[doc].size,0);assert.equal(files.size,1);assert.equal(await text(p),'{"original":"keep exactly"}');assert.equal(sourceFiles.size,3);assert.equal(sourceWrites,0)
 assert.equal(tables.aempy_post_records.get(p).updated_at,date.toISOString())
 process.env.AEMPY_STORAGE_BACKEND='supabase';const before=sourceReads;const blob=await facade.get(p,{access:'private'});assert.equal(await new Response(blob.stream).text(),'{"original":"keep exactly"}')
 await facade.put(p,'{"new":true}',{...privateOpts,allowOverwrite:true,ifMatch:blob.blob.etag});assert.equal(await text(p),'{"new":true}');assert.equal(sourceReads,before);assert.equal(sourceWrites,0)
 process.env.AEMPY_STORAGE_BACKEND='supabase-fresh';await assert.rejects(facade.get(p,{access:'private'}),/verified source inventory/);assert.equal(sourceWrites,0)
 console.log('Supabase storage tests passed: explicit fresh start,  atomic conditional writes, no overwrite, exact bytes, pagination, media, outage fail-closed, migration conflicts, source preservation, verified-only cutover.')
})().catch(e=>{console.error(e);process.exit(1)})
