// Private API tests without contacting production. Database state is synthetic.
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const store=new Map([['member-one','non_binary'],['member-two','female']])
let writes=0
const member={memberContext:async req=>{
 const id=req.headers.get('authorization')?.replace('Bearer ','')
 if(!['member-one','member-two'].includes(id))return null
 return {user:{id},client:{from(table){
  assert.equal(table,'aempy_account_gender')
  return {select(columns){assert.equal(columns,'gender');return {eq(k,value){assert.equal(k,'user_id');assert.equal(value,id);return {maybeSingle:async()=>({data:store.has(id)?{gender:store.get(id)}:null,error:null})}}}},
   upsert:async(row,options)=>{assert.equal(row.user_id,id);assert.deepEqual(options,{onConflict:'user_id'});assert.deepEqual(Object.keys(row).sort(),['gender','user_id']);store.set(id,row.gender);writes++;return {error:null}},
   delete(){return {eq:async(k,v)=>{assert.equal(k,'user_id');assert.equal(v,id);store.delete(id);writes++;return {error:null}}}}
  }
 }}}
}}
function load(file){
 const exports={},source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 new Function('require','exports',source)(name=>name.endsWith('/member')?member:name.endsWith('/gender')?load(path.resolve(path.dirname(file),name)+'.ts'):require(name),exports);return exports
}
const route=load('app/account/gender/route.ts')
const url='https://www.aempy.com/account/gender'
async function call(token,body,origin='https://www.aempy.com'){
 const options={headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{Origin:origin,'Content-Type':'application/json'})},...(body===undefined?{}:{method:'POST',body:typeof body==='string'?body:JSON.stringify(body)})}
 const r=body===undefined?await route.GET(new Request(url,options)):await route.POST(new Request(url,options))
 assert.equal(r.headers.get('cache-control'),'private, no-store');return {status:r.status,data:await r.json()}
}
;(async()=>{
 assert.equal((await call(null)).status,401)
 assert.deepEqual((await call('member-one')).data,{gender:'non_binary'})
 assert.deepEqual((await call('member-two')).data,{gender:'female'})
 assert.equal((await call('member-one',{accountId:'member-two',gender:'male'})).status,409)
 assert.equal((await call('member-one',{accountId:'member-one',gender:'bad'})).status,400)
 assert.equal((await call('member-one',{accountId:'member-one',gender:'male',public:true})).status,400)
 assert.equal((await call('member-one','{')).status,400)
 assert.equal((await call('member-one',{accountId:'member-one',gender:'male'},'https://other.example')).status,403)
 assert.equal(writes,0)
 assert.deepEqual((await call('member-one',{accountId:'member-one',gender:'another'})).data,{gender:'another'})
 assert.deepEqual((await call('member-one',{accountId:'member-one',gender:null})).data,{gender:null})
 assert.deepEqual((await call('member-one')).data,{gender:null})
 assert.deepEqual((await call('member-two')).data,{gender:'female'})
 assert.equal(writes,2)
 console.log('Private gender API passed: account-scoped read/write/clear, cross-account rejection, no public setting, origin/auth gates and no-store.')
})().catch(e=>{console.error(e);process.exit(1)})
