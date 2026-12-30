const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const cache=new Map(),db=new Map(),uid='test-user';let member=true,admin=false,birth=null,etag=0
const origin='https://www.aempy.com',now=Date.now(),token='test.'+Buffer.from(JSON.stringify({exp:Math.floor(now/1000)+3600})).toString('base64url')+'.test'
const row={id:'AdultPost01',title:'Mature original',channel:'Test channel',game:'Elden Ring',category:'Gameplay',created:now,description:'Unreviewed post',owner:'private-owner',reports:[]}
db.set('community/videos.json',JSON.stringify([row]))
const client={from(name){assert.equal(name,'aempy_birthdays');let insert;return {select(){return this},eq(key,value){assert.equal(key,'user_id');assert.equal(value,uid);return this},maybeSingle:async()=>({data:birth?{birth_date:birth}:null}),insert(data){assert.equal(data.user_id,uid);insert=data;return this},single:async()=>{if(birth)return {error:{code:'23505'}};birth=insert.birth_date;return {data:{birth_date:birth}}}}}}
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file)
 const out={};cache.set(file,out)
 new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>{
 if(name==='server-only')return {}
 if(name==='@/lib/private-storage')return {get:async k=>db.has(k)?{stream:db.get(k),blob:{etag:String(etag)}}:null,put:async(k,v)=>{db.set(k,v);etag++}}
 if(name==='next/headers')return {cookies:async()=>({get:()=>undefined,set(){}})}
 if(name.endsWith('/member'))return {memberContext:async req=>member&&req.headers.has('authorization')?{user:{id:uid},client}:null,articleAuthor:async()=>undefined,verifiedProfile:async()=>null}
 if(name.endsWith('/studio-auth'))return {hasStudioSession:async()=>admin}
 if(name.startsWith('.')){const a=path.resolve(path.dirname(file),name);return a.endsWith('.json')?require(a):load(a+'.ts')}
 return require(name)
 },out);return out
}
const model=load('lib/age.ts'),session=load('lib/age-session.ts'),api=load('app/age/route.ts'),feed=load('lib/gallery-feed.ts'),videos=load('app/videos/route.ts'),comments=load('app/comments/route.ts'),mod=load('lib/post-moderation.ts'),sitemap=load('app/sitemap.xml/route.ts')
const request=(method='GET',body,headers={})=>new Request(origin+'/age',{method,headers:{origin,'content-type':'application/json',authorization:'Bearer '+token,...headers},...(body?{body:JSON.stringify(body)}:{})})
const bound=cookie=>new Request(origin+'/',{headers:{cookie:'aempy_age_session='+cookie}})
const dateYearsAgo=n=>new Date(Date.UTC(new Date().getUTCFullYear()-n,0,1)).toISOString().slice(0,10)
process.env.STUDIO_SESSION_SECRET='test-only'
;(async()=>{
 assert.equal(model.ageAt('2024-02-30'),null);assert.equal(model.ageAt('2013-12-30',new Date('2026-12-29')),12);assert.equal(model.ageAt('2008-12-29',new Date('2026-12-29')),18)
 assert.deepEqual(await (await api.GET(request())).json(),{status:'required'})
 assert.equal((await api.POST(request('POST',{birthDate:dateYearsAgo(8)}))).status,403);assert.equal(birth,null)
 let res=await api.POST(request('POST',{birthDate:dateYearsAgo(15),user_id:'imposter'}))
 assert.equal(res.status,200);assert.deepEqual(await res.json(),{status:'teen'})
 assert.ok(/HttpOnly; Secure; SameSite=Lax/.test(res.headers.get('set-cookie')))
 const teenCookie=res.headers.get('set-cookie').split(';')[0].split('=')[1]
 assert.equal(session.readAudience(bound(teenCookie)),'teen')
 assert.equal(session.readAudience(bound(teenCookie+'x')),'guest')
 assert.equal(session.readAudience(bound(teenCookie),Date.now()+1800001),'guest')
 assert.equal(session.readAudience(new Request(origin,{headers:{cookie:'aempy_age_session='+teenCookie,authorization:'Bearer wrong'}})),'guest')
 assert.deepEqual(await (await api.POST(request('POST',{birthDate:'1990-01-01'}))).json(),{status:'teen'});assert.notEqual(birth,'1990-01-01')
 const restricted=async audience=>{const r=await feed.galleryFeed({kind:'watch',id:row.id,audience}),html=await r.text();assert.equal(r.status,403);assert.ok(!html.includes('Mature original')&&!html.includes('youtube-nocookie.com/embed/'+row.id));assert.ok(r.headers.get('cache-control').includes('no-store'))}
 await restricted('guest');await restricted('teen')
 assert.equal((await feed.galleryFeed({kind:'watch',id:row.id,audience:'adult'})).status,200)
 const readVideos=async(cookie)=>await (await videos.GET(new Request(origin+'/videos?catalog=1',{headers:cookie?{cookie:'aempy_age_session='+cookie}:{}}))).json()
 assert.equal((await readVideos()).length,3);assert.ok(!(await readVideos(teenCookie)).some(p=>p.id===row.id))
 const updates=async(cookie)=>await(await videos.GET(new Request(origin+'/videos?updates=1',{headers:cookie?{cookie:'aempy_age_session='+cookie}:{}}))).json()
 assert.equal((await updates()).entries.length,3);assert.ok(!(await updates(teenCookie)).entries.some(p=>p.id===row.id));assert.ok(!(await updates()).entries.some(p=>p.id==='E3Huy2cdih0'))
 const sendComment=async(cookie,action)=>comments.POST(new Request(origin+'/comments',{method:'POST',headers:{'content-type':'application/json',origin,cookie:'aempy_age_session='+cookie,authorization:'Bearer '+token},body:JSON.stringify({id:row.id,action})}))
 assert.deepEqual(await(await sendComment(teenCookie,'preview')).json(),{ageRestricted:true,enabled:false})
 assert.equal((await sendComment(teenCookie,'checkout')).status,403)
 assert.equal((await videos.POST(new Request(origin+'/videos',{method:'POST',headers:{origin,'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({action:'post',id:'NewVideo001'})}))).status,403)
 // Private age approval must be version-matched. Test storage function; admin route separately enforces auth.
 assert.equal(await mod.reviewReportedPost(row.id,'age-teen',''),false)
 assert.equal(await mod.reviewReportedPost(row.id,'age-teen','Reviewed test source'),true)
 assert.ok((await readVideos(teenCookie)).some(p=>p.id===row.id));assert.ok((await updates(teenCookie)).entries.some(p=>p.id===row.id));assert.equal((await feed.galleryFeed({kind:'watch',id:row.id,audience:'teen'})).status,200)
 assert.ok((await(await sitemap.GET()).text()).includes('/watch/'+row.id))
 row.description='Edited after review';db.set('community/videos.json',JSON.stringify([row]))
 await restricted('teen');assert.ok(!(await updates(teenCookie)).entries.some(p=>p.id===row.id));assert.ok(!(await(await sitemap.GET()).text()).includes('/watch/'+row.id))
 birth='1990-01-01';res=await api.GET(request());assert.deepEqual(await res.json(),{status:'adult'})
 const adultCookie=res.headers.get('set-cookie').split(';')[0].split('=')[1]
 assert.equal(session.readAudience(bound(adultCookie)),'adult');assert.ok((await readVideos(adultCookie)).some(p=>p.id===row.id));assert.ok((await updates(adultCookie)).entries.some(p=>p.id===row.id))
 assert.ok((await api.DELETE(request('DELETE'))).headers.get('set-cookie').includes('Max-Age=0'))
 console.log('Age access passed: private one-time DOB, under-13 denial, signed cookie expiration/tamper/binding, server feed/API/direct post restrictions, paid interaction gate, moderation/version invalidation, sitemap and logout.')
})().catch(e=>{console.error(e);process.exitCode=1})
