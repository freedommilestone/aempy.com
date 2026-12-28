const ts=require('typescript'),assert=require('node:assert/strict')
let stored,studio=false,user,visitor='one'
const mock={
 '@vercel/blob':{get:async path=>path.includes('subscriptions')&&stored?{stream:stored,blob:{etag:'v'}}:null,put:async(_,body)=>{stored=body}},
 'next/headers':{cookies:async()=>({get:()=>({value:visitor}),set(){}})},
 '../../lib/studio-auth':{hasStudioSession:async()=>studio},
 '@supabase/supabase-js':{createClient:()=>({auth:{getUser:async()=>({data:{user:{id:user}}})}})}
}
const code=ts.transpileModule(require('fs').readFileSync('app/subscriptions/route.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
const api={}
new Function('require','exports',code)(id=>mock[id]||require(id),api)
async function send(action,value,legacy=[]){
 const res=await api.POST(new Request('https://example.org/subscriptions',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json',...(user?{authorization:'Bearer test'}:{})},body:JSON.stringify({name:'Xbox',action,value,legacy})}))
 return res.ok?(await res.json()).channels[0]:res.status
}
async function test(){
 assert.equal((await send('read',null,['Xbox'])).count,1)
 assert.equal((await send('follow',true)).count,1)
 visitor='two'
 assert.equal((await send('follow',true)).count,2)
 assert.equal((await send('follow',false)).count,1)
 assert.equal((await send('read')).visible,false)
 assert.equal(await send('visibility',true),403)
 const id='12345678-1234-1234-1234-123456789012'
 assert.equal(await send('manager',id),403)
 studio=true
 await send('manager',id)
 studio=false
 assert.equal(await send('visibility',true),403)
 user=id
 assert.equal((await send('visibility',true)).visible,true)
 user=undefined
 const row=await send('read')
 assert.equal(row.visible,true)
 assert.equal(row.manager,undefined)
 assert.equal(row.members,undefined)
 console.log('Subscriptions passed')
}
test()
