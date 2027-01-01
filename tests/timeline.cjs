const ts=require('typescript'),assert=require('node:assert/strict')
const synced=[]
let stored,visitor='a',audience='adult',available=true,suitable=false
const mock={
 '@/lib/private-storage':{get:async()=>stored?{stream:stored,blob:{etag:'v'}}:null,put:async(_,data)=>{stored=data}},
 'next/server':{after:fn=>{void fn()}},
 '../../lib/saved-collections':{syncUserCollections:async uid=>{synced.push(uid)}},
 'next/headers':{cookies:async()=>({get:()=>({value:visitor}),set(){}})},
 '../../lib/member':{verifiedMember:async req=>req.headers.get('authorization')?{id:visitor}:null},
 '../../lib/public-profile':{profileIdFromUser:uid=>require('crypto').createHash('sha256').update(uid).digest('hex')},
 '../../lib/age-session':{readAudience:()=>audience},
 '../../lib/age':{contentAllowed:(_p,a)=>a==='adult'||suitable},
 '../../lib/gallery-posts':{readPublicCatalog:async()=>({available,posts:[{id:'E3Huy2cdih0',art:'mock'}]})},
 '../../lib/repost-discovery':{repostKey:p=>p.id},
 '../../lib/paid-comments':{subject:async id=>id==='E3Huy2cdih0'?{key:id,owner:false}:null}
}
const noticeEvents={}
new Function('exports',ts.transpileModule(require('fs').readFileSync('lib/notification-events.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(noticeEvents)
mock['../../lib/notification-events']=noticeEvents
const code=ts.transpileModule(require('fs').readFileSync('app/timeline/route.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
const api={}
new Function('require','exports',code)(id=>id.endsWith("/security-rate-limit")?require("./security-rate-limit-fixture.cjs"):mock[id]||require(id),api)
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
 assert.equal(linked.shares[0].profileId,JSON.parse(stored).shares[0].profileId)
 assert.equal((await send('repost',video,false)).shares.length,0)
 audience='teen';suitable=true;const teen=await send('repost',video,true,true);assert.equal(teen.shares.length,1);assert.ok(!JSON.parse(stored).shares[0].profileId);assert.equal((await send('repost',video,false)).shares.length,0)
 audience='adult'
 visitor='liker1';const first=await send('liked',video,true);assert.equal(first.totals[video].recentLikes,1);const at=Object.values(JSON.parse(stored).reactions[video].noticeLikes)[0]
 assert.equal((await send('liked',video,true)).totals[video].recentLikes,1)
 assert.equal((await send('liked',video,false)).totals[video].recentLikes,0)
 assert.equal((await send('liked',video,true)).totals[video].recentLikes,1)
 assert.equal(Object.values(JSON.parse(stored).reactions[video].noticeLikes)[0],at)
 const aged=JSON.parse(stored);aged.reactions[video].noticeLikes[first.me]=Date.now()-8*86400000;stored=JSON.stringify(aged)
 const old=await send('read');assert.equal(old.totals[video].liked,1);assert.equal(old.totals[video].recentLikes,0)
 await send('liked',video,false);assert.equal((await send('liked',video,true)).totals[video].recentLikes,0)
 visitor='liker2';const newLike=await send('liked',video,true);assert.equal(newLike.totals[video].liked,2);assert.equal(newLike.totals[video].recentLikes,1)
 assert.equal(newLike.totals[video].noticeLikes,undefined)
 for(const user of ['saver1','saver2','saver3']){visitor=user;const data=await send('videos',video,true);assert.equal(data.totals[video].noticeSaves,undefined);assert.equal(data.totals[video].noticeLikes,undefined);assert.equal(data.totals[video].savedAt,undefined)}
 assert.ok(synced.includes('a')&&synced.includes('saver1')&&synced.includes('saver3'));assert.ok(!synced.includes('liker1'))
 const savedAt=JSON.parse(stored).reactions[video].savedAt;assert.equal(Object.keys(savedAt).length,3);assert.ok(Object.values(savedAt).every(t=>t>0));visitor='saver3';const last=Object.values(savedAt).at(-1);await send('videos',video,true);assert.ok(Object.values(JSON.parse(stored).reactions[video].savedAt).includes(last))
 const milestone=JSON.parse(stored).reactions[video].noticeSaves[0]
 assert.equal(milestone.count,3);assert.equal(Object.keys(milestone).length,2);assert.ok(milestone.availableAt>Date.now())
 console.log('Timeline tests passed: verified, eligible public reposts, duplicate protection, follow independence, optional profile linkage and removal.')
}
test()
