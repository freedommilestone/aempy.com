// Exercise the real route with verified/synthetic identities and private storage.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),sharp=require('sharp')
const id='a'.repeat(64),other='b'.repeat(64),records=new Map()
const source=fs.readFileSync('app/profile-cover/[id]/route.ts','utf8'),out={}
const modules={
 '../../../lib/private-storage':{get:async key=>records.has(key)?{stream:JSON.stringify(records.get(key))}:null,put:async(key,body,options)=>{assert.equal(options.access,'private');records.set(key,JSON.parse(body))}},
 '../../../lib/public-profile':{getPublicProfile:async x=>x===id||x===other?{publicId:x}:null,profileIdFromUser:uid=>uid},
 '../../../lib/profile':{validPublicId:x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)},
 '../../../lib/member':{memberContext:async req=>req.headers.has('authorization')?{user:{id:req.headers.get('authorization')}}:null},
 '../../../lib/security-rate-limit':{apiRateGuard:async()=>null,readBoundedJson:async(req,max)=>{const text=await req.text();return text.length>max?new Response('',{status:413}):JSON.parse(text)}}
}
new Function('require','exports',ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>modules[name]||require(name),out)
const req=(target,auth,cover,origin='https://www.aempy.com')=>new Request('https://www.aempy.com/profile-cover/'+target,{method:'POST',headers:{origin,'content-type':'application/json',...(auth?{authorization:auth}:{})},body:JSON.stringify({cover})})
const params=id=>({params:Promise.resolve({id})})
;(async()=>{
 const jpeg=(await sharp({create:{width:1000,height:400,channels:3,background:'#38584b'}}).jpeg().toBuffer()).toString('base64')
 assert.equal((await out.POST(req(id,null,jpeg),params(id))).status,401)
 assert.equal((await out.POST(req(id,other,jpeg),params(id))).status,403)
 assert.equal((await out.POST(req(id,id,jpeg,'https://evil.example'),params(id))).status,403)
 assert.equal(records.size,0)
 assert.equal((await out.POST(req(id,id,'/9j/'+ 'A'.repeat(80)),params(id))).status,400)
 assert.equal((await out.POST(req(id,id,jpeg),params(id))).status,200)
 const stored=records.get('profile-covers/'+id+'.json');assert.ok(stored.jpeg)
 const get=await out.GET(new Request('https://www.aempy.com/profile-cover/'+id),params(id));assert.equal(get.status,200);assert.equal(get.headers.get('content-type'),'image/jpeg');assert.equal(get.headers.get('x-content-type-options'),'nosniff');const meta=await sharp(Buffer.from(await get.arrayBuffer())).metadata();assert.equal(meta.width,1000);assert.equal(meta.height,400)
 assert.equal((await out.POST(req(id,id,null),params(id))).status,200);assert.equal(records.get('profile-covers/'+id+'.json').jpeg,null)
 assert.equal((await out.GET(new Request('https://www.aempy.com/profile-cover/'+id),params(id))).status,404)
 console.log('Cover route: ownership, origin, valid re-encoded JPEG, private storage, removal passed.')
})().catch(e=>{console.error(e);process.exitCode=1})
