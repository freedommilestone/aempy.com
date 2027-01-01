// Validate the actual Next custom-header matcher and the reviewed catalog
// origins without building, deploying, contacting the database or browser IO.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const Module=require('node:module')
const ts=require('typescript')
const {unstable_getResponseFromNextConfig:configResponse}=require('next/experimental/testing/server')
const root=path.resolve(__dirname,'..')
const file=path.join(root,'next.config.ts')
const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
function config(url,mode='production'){
 process.env.NODE_ENV=mode
 process.env.NEXT_PUBLIC_SUPABASE_URL=url
 const m=new Module(file,module)
 m.filename=file;m.paths=module.paths
 m._compile(js,file)
 return m.exports.default
}
const policy=value=>Object.fromEntries(value.split(';').map(v=>v.trim().split(/\s+/)).filter(v=>v[0]).map(([k,...sources])=>[k,sources]))
const response=(c,p)=>configResponse({nextConfig:c,url:'https://www.aempy.com'+p})
function allows(sources,url){
 if(url.startsWith('/'))return sources.includes("'self'")
 const u=new URL(url)
 return sources.some(s=>s===u.origin||s==='https://*.steamstatic.com'&&u.protocol==='https:'&&u.hostname.endsWith('.steamstatic.com'))
}
async function run(){
 const c=config('https://account-test.supabase.co')
 assert.equal(c.poweredByHeader,false)
 const paths=['/','/?feed=following','/account','/login','/discover','/discover/watch','/watch/FYH9n37B7Yw','/create','/credits','/following','/studio','/dashboard','/api/v1/posts','/gallery/videos.js','/gallery/index.html']
 for(const p of paths){
  const h=(await response(c,p)).headers
  assert.equal(h.get('x-frame-options'),'DENY',p)
  assert.equal(h.get('x-content-type-options'),'nosniff',p)
  assert.ok(h.get('permissions-policy').includes('camera=()'),p)
  const enforced=policy(h.get('content-security-policy'))
  assert.deepEqual(enforced["default-src"],["'self'"])
  assert.deepEqual(enforced["base-uri"],["'none'"])
  assert.deepEqual(enforced["frame-ancestors"],["'none'"])
  assert.deepEqual(enforced["object-src"],["'none'"])
  assert.deepEqual(enforced["form-action"],["'self'"])
  assert.deepEqual(enforced["script-src"],["'self'",'https://www.youtube.com','https://s.ytimg.com',"'unsafe-inline'"])
  assert.ok(!enforced["script-src"].includes("'unsafe-eval'"),p)
  assert.ok(enforced["connect-src"].includes('https://account-test.supabase.co'),p)
  assert.ok(enforced["connect-src"].includes('wss://account-test.supabase.co'),p)
  assert.ok(!enforced["connect-src"].includes('https://*.supabase.co'))
  assert.ok(enforced["frame-src"].includes('https://www.youtube-nocookie.com'),p)
  assert.ok(enforced["media-src"].includes('https://*.steamstatic.com'),p)
  assert.ok(enforced["media-src"].includes('data:'),p)
  assert.ok(enforced["worker-src"].includes('blob:'),p)
  const report=policy(h.get('content-security-policy-report-only'))
  assert.ok(!report['script-src'].includes("'unsafe-inline'"),p)
  assert.deepEqual(report['script-src-attr'],["'none'"])
  assert.ok(!report['report-uri']&&!report['report-to'],'do not transmit reports externally')
 }
 for(const p of ['/admin','/admin/api','/admin/auctions','/admin/ads','/admin/logout','/studio/storage-migration','/studio/post-reports','/studio/comment-search','/studio/communities','/studio/saved-collections','/studio/support','/studio/game-submissions','/report/FYH9n37B7Yw']){
  const h=(await response(c,p)).headers
  assert.equal(h.get('referrer-policy'),'no-referrer',p)
  const enforced=policy(h.get('content-security-policy'))
  assert.deepEqual(enforced["default-src"],["'none'"],p)
  assert.ok(!enforced['script-src'],p)
  assert.deepEqual(enforced["frame-ancestors"],["'none'"],p)
  assert.deepEqual(enforced["form-action"],["'self'"],p)
  if(['/studio/support','/studio/game-submissions'].includes(p))assert.ok(enforced['style-src'].includes("'unsafe-inline'"),p)
  else assert.deepEqual(enforced['style-src'],["'self'"],p)
 }
 const mh=(await response(c,'/comments/media')).headers
 assert.deepEqual(policy(mh.get('content-security-policy')).sandbox,[])
 assert.deepEqual(policy(mh.get('content-security-policy'))['default-src'],["'none'"])
 assert.equal((await response(c,'/login')).headers.get('referrer-policy'),'no-referrer')
 assert.equal((await response(c,'/dashboard/projects')).headers.get('referrer-policy'),'no-referrer')
 assert.equal((await response(c,'/gallery/ads-dashboard.html')).headers.get('x-robots-tag'),'noindex, follow')
 assert.equal((await response(c,'/following')).headers.get('x-robots-tag'),'noindex, nofollow')
 const invalid=policy((await response(config('http://bad.example'),'/')).headers.get('content-security-policy'))
 assert.ok(!invalid['connect-src'].includes('http://bad.example'))
 const invalid2=policy((await response(config('https://x:y@bad.example'),'/')).headers.get('content-security-policy'))
 assert.ok(!invalid2['connect-src'].includes('https://bad.example'))
 const dev=policy((await response(config('http://localhost:54321','development'),'/')).headers.get('content-security-policy'))
 assert.ok(dev['script-src'].includes("'unsafe-eval'"))
 assert.ok(dev['connect-src'].includes('http://localhost:54321'))
 // Ensure the current source-backed game and entertainment artwork is not
 // accidentally blocked. URL additions require a reviewed origins change.
 const rules=policy((await response(c,'/discover')).headers.get('content-security-policy'))
 const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'))
 const visit=(value,key='',f='')=>{
  if(Array.isArray(value))return value.forEach(x=>visit(x,key,f))
  if(value&&typeof value==='object')return Object.entries(value).forEach(([k,v])=>visit(v,k,f))
  if(typeof value!=='string'||!value.startsWith('https://'))return
  if(['art','icon','shots'].includes(key)||f.endsWith('cover-art.json')&&key==='url')assert.ok(allows(rules['img-src'],value),f+' image origin '+new URL(value).origin)
  if(key==='trailer'){
   assert.ok(allows(rules['media-src'],value),f+' media origin '+new URL(value).origin)
   assert.ok(allows(rules['connect-src'],value),f+' media fetch origin '+new URL(value).origin)
  }
 }
 for(const f of ['app/games/catalog.json','app/games/platform-directory.json','app/games/mobile-directory.json','app/entertainment/cover-art.json'])visit(read(f),'',f)
 console.log('Browser security config passed: public protections, exact project/CDN origins, strict protected routes, media sandbox, no production eval, existing catalog resources and local-only strict CSP diagnostics.')
}
async function fixture(){
 const c=config('https://account-test.supabase.co')
 const rows={}
 for(const p of ['/','/admin','/comments/media']) rows[p]=Object.fromEntries((await response(c,p)).headers.entries())
 console.log(JSON.stringify(rows))
}
(process.argv.includes('--fixture')?fixture():run()).catch(error=>{console.error(error);process.exitCode=1})
