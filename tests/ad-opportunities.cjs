const ts=require('typescript'),assert=require('node:assert/strict'),fs=require('fs')
const now=Date.UTC(2027,0,20,13),day=86400000,at=Date.UTC(2027,0,20),docs=new Map()
let catalog,fail=false
function load(file,mock={}){
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;const exp={};new Function('require','exports',code)(id=>mock[id]||require(id),exp);return exp
}
const view=load('lib/viewer-growth.ts')
let store={Video000001:['oldhash']}
const key='Video000001-123'
assert.deepEqual(view.recordNewViewer(store,'Video000001',key,'oldhash',at-16*day),{count:1,changed:false})
assert.equal(view.growthData(store),null)
view.recordNewViewer(store,'Video000001',key,'initial',at-16*day)
for(let i=0;i<12;i++)view.recordNewViewer(store,'Video000001',key,'previous'+i,at-10*day)
for(let i=0;i<30;i++)view.recordNewViewer(store,'Video000001',key,'recent'+i,at-3*day)
view.recordNewViewer(store,'Video000001',key,'recent0',at-2*day)
view.recordNewViewer(store,'Video000001',key,'today',at+1000)
assert.deepEqual(view.observedViewWindows(store,key,at-20*day,now),{recent:30,prior:12})
assert.equal(view.observedViewWindows(store,key,at-8*day,now),null)
assert.deepEqual(view.lifetimeViews(store),{Video000001:45})
assert.ok(!JSON.stringify(view.lifetimeViews(store)).includes('oldhash'))
assert.equal(view.observedViewWindows({Video000001:['oldhash']},key,0,now),null)
const mk=(id,extra={})=>({id,title:'Creator post '+id,channel:'Creator',profileId:'a'.repeat(64),game:'A game',category:'Gameplay',created:at-20*day,ageSuitable:true,...extra})
const video=mk('Video000001',{created:123}),another=mk('Video000002'),hidden=mk('Video000003',{ageSuitable:false}),sample=mk('Video000004',{art:'/sample',profileId:undefined})
const posts=[video,another,hidden,sample,...Array.from({length:6},(_,i)=>mk('Comment000'+i))]
const likes={liked:Array.from({length:20},(_,i)=>'actor'+i),noticeLikes:Object.fromEntries(Array.from({length:20},(_,i)=>['actor'+i,i<5?at-10*day:at-3*day]))}
const reactions={[key]:{liked:['verified1','verified2','verified3','verified4','verified5']},[another.id+'-'+another.created]:likes}
const mock={'server-only':{},'@/lib/private-storage':{get:async p=>{if(fail)throw Error('outage');return docs.has(p)?{stream:JSON.stringify(docs.get(p))}:null},list:async()=>({blobs:posts.map(p=>({pathname:'comments/'+p.id+'-'+p.created+'.json'})),hasMore:false})},'./gallery-posts':{readPublicCatalog:async()=>catalog,postPath:p=>(p.article?'/articles/':'/watch/')+p.id},'./age':{contentAllowed:p=>p.ageSuitable===true},'./repost-discovery':{repostKey:p=>p.id+'-'+p.created},'./public-comments':{searchThreadKey:p=>p.id+'-'+p.created},'./boosts':{plans:{250:200,1000:700,2500:1500},enabled:()=>false,gameEnabled:()=>false},'./paid-comments':{read:async k=>({thread:docs.get('comments/'+k+'.json')||{price:0,entries:[]}})},'./viewer-growth':view}
const opp=load('lib/ad-opportunities.ts',mock)
assert.deepEqual(opp.likeWindows(likes,at-20*day,now),{recent:15,prior:5})
let v=opp.videoSignals([video,another],{reactions},store,now)
assert.equal(v[0].signal,'Verified like growth');assert.equal(v[0].growthPercent,200);assert.equal(v[1].signal,'New-browser view growth')
assert.equal(opp.videoSignals([video],{reactions:{}},store,now).length,0)
assert.equal(opp.strongGrowth({prior:0,recent:100},5,10),false)
assert.equal(opp.likeWindows({liked:[],noticeLikes:Object.fromEntries(Array.from({length:200},(_,i)=>['a'+i,at-3*day]))},0,now),null)
assert.equal(opp.commentSignals([{post:video,price:100,recentPaid:100,demand:100}]).length,0)
const peers=posts.slice(-6).map((p,i)=>({post:p,price:i===0?100:300,recentPaid:i===0?4:0,demand:0}))
assert.equal(opp.commentSignals(peers).length,1);assert.equal(opp.commentSignals(peers)[0].peerMedianCents,300)
assert.ok(!JSON.stringify(v).includes('actor'))
// Production-like, authenticated projection with fresh storage and a synthetic fixture.
async function run(){
 const real=Date.now();const d=Math.floor(real/day)*day;const livePosts=posts.map(p=>({...p,created:d-20*day}))
 catalog={available:true,moderationAvailable:true,posts:livePosts,community:livePosts.filter(p=>!p.art)}
 const likeData=Object.fromEntries(Array.from({length:20},(_,i)=>['verified'+i,i<5?d-day*10:d-day*3]))
 docs.set('community/reposts.json',{reactions:{[livePosts[1].id+'-'+livePosts[1].created]:{liked:Object.keys(likeData),noticeLikes:likeData}}})
 docs.set('community/viewers.json',{})
 docs.set('community/boosts-live.json',[{remaining:20,ad:{title:'unpublished irrelevant'},owner:'privateowner'}])
 for(const [i,p] of livePosts.slice(-6).entries())docs.set('comments/'+p.id+'-'+p.created+'.json',{price:i===0?100:300,entries:i===0?Array.from({length:4},()=>({live:true,name:'private comment actor',message:'private comment body',amount:100,created:real-day})):[]})
 // Use a corrected mock listing for this date.
 mock['@/lib/private-storage'].list=async()=>({blobs:livePosts.map(p=>({pathname:'comments/'+p.id+'-'+p.created+'.json'})),hasMore:true})
 process.env.AEMPY_STORAGE_BACKEND='supabase-fresh';delete process.env.AEMPY_PAYMENT_HISTORY_RECONCILED
 const report=await opp.advertiserOpportunities()
 assert.equal(report.auction,false);assert.equal(report.packages[0].cpmCents,600)
 assert.equal(report.placements[0].activeCampaigns,null);assert.equal(report.placements[0].checkoutAvailable,false)
 assert.ok(report.videos.length>=1);assert.equal(report.comments.length,1);assert.equal(report.commentPartial,true)
 assert.ok(!JSON.stringify(report).includes('privateowner'));assert.ok(!JSON.stringify(report).includes('private comment'));assert.ok(!JSON.stringify(report).includes(hidden.id))
 console.log('Ad opportunities: atomic unique view history, equal complete windows, verified likes, minimum samples, peer median, no auction claims, checkout gates and aggregate privacy passed.')
}
run().catch(e=>{console.error(e);process.exit(1)})
