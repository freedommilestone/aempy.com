const ts=require('typescript'),fs=require('fs'),assert=require('node:assert/strict')
process.env.STUDIO_SESSION_SECRET='synthetic-comment-cursor-secret'
const id='a'.repeat(64),other='b'.repeat(64),p={id:'MockVideo01',title:'Visible game post',created:100},hidden={id:'MockVideo02',title:'Hidden post',created:200}
const entry={profileId:id,live:true,name:'Member',message:'Public comment',created:1000,receipt:'private-payment-receipt',amount:100}
const paths=['comments/MockVideo01-100.json','comments/MockVideo02-200.json','comments/badge:private.json','comments-test/MockVideo01-100.json']
const data=new Map([[paths[0],{entries:[entry,{...entry,profileId:other,message:'other author'},{...entry,paymentHeld:true,message:'held comment'},{...entry,live:undefined,message:'demo comment'},{...entry,name:'',message:'hidden comment'},...Array.from({length:44},(_,i)=>({...entry,message:'Public '+i,created:2000+i}))]}]])
const reads=[]
const modules={
 '../../../../lib/security-rate-limit':{apiRateGuard:async()=>null},
 '../../../../lib/age-session':{readAudience:r=>r.headers.get('x-test-audience')||'guest'},
 '../../../../lib/profile':{validPublicId:x=>/^[a-f0-9]{64}$/.test(x)},
 '../../../../lib/public-profile':{getPublicProfile:async x=>[id,other].includes(x)?{publicId:x}:null},
 '../../../../lib/gallery-posts':{readPublicCatalog:async()=>({available:true,posts:[p]}),postPath:p=>'/watch/'+p.id},
 '../../../../lib/age':{contentAllowed:()=>true},
 '../../../../lib/public-comments':{searchThreadKey:p=>p.id+'-'+p.created},
 '../../../../lib/private-storage':{get:async path=>{reads.push(path);return data.has(path)?{stream:JSON.stringify(data.get(path))}:null},list:async args=>{assert.equal(args.prefix,'comments/');return {blobs:paths.map(pathname=>({pathname})),hasMore:false}}}
}
const out={};new Function('require','exports',ts.transpileModule(fs.readFileSync('app/profile/[id]/comments/route.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>modules[name]||require(name),out)
const request=(audience='adult',query='',target=id,bearer=true)=>out.GET(new Request('https://www.aempy.com/profile/'+target+'/comments'+query,{headers:{'x-test-audience':audience,...(bearer?{authorization:'Bearer test'}:{})}}),{params:Promise.resolve({id:target})})
;(async()=>{
 assert.equal((await request('guest')).status,403);assert.equal((await request('teen')).status,403);assert.equal((await request('adult','',id,false)).status,403);assert.equal(reads.length,0)
 const first=await request();assert.equal(first.status,200);assert.equal(first.headers.get('x-robots-tag'),'noindex, nofollow');const page=await first.json();assert.equal(page.entries.length,40);assert.ok(page.nextCursor);assert.ok(!page.nextCursor.includes('comments'));assert.ok(!JSON.stringify(page).includes('private-payment-receipt'));assert.ok(!JSON.stringify(page).includes('other author'));assert.ok(!JSON.stringify(page).includes('held comment'));assert.ok(!JSON.stringify(page).includes('demo comment'));assert.ok(!JSON.stringify(page).includes('hidden comment'));assert.deepEqual(reads,[paths[0]]);assert.equal(page.entries[0].href,'/watch/MockVideo01?comments=MockVideo01')
 const second=await request('adult','?cursor='+page.nextCursor);const remaining=await second.json();assert.equal(remaining.entries.length,5);assert.equal(remaining.nextCursor,null);assert.ok(remaining.entries.some(e=>e.message==='Public comment'))
 assert.equal((await request('adult','?cursor='+page.nextCursor,other)).status,400)
 console.log('Profile comments: author matching, adult-only, no test/held/hidden or private receipts, bounded pagination and opaque cursor passed.')
})().catch(e=>{console.error(e);process.exitCode=1})
