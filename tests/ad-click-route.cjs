const ts=require('typescript'),fs=require('fs'),assert=require('node:assert/strict')
const crypto=require('node:crypto')
let stored='',visitor='browser-a',adult=true
const secret='synthetic-test-secret'
process.env.STUDIO_SESSION_SECRET=secret
const mock={'@/lib/private-storage':{get:async()=>stored?{stream:stored,blob:{etag:'v'}}:null,put:async(_,v)=>{stored=v}},'../../lib/age-session':{readAudience:()=>adult?'adult':'guest',adultMember:async()=>false},'next/headers':{cookies:async()=>({get:()=>({value:visitor}),set(){}})},'../../lib/paid-comments':{subject:async()=>null},'../../lib/member':{verifiedMember:async()=>null}}
function load(path){const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,api={};new Function('require','exports',code)(id=>id.endsWith("/security-rate-limit")?require("./security-rate-limit-fixture.cjs"):mock[id]||require(id),api);return api}
mock['./payment-integrity']=mock['../../../lib/payment-integrity']=load('lib/payment-integrity.ts')
const boosts=mock['../../lib/boosts']=load('lib/boosts.ts'),route=load('app/boosts/route.ts')
const base='https://www.aempy.com',send=(input,origin=base)=>route.POST(new Request(base+'/boosts',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(input)}))
async function run(){
 const ad={title:'Indie game',sponsor:'Owner',pitch:'Try the game.',theme:'forest',url:'https://studio.itch.io/game'}
 await boosts.activate({id:'fixture',mode:'payment',status:'complete',currency:'usd',amount_total:200,payment_status:'paid',metadata:{...ad,key:'game-'+crypto.randomUUID(),owner:'fixture',quantity:'250',product:'aempy-game-ad'}})
 const response=await route.GET(new Request(base+'/boosts?placement=games'));const [ticket]=(await response.json()).active
 assert.ok(ticket.proof)
 assert.equal((await send({action:'click',...ticket},'https://evil.example')).status,403)
 adult=false;assert.equal((await send({action:'click',...ticket})).status,403);adult=true
 assert.equal((await send({action:'click',...ticket,proof:'0'.repeat(64)})).status,403)
 visitor='other-browser';assert.equal((await send({action:'click',...ticket})).status,403);visitor='browser-a'
 assert.deepEqual(await (await send({action:'click',...ticket})).json(),{counted:true})
 assert.deepEqual(await (await send({action:'click',...ticket})).json(),{counted:false})
 assert.equal((await boosts.progress('fixture')).remaining,250)
 assert.equal(JSON.parse(stored)[0].clicks.count,1)
 const old=Date.now()-3601000,t={...ticket,issued:old,proof:crypto.createHmac('sha256',secret).update(JSON.stringify(['placement',visitor,ticket.campaign,ticket.key,old])).digest('hex')}
 assert.equal((await send({action:'click',...t})).status,403)
 console.log('Game-ad click ticket: guest, CSRF, forged signature, browser mismatch and expiration blocked; verified click deduped without spending impressions.')
}
run().catch(e=>{console.error(e);process.exit(1)})
