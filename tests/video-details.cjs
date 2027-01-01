const ts=require('typescript'),assert=require('node:assert/strict')
const id='abc12345678'
let actor='guest',admin=false
let data=JSON.stringify([{id,owner:require('crypto').createHash('sha256').update('owner').digest('hex'),reports:[]}])
const mock={
 '@/lib/private-storage':{get:async()=>({stream:data,blob:{etag:'abc'}}),put:async(_,body)=>{data=body}},
 'next/headers':{cookies:async()=>({get:()=>({value:actor}),set(){}})},
 '../../lib/member':{articleAuthor:async()=>undefined},
 '../../lib/studio-auth':{hasStudioSession:async()=>admin},
 '../../lib/paid-comments':{picks:new Set(['E3Huy2cdih0'])}
}
mock['../../lib/public-profile']={decorateProfiles:async posts=>posts,profileIdFromPost:()=>undefined}
mock['../../lib/age-session']={readAudience:()=> 'adult',adultMember:async()=>true}
const age={};new Function('exports',ts.transpileModule(require('fs').readFileSync('lib/age.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(age);mock['../../lib/age']=age
mock['../../lib/post-moderation']={ageSuitable:()=>undefined,readVisibility:async()=>({}),hiddenPost:(_id,legacy)=>legacy>=3}
mock['../../lib/curated-posts.json']=require('../lib/curated-posts.json')
const entertainment={}
new Function('exports',ts.transpileModule(require('fs').readFileSync('lib/entertainment.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(entertainment)
mock['../../lib/entertainment']=entertainment
mock['../../lib/media-directory']={mediaById:()=>undefined}
const identity={};new Function('exports',ts.transpileModule(require('fs').readFileSync('lib/post-identity.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(identity);mock['../../lib/post-identity']=identity
const links={};new Function('exports',ts.transpileModule(require('fs').readFileSync('lib/post-links.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(links);mock['../../lib/post-links']=links
const code=ts.transpileModule(require('fs').readFileSync('app/videos/route.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
const api={}
new Function('require','exports',code)(id=>id.endsWith("/security-rate-limit")?require("./security-rate-limit-fixture.cjs"):mock[id]||require(id),api)
const send=(fields={})=>api.POST(new Request('https://example.org/videos',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json'},body:JSON.stringify({id,action:'edit',description:'First\nSecond',tags:' #RPG, RPG, Xbox ',...fields})}))
async function test(){
 assert.equal((await send()).status,403)
 assert.equal((await send({id:'E3Huy2cdih0',action:'editPick'})).status,403)
 actor='owner'
 assert.equal((await send({description:'a'.repeat(5001)})).status,400)
 assert.equal((await send({tags:'t'.repeat(41)})).status,400)
 assert.equal((await send()).status,200)
 actor='guest'
 const [post]=await (await api.GET(new Request('https://example.org/videos'))).json()
 assert.equal(post.mine,false)
 assert.deepEqual(post.tags,['RPG','Xbox'])
 assert.equal(post.description,'First\nSecond')
 admin=true
 assert.equal((await send({id:'E3Huy2cdih0',action:'editPick'})).status,200)
 console.log('Ownership, validation and persistence passed')
}
test()
