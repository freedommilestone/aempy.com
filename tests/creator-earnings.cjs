// Synthetic payment receipts and private, mocked storage only.
const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('fs'),crypto=require('crypto')
const mock={},storage=new Map(),threads=new Map()
const load=path=>{const out={};new Function('require','exports',ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(id=>mock[id]||require(id),out);return out}
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const owner=uid=>'member:'+hash('aempy-player:user:'+uid)
const profileIdFromUser=uid=>hash('aempy-public-profile:'+owner(uid).slice(7))
const actor='creator',profile=profileIdFromUser(actor),other=profileIdFromUser('supporter'),now=Date.now()
const post='Video000001-100',linked='Video000002-200',foreign='Video000003-300',hidden='Video000004-400',missing='Video000005-500',badge='badge:'+profile+':game:elden-ring:legacy'
let fail=false,adult=true,signed=true
mock['server-only']={}
mock['@/lib/private-storage']={get:async key=>{if(fail&&key==='community/videos.json')throw Error('outage');return storage.has(key)?{stream:storage.get(key),blob:{etag:'etag'}}:null},put:async(key,value)=>storage.set(key,value)}
mock['./profile']=load('lib/profile.ts')
mock['./public-profile']={profileIdFromUser}
mock['./post-identity']=load('lib/post-identity.ts')
mock['./post-moderation']={readVisibility:async()=>({}),hiddenPost:id=>id==='Video000004'}
mock['./paid-comments']={read:async key=>({thread:{entries:threads.get(key)||[]}})}
mock['./comment-notices']={readCommentNotices:async()=>({entries:notices})}
mock['./earnings-ledger']=load('lib/earnings-ledger.ts')
const ledger=mock['./earnings-ledger']
const api=load('lib/creator-earnings.ts')
mock['../../../lib/creator-earnings']=api
mock['../../../lib/age']=load('lib/age.ts')
mock['../../../lib/member']={memberContext:async()=>signed?{user:{id:actor},client:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{birth_date:adult?'1990-02-28':'2011-02-28'}})})})})}}:null}
const route=load('app/account/earnings/route.ts')
const notices=[]
function receipt(key,id,amount,{live=true,actor=other,ownerReply=false}={}){
 const r=hash(id);notices.push({key,id:r,actor,at:now-1000})
 const entries=threads.get(key)||[];entries.push({receipt:r,live,amount,ownerReply});threads.set(key,entries);return r
}
async function run(){
 storage.set('community/videos.json',JSON.stringify([
 {id:'Video000001',created:100,owner:owner(actor),channel:'Player',title:'Creator video'},
 {id:'Video000002',created:200,owner:'browser-owned',accountOwner:owner(actor),channel:'Legacy',title:'Linked video'},
 {id:'Video000003',created:300,owner:owner('someone-else'),channel:'Other',title:'Unrelated'},
 {id:'Video000004',created:400,owner:owner(actor),channel:'Player',title:'Hidden title'},
 ]))
 const r=receipt(post,'one',1000)
 receipt(post,'test',2000,{live:false});receipt(post,'self',500,{actor:profile});receipt(post,'reply',500,{ownerReply:true})
 receipt(linked,'linked',300);receipt(foreign,'foreign',400);receipt(hidden,'hidden',200);receipt(badge,'badge',500)
 await ledger.recordCreatorEarning(profile,{receipt:r,thread:post,at:now-1000,gross:1000,share:700})
 await ledger.recordCreatorEarning(profile,{receipt:r,thread:post,at:now-1000,gross:1000,share:700})
 await ledger.recordCreatorEarning(profile,{receipt:hash('removed'),thread:missing,at:now-1000,gross:200,share:140})
 const result=await api.creatorEarnings(actor,now)
 assert.equal(result.gross,2200);assert.equal(result.estimated,1540);assert.equal(result.comments,5);assert.equal(result.earningItems,5)
 assert.equal(result.daily.length,30);assert.equal(result.daily.reduce((n,d)=>n+d.estimated,0),1540)
 assert.equal(result.partial,false);process.env.AEMPY_STORAGE_BACKEND='supabase-fresh';assert.equal((await api.creatorEarnings(actor,now)).partial,true);delete process.env.AEMPY_STORAGE_BACKEND;assert(!JSON.stringify(result).includes('Hidden title'));assert(!JSON.stringify(result).includes(r))
 assert(result.top.some(x=>x.title==='Unavailable post'));assert(result.top.some(x=>x.title==='Restricted post'))
 assert.equal((await api.creatorEarnings('other',now)).gross,0)
 fail=true;assert.equal((await api.creatorEarnings(actor,now)).partial,true);fail=false
 const req=new Request('https://example.test/account/earnings?profile='+other)
 const response=await route.GET(req);assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.equal((await response.json()).gross,2200)
 adult=false;assert.equal((await route.GET(req)).status,403);signed=false;assert.equal((await route.GET(req)).status,401)
 console.log('Creator earnings tests passed: confirmed live receipts only, receipt deduplication, badges, hidden/deleted/linked content, self/test exclusion, partial data, account isolation and age guard.')
}
run().catch(e=>{console.error(e);process.exit(1)})
