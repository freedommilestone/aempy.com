const ts=require('typescript'),assert=require('node:assert/strict'),fs=require('fs')
const mocks={}
function load(path){
 const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 const out={};new Function('require','exports',code)(id=>id.endsWith("/security-rate-limit")?require("./security-rate-limit-fixture.cjs"):mocks[id]||require(id),out);return out
}
const model=load('lib/profile.ts')
assert.deepEqual(model.parseIdentity({username:' @Game_Fan ',displayName:' Game Fan '}),{username:'game_fan',displayName:'Game Fan'})
for(const user of ['admin','aempy','a b','12','x'.repeat(21),'équipe'])assert.equal(model.normalizedUsername(user),null)
for(const name of ['', '  ', 'a\n b','x'.repeat(41)])assert.equal(model.validDisplayName(name),null)
const rows=new Map([['other',{username:'taken',display_name:'Another'}]])
let user='owner'
function query(){
 let rowId,values,action='select'
 const q={select(){return q},eq(key,value){assert.equal(key,'user_id');rowId=value;return q},insert(value){action='insert';values=value;return q},update(value){action='update';values=value;return q},
  async maybeSingle(){
   if(action==='update'){assert.equal(rowId,user);const row=rows.get(rowId);if(!row)return {data:null,error:null};Object.assign(row,values)}
   return {data:rows.get(rowId)||null,error:null}
  },
  async single(){
   assert.equal(action,'insert');assert.equal(values.user_id,user)
   if([...rows.values()].some(row=>row.username===values.username))return{data:null,error:{code:'23505'}}
   rows.set(user,{username:values.username,display_name:values.display_name});return{data:rows.get(user),error:null}
  }}
 return q
}
mocks['../../lib/member']={memberContext:async()=>user?{user:{id:user},client:{from(name){assert.equal(name,'aempy_profiles');return query()}}}:null}
mocks['../../lib/profile']=model
mocks['../../lib/public-profile']={getPublicProfile:async()=>null,profileIdFromUser:id=>id}
mocks['../../lib/avatar']={avatarBytes:()=>null}
const api=load('app/profiles/route.ts')
const post=(body,origin='https://example.org')=>api.POST(new Request('https://example.org/profiles',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}))
const get=()=>api.GET(new Request('https://example.org/profiles'))
async function test(){
 assert.equal((await post({action:'claim',username:'abc',displayName:'XYZ'},'https://other.org')).status,403)
 user=null;assert.equal((await get()).status,401);user='owner'
 assert.deepEqual(await(await get()).json(),{profile:null})
 assert.equal((await post({action:'claim',username:'admin',displayName:'Fake'})).status,400)
 assert.equal((await post({action:'claim',username:'TaKeN',displayName:'Fake'})).status,409)
 assert.deepEqual(await(await post({action:'claim',username:'Real_Fan',displayName:'Real Fan',user_id:'other'})).json(),{profile:{username:'real_fan',displayName:'Real Fan'}})
 assert.deepEqual(await(await post({action:'claim',username:'new_handle',displayName:'New'})).json(),{profile:{username:'real_fan',displayName:'Real Fan'}})
 assert.deepEqual(await(await post({action:'display',displayName:'New Name',username:'fake',user_id:'other'})).json(),{profile:{username:'real_fan',displayName:'New Name'}})
 assert.equal((await post({action:'edit',username:'new_name',displayName:'New Display',channelName:'Original Channel',user_id:'other'})).status,200)
 assert.equal(rows.get('owner').channel_name,undefined,'legacy channel name is not edited')
 assert.deepEqual(model.parseIdentity({username:'only_handle',displayName:''}),{username:'only_handle',displayName:'only_handle'})
 assert.equal(rows.get('owner').username,'new_name')
 assert.equal((await post({action:'edit',username:'new_name',displayName:'New Display',channelName:'Original Channel',avatar:'not-an-image'})).status,400)
 assert.equal(rows.get('other').display_name,'Another')
 console.log('Profile validation and authenticated routes passed')
}
test()
