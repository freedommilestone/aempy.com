const ts=require('typescript'),assert=require('node:assert/strict')
let stored,studio=false,user,visitor='one',posts=[]
const mock={'../../lib/age-session':{memberAudience:async()=> 'adult'},'../../lib/age':{contentAllowed:()=>true},'../../lib/gallery-posts':{readPublicCatalog:async()=>({posts:[],available:true})},
 '@/lib/private-storage':{get:async path=>path.includes('subscriptions')&&stored?{stream:stored,blob:{etag:'v'}}:path.includes('videos')?{stream:JSON.stringify(posts)}:null,put:async(_,body)=>{stored=body}},
 'next/headers':{cookies:async()=>({get:()=>({value:visitor}),set(){}})},
 '../../lib/studio-auth':{hasStudioSession:async()=>studio},
 '@supabase/supabase-js':{createClient:()=>({auth:{getUser:async()=>({data:{user:{id:user}}})}})}
}
const identity={}
new Function('exports',ts.transpileModule(require('fs').readFileSync('lib/post-identity.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(identity)
mock['../../lib/post-identity']=identity
mock['../../lib/public-profile']={profileIdFromUser:id=>id,getPublicProfile:async()=>null,getProfilesByChannelKeys:async()=>new Map()}
mock['../../lib/profile-social']={changeProfileFollow:async()=>({status:200})}
const helper={}
new Function('exports',ts.transpileModule(require('fs').readFileSync('lib/channel-profile.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(helper)
mock['../../lib/channel-profile']=helper
mock['../../lib/post-moderation']={readVisibility:async()=>({}),hiddenPost:(_id,legacy)=>legacy>=3}
const noticeEvents={}
new Function('exports',ts.transpileModule(require('fs').readFileSync('lib/notification-events.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(noticeEvents)
mock['../../lib/notification-events']=noticeEvents
const code=ts.transpileModule(require('fs').readFileSync('app/subscriptions/route.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
const api={}
new Function('require','exports',code)(id=>id.endsWith("/security-rate-limit")?require("./security-rate-limit-fixture.cjs"):mock[id]||require(id),api)
async function send(action,value,legacy=[],name='Xbox',extra={}){
 const res=await api.POST(new Request('https://example.org/subscriptions',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json',...(user?{authorization:'Bearer test'}:{})},body:JSON.stringify({name,action,value,legacy,...extra})}))
 return res.ok?(await res.json()).channels.find(row=>row.channel===name):res.status
}
async function test(){
 assert.equal((await send('read',null,['Xbox'])).count,1)
 assert.equal((await send('follow',true)).count,1)
 visitor='two'
 assert.equal((await send('follow',true)).count,2)
 const privateRow=JSON.parse(stored).find(([name])=>name==='Xbox')[1];assert.equal(Object.keys(privateRow.noticeFollows).length,1);assert.equal((await send('read')).noticeFollows,undefined)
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
 user=id
 const hash=require('crypto').createHash('sha256').update('aempy-player:user:'+id).digest('hex')
 const name='Player '+hash.slice(0,7)
 const profile={bio:'Gaming creator',location:'Austin',links:['https://example.com'],showBio:true,showLocation:false,showLinks:true}
 assert.equal(await send('profile',profile,[],name),404)
 posts=[{channel:name,owner:'member:'+hash,article:true,reports:[]}]
 let own=await send('read',null,[],name,{accountOverview:true,profileChannel:name})
 assert.equal(own.managedByMe,true)
 own=await send('profile',profile,[],name,{profileChannel:name})
 assert.equal(own.profile.bio,'Gaming creator')
 assert.equal(own.profile.location,undefined)
 assert.equal(own.draft.location,'Austin')
 const publicFields={bio:'New public bio',location:'',website:'https://creator.example'}
 own=await send('public-profile',publicFields,[],name,{profileChannel:name})
 assert.equal(own.profile.bio,'New public bio')
 assert.equal(own.profile.location,undefined)
 assert.equal(own.draft.location,'Austin')
 assert.deepEqual(own.profile.links,['https://creator.example/'])
 assert.equal(await send('public-profile',{...publicFields,website:'https://a.example\nhttps://b.example'},[],name,{profileChannel:name}),400)
 own=await send('public-profile',{...publicFields,location:'Public city'},[],name,{profileChannel:name})
 assert.equal(own.profile.location,'Public city')
 assert.equal(await send('public-profile',publicFields,[],'Xbox',{profileChannel:'Xbox'}),403)
 user='another-account'
 assert.equal(await send('profile',profile,[],name),403)
 assert.equal(await send('public-profile',publicFields,[],name),403)
 assert.equal((await send('read',null,[],name,{profileChannel:name})).managedByMe,false)
 assert.equal((await send('read',null,[],name,{profileChannel:name})).draft,undefined)
 // A similarly named external video must not grant implicit ownership.
 user='different-account'
 const h=require('crypto').createHash('sha256').update('aempy-player:user:'+user).digest('hex')
 const conflicting='Player '+h.slice(0,7)
 posts.push({channel:conflicting,owner:'member:'+h,article:true,reports:[]},{channel:conflicting,owner:'external',article:false,reports:[]})
 assert.equal(await send('profile',profile,[],conflicting),403)
 console.log('Subscriptions passed')
}
test()
