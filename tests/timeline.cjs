const ts=require('typescript'),assert=require('node:assert/strict')
let stored,visitor='a',audience='adult',available=true,suitable=false
const mock={
 '@vercel/blob':{get:async()=>stored?{stream:stored,blob:{etag:'v'}}:null,put:async(_,data)=>{stored=data}},
 'next/headers':{cookies:async()=>({get:()=>({value:visitor}),set(){}})},
 '../../lib/member':{verifiedMember:async req=>req.headers.get('authorization')?{id:visitor}:null},
 '../../lib/public-profile':{profileIdFromUser:uid=>require('crypto').createHash('sha256').update(uid).digest('hex')},
 '../../lib/age-session':{readAudience:()=>audience},
 '../../lib/age':{contentAllowed:(_p,a)=>a==='adult'||suitable},
 '../../lib/gallery-posts':{readPublicCatalog:async()=>({available,posts:[{id:'E3Huy2cdih0',art:'mock'}]})},
 '../../lib/repost-discovery':{repostKey:p=>p.id},
 '../../lib/paid-comments':{subject:async id=>id==='E3Huy2cdih0'?{key:id,owner:false}:null}
}
const code=ts.transpileModule(require('fs').readFileSync('app/timeline/route.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
const api={}
new Function('require','exports',code)(id=>mock[id]||require(id),api)
async function send(action,id,value,publishProfile){
 const r=await api.POST(new Request('https://example.org/timeline',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json',authorization:'Bearer test'},body:JSON.stringify({action,id,value,publishProfile})}))
 return r.ok?r.json():r.status
}
async function test(){
 const video='E3Huy2cdih0'
 const a=await send('repost',video,true)
 assert.equal((await send('repost',video,true,true)).shares.length,1)
 assert.ok(!JSON.parse(stored).shares[0].profileId)
 assert.equal(await send('repost','invalid',true),400)
 assert.equal(await send('follow',a.me,true),400)
 visitor='b'
 const b=await send('follow',a.me,true)
 assert.deepEqual(b.following,[a.me])
 assert.equal((await send('repost',video,false)).shares.length,1)
 visitor='a'
 assert.deepEqual((await send('read')).following,[])
 assert.equal((await send('repost',video,false)).shares.length,0)
 audience='teen';assert.equal(await send('repost',video,true,true),403)
 audience='adult';available=false;assert.equal(await send('repost',video,true,true),503)
 available=true
 const linked=await send('repost',video,true,true);assert.equal(linked.shares.length,1)
 assert.ok(JSON.parse(stored).shares[0].profileId)
 assert.ok(!linked.shares[0].profileId)
 assert.equal((await send('repost',video,false)).shares.length,0)
 audience='teen';suitable=true;const teen=await send('repost',video,true,true);assert.equal(teen.shares.length,1);assert.ok(!JSON.parse(stored).shares[0].profileId);assert.equal((await send('repost',video,false)).shares.length,0)
 console.log('Timeline tests passed: verified, eligible public reposts, duplicate protection, follow independence, optional profile linkage and removal.')
}
test()
