// Mock private blob storage; no real support submissions or emails.
const ts=require('typescript'),assert=require('node:assert/strict')
const fs=require('fs'),store=new Map(),mock={}
let admin=false,configured=true
mock['server-only']={}
mock['@/lib/private-storage']={
 get:async path=>store.has(path)?{stream:store.get(path),blob:{etag:'v'}}:null,
 put:async(path,value,options)=>{assert.equal(options.access,'private');store.set(path,value)}
}
mock['../../../lib/studio-auth']={hasStudioSession:async()=>admin,loginConfigured:()=>configured}
function load(path){
 const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 const out={}
 new Function('require','exports',code)(id=>id.endsWith("/security-rate-limit")?require("./security-rate-limit-fixture.cjs"):mock[id]||require(id),out)
 return out
}
mock['../../../lib/support']=load('lib/support.ts')
const api=load('app/support/requests/route.ts')
const inbox=load('app/studio/support/route.ts')
const fields={topic:'account',email:'example@example.test',name:'Example',location:'',details:'Help with my account.<script>alert(1)</script>'}
const post=(body=fields,origin='https://example.org')=>api.POST(new Request('https://example.org/support/requests',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}))
const status=id=>api.GET(new Request('https://example.org/support/requests?id='+id))
const edit=(id,status,origin='https://example.org')=>inbox.POST(new Request('https://example.org/studio/support',{method:'POST',headers:{origin},body:new URLSearchParams({id,status})}))
async function test(){
 process.env.STUDIO_SESSION_SECRET='mock-only'
 assert.equal((await post(fields,'https://other.example')).status,403)
 assert.equal((await post({...fields,email:'not-email'})).status,400)
 assert.equal((await post({...fields,topic:'intimate',location:'https://www.aempy.com/watch/E3Huy2cdih0',attested:false})).status,400)
 assert.equal((await post({...fields,topic:'copyright',location:'https://unrelated.example'})).status,400)
 configured=false
 assert.equal((await post()).status,503)
 configured=true
 assert.equal((await post({...fields,topic:'developer',details:'Leaked credential aempy_post_'+ 'Z'.repeat(43)})).status,400)
 const dev=await post({...fields,topic:'developer',email:'developer@example.test',details:'POST /api/v1/posts returns 503 with a redacted response.'})
 assert.equal(dev.status,201)
 assert.equal((await (await status((await dev.json()).id)).json()).topic,undefined)
 const r=await post()
 assert.equal(r.status,201)
 const {id}=await r.json()
 assert.match(id,/^[a-f0-9-]{36}$/)
 const publicStatus=await(await status(id)).json()
 assert.equal(publicStatus.status,'new')
 for(const field of ['email','name','details','location','rateKey','topic'])assert.equal(publicStatus[field],undefined)
 assert.equal((await status('random')).status,404)
 assert.equal((await inbox.GET()).status,303)
 assert.equal((await edit(id,'resolved')).status,403)
 admin=true
 const html=await(await inbox.GET()).text()
 assert.ok(html.includes('example@example.test'))
 assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
 assert.ok(!html.includes('<script>alert(1)</script>'))
 assert.equal((await edit(id,'reviewing','https://other.example')).status,403)
 assert.equal((await edit(id,'reviewing')).status,303)
 assert.equal((await(await status(id)).json()).status,'reviewing')
 for(let i=0;i<7;i++)assert.equal((await post()).status,201)
 assert.equal((await post()).status,429)
 const safety=await post({...fields,topic:'intimate',location:'https://www.aempy.com/watch/E3Huy2cdih0',name:'Signed Example',details:'Mock removal request identifying the post.',attested:true})
 assert.equal(safety.status,201)
 assert.equal((await(await status((await safety.json()).id)).json()).status,'new')
 console.log('Private support intake, rate limit, removal request, public status, admin authorization and safe rendering tests passed.')
}
test()
