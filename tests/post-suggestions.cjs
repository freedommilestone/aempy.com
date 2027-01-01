const ts=require('typescript'),fs=require('fs'),assert=require('node:assert/strict')
function load(path,mocks={}){const exports={};new Function('require','exports',ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(id=>id.endsWith("/security-rate-limit")?require("./security-rate-limit-fixture.cjs"):mocks[id]||require(id),exports);return exports}
const model=load('lib/post-suggestions.ts')
const age=load('lib/age.ts')
let signed=true,birthday='1990-01-01',quota=true,calls=0,mode='success',metadataCalls=0,reservations=0
const mockClient={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{birth_date:birthday}})})})}),rpc:async name=>{assert.equal(name,'aempy_reserve_post_suggestion');reservations++;return {data:quota}}}
const api=load('app/create/suggestions/route.ts',{'../../../lib/member':{memberContext:async()=>signed?{client:mockClient,user:{id:'fixture'}}:null},'../../../lib/age':age,'../../../lib/youtube-metadata':{youtubeMetadata:async id=>{metadataCalls++;assert.equal(id,'Video000001');return {title:'Boss fight',channel:'Original channel'}}},'../../../lib/post-suggestions':model})
process.env.OPENAI_API_KEY='test-only-no-real-key'
global.fetch=async (url,opts)=>{
 assert.equal(url,'https://api.openai.com/v1/responses');calls++
 const payload=JSON.parse(opts.body);assert.equal(payload.store,false);assert.equal(payload.model,'gpt-5-mini');assert.equal(payload.max_output_tokens,700);assert.equal(payload.text.format.strict,true)
 assert(!payload.input.includes('fixture'));assert(payload.input.includes('Elden Ring'))
 if(mode==='error')return Response.json({error:'fixture'},{status:503})
 const suggested=mode==='invalid'?{title:'x'.repeat(151),description:'a',tags:[]}:{title:'Elden Ring boss fight',description:'A boss fight in Elden Ring.',tags:['Elden Ring','Gameplay','Boss fight']}
 return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(suggested)}]}]})
}
const draft={action:'suggest',format:'video',topic:'gaming',subject:'Elden Ring',category:'Gameplay',title:'',content:'',videoId:'Video000001'}
async function send(fields={},origin='https://example.test'){return api.POST(new Request('https://example.test/create/suggestions',{method:'POST',headers:{origin,'Content-Type':'application/json',Authorization:'Bearer fixture'},body:JSON.stringify({...draft,...fields})}))}
;(async()=>{
 assert.equal((await send({},'https://evil.test')).status,403)
 signed=false;assert.equal((await send()).status,401);signed=true
 birthday='2013-01-01';assert.equal((await send()).status,403);birthday='1990-01-01'
 assert.equal((await send({videoId:'https://evil.test'})).status,400)
 assert.equal(calls,0);assert.equal(metadataCalls,0)
 let result=await (await send({action:'preview'})).json();assert.equal(result.mode,'basic');assert.equal(result.source.channel,'Original channel');assert.equal(calls,0);assert.equal(reservations,0)
 quota=false;result=await (await send()).json();assert.equal(result.mode,'basic');assert.equal(calls,0);quota=true
 result=await (await send()).json();assert.equal(result.mode,'ai');assert.equal(result.suggestions.title,'Elden Ring boss fight');assert.equal(calls,1)
 mode='invalid';assert.equal((await (await send()).json()).mode,'basic');mode='error';assert.equal((await (await send()).json()).mode,'basic')
 assert.equal((await send({format:'article',videoId:undefined,content:''})).status,400)
 mode='success';result=await (await send({format:'article',videoId:undefined,content:'A guide to a boss fight.',title:'Guide'})).json();assert.equal(result.mode,'ai');assert.equal(metadataCalls,5)
 delete process.env.OPENAI_API_KEY;assert.equal((await (await send()).json()).mode,'basic')
 assert.equal(model.validateSuggestions({title:'<script>',description:'x',tags:[]}),null)
 console.log('Post suggestions: age/auth/origin gates, verified source, no paid preview, quota fail closed, structured AI result, fallback, article summary and validation passed.')
})().catch(e=>{console.error(e);process.exitCode=1})
