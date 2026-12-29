const ts=require('typescript'),assert=require('node:assert/strict'),fs=require('node:fs')
const code=ts.transpileModule(fs.readFileSync('lib/account-hub.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
const model={};new Function('exports',code)(model)
const picks=JSON.parse(fs.readFileSync('public/gallery/picks.json','utf8'))
const post={id:'Article0001',title:'Guide',channel:'Player player1',game:'Elden Ring',category:'Articles',created:100,article:true,mine:true}
const shared={id:'Video000001',title:'Clip',channel:'Other',game:'Elden Ring',category:'Gameplay',created:200,mine:true}
const managed={id:'Video000002',title:'Managed',channel:'Managed',game:'Elden Ring',category:'Gameplay',created:300}
const posts=model.catalog([post,shared,managed],picks)
assert.equal(posts.length,14)
assert.equal(model.catalog([{...picks[0],title:'Updated'}],picks)[0].title,'Updated')
assert.equal(model.postHref(post),'/articles/Article0001')
assert.equal(model.postHref(shared),'/watch/Video000001')
assert.equal(model.channelHref('Team A& B'),'/channel/@Team%20A%26%20B')
const channels=[{channel:'Managed',count:3,managedByMe:true,following:false},{channel:'Other',count:0,following:false}]
const own=model.creatorPosts(posts,channels,'Player player1')
assert.deepEqual(own.map(p=>p.id),[post.id,managed.id])
const reactions={[model.postKey(post)]:{liked:2,videos:1,myLike:true},[model.postKey(managed)]:{liked:5,videos:2,mySave:true}}
assert.deepEqual(model.aggregate(own,reactions,{[managed.id]:12}),{posts:2,videos:1,views:12,likes:7,saves:3})
assert.deepEqual(model.aggregate(own,null,null),{posts:2,videos:1,views:null,likes:null,saves:null})
const history={opened:[post.id,shared.id],watched:[shared.id],liked:[],videos:[]}
assert.deepEqual(model.byHistory(posts,history.opened).map(p=>p.id),[shared.id,post.id])
assert.deepEqual(model.selection(posts,reactions,history,'liked').map(p=>p.id),[post.id])
assert.deepEqual(model.selection(posts,reactions,history,'videos').map(p=>p.id),[managed.id])
assert.deepEqual(model.readHistory({getItem:key=>key==='aempy-test-opened'?JSON.stringify([post.id,'<bad>']):key==='aempy-other-watched'?JSON.stringify([shared.id]):null},'test').opened,[post.id])
assert.deepEqual(model.readHistory({getItem:()=>'{bad'},'test').watched,[])
assert.ok(fs.readFileSync('public/gallery/videos.html','utf8').includes('<!--curated-picks-->'))
assert.ok(picks.every(p=>fs.readFileSync('lib/paid-comments.ts','utf8').includes(p.id)))
console.log('Account hub: catalog, account ownership, metrics, private history passed')
