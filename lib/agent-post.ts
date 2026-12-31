import 'server-only'
import {publicLink,linkHost} from './post-links'
import {createHash} from 'node:crypto'
import {discoverGames} from './discover-catalog'
import {mediaTitles,mediaById} from './media-directory'
import {youtubeMetadata} from './youtube-metadata'
import {parseAIInput} from './entertainment'
import {basicSuggestions,type Draft} from './post-suggestions'
import {agentReply} from './agent-access'
const hash=(value:string)=>createHash('sha256').update(value).digest('hex')
const allowed=new Set(['action','url','format','content','title','description','summary','tags','game','mediaTitleId','category','ai','rightsConfirmed','idempotencyKey','relatedUrl'])
export function parseVideoLink(input:unknown){
 if(typeof input!=='string'||input.length>600)return null
 try{
  const url=new URL(input.trim())
  if(url.protocol!=='https:'||url.username||url.password||url.port)return null
  const host=url.hostname.replace(/^(www|m)\./,'')
  const id=host==='youtu.be'?url.pathname.match(/^\/([\w-]{11})\/?$/)?.[1]:host==='youtube.com'?(url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})\/?$/)?.[1]):null
  return id&&/^[\w-]{11}$/.test(id)?{id,short:host==='youtube.com'&&url.pathname.startsWith('/shorts/')}:null
 }catch{return null}
}
const safeText=(value:unknown,max:number)=>typeof value==='string'&&value.length<=max&&!/[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)
const words=(text:string)=>text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
// Only infer a unique, complete name of at least six characters. Ambiguous
// matches remain General rather than tagging the wrong game or franchise.
function inferSubject(text:string){
 const hay=' '+words(text)+' '
 const hits=[...discoverGames.map(g=>({name:g.name,game:g.name})),...mediaTitles.map(t=>({name:t.name,mediaTitleId:t.id}))].filter(t=>words(t.name).length>=6&&hay.includes(' '+words(t.name)+' '))
 const distinct=hits.filter(h=>!hits.some(x=>x!==h&&words(x.name)!==words(h.name)&&(' '+words(x.name)+' ').includes(' '+words(h.name)+' ')))
 return distinct.length===1?distinct[0]:null
}
export async function readAgentPost(req:Request,owner:string){
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return agentReply({error:'unsupported_media_type',message:'Send a JSON YouTube URL, link or article. Direct uploads are not available yet.'},415)
 if(Number(req.headers.get('content-length'))>32000)return agentReply({error:'request_too_large'},413)
 // Bound the actual stream, including requests without Content-Length.
 const reader=req.body?.getReader();if(!reader)return agentReply({error:'invalid_json'},400)
 let n=0;const chunks:Uint8Array[]=[]
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>32000){await reader.cancel();return agentReply({error:'request_too_large'},413)}chunks.push(value)}}catch{return agentReply({error:'invalid_json'},400)}
 let x:Record<string,unknown>;try{x=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return agentReply({error:'invalid_json'},400)}
 if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!allowed.has(k)))return agentReply({error:'invalid_fields',message:'Only documented posting fields are accepted.'},400)
 const action=x.action??'preview'
 if(action!=='preview'&&action!=='publish')return agentReply({error:'invalid_action',message:'Use preview or publish.'},400)
 if(action==='publish'&&x.rightsConfirmed!==true)return agentReply({error:'rights_confirmation_required',message:'Confirm the creator owns or has permission to publish the supplied content.'},400)
 if(x.format!==undefined&&!['article','short','video','link'].includes(String(x.format)))return agentReply({error:'invalid_format'},400)
 const external=x.format==='link',externalUrl=external?publicLink(x.url):null,relatedUrl=x.relatedUrl===undefined?null:publicLink(x.relatedUrl)
 if(x.relatedUrl!==undefined&&(!relatedUrl||externalUrl===relatedUrl))return agentReply({error:'invalid_related_url',message:'Use a distinct public HTTPS related link.'},400)
 const article=x.format==='article'||(x.format===undefined&&typeof x.content==='string'&&!x.url)
 const link=article||external?null:parseVideoLink(x.url)
 if(external?(!externalUrl||x.ai!==undefined||x.content!==undefined||!safeText(x.description,5000)||String(x.description).trim().length<20):article?(x.url!==undefined||!safeText(x.content,20000)||!(x.content as string).trim()||x.ai!==undefined):(x.content!==undefined||!link))return agentReply({error:'invalid_source',message:'Supply a YouTube/Shorts URL, original article, or format link with a public HTTPS URL and at least 20 characters of original commentary.'},400)
 for(const [k,max] of [['title',150],['description',5000],['summary',200],['game',65],['category',40]] as const)if(x[k]!==undefined&&(!safeText(x[k],max)||(['title','game','category','summary'].includes(k)&&/[\r\n\t]/.test(x[k] as string))))return agentReply({error:'invalid_'+k},400)
 if(x.game!==undefined&&(!String(x.game).trim()||/https?:|www\./i.test(String(x.game))))return agentReply({error:'invalid_game'},400)
 if(x.idempotencyKey!==undefined&&(typeof x.idempotencyKey!=='string'||!/^[\w.-]{1,100}$/.test(x.idempotencyKey)))return agentReply({error:'invalid_idempotency_key'},400)
 if(x.tags!==undefined&&(!Array.isArray(x.tags)||x.tags.length>12||x.tags.some(t=>!safeText(t,40)||!String(t).trim()||/[,\r\n\t]/.test(String(t)))))return agentReply({error:'invalid_tags'},400)
 if([x.game,x.mediaTitleId,x.ai].filter(v=>v!==undefined).length>1)return agentReply({error:'ambiguous_topic'},400)
 const explicitMedia=x.mediaTitleId!==undefined?mediaById(x.mediaTitleId):null
 if(x.mediaTitleId!==undefined&&!explicitMedia)return agentReply({error:'unknown_media_title'},400)
 const ai=x.ai!==undefined?parseAIInput(x.ai):null
 if(x.ai!==undefined&&(!ai||typeof x.ai!=='object'||Object.keys(x.ai as object).some(k=>!['type','aiUse','rightsConfirmed','seriesTitle','episode'].includes(k))))return agentReply({error:'invalid_ai_disclosure',message:'Original AI productions require type, disclosure and rights confirmation.'},400)
 const source=link?await youtubeMetadata(link.id):null
 if(link&&!source)return agentReply({error:'source_unavailable',message:'Could not verify a public embeddable YouTube video.'},422)
 const content=article?(x.content as string).trim():external?String(x.description).trim():''
 const format=external?'link':article?'article':x.format==='short'||(x.format===undefined&&link?.short)?'short':'video'
 const inferred=!x.game&&!explicitMedia&&!ai?inferSubject([x.title,source?.title,content.slice(0,1000)].filter(Boolean).join(' ')):null
 const media=explicitMedia||('mediaTitleId' in (inferred||{})?mediaById((inferred as {mediaTitleId:string}).mediaTitleId):null)
 const game=media?media.name:ai?'AI Entertainment':String(x.game||('game' in (inferred||{})?(inferred as {game:string}).game:'General')).trim()
 const category=external?'Links':article?'Articles':ai?'Other':String(x.category||'Other')
 const types=media?['Reviews','Guides','Highlights','Trailers','Other']:['Gameplay','Highlights','Guides','Speedruns','Reviews','Trailers','Other']
 if(!article&&!external&&!ai&&!types.includes(category))return agentReply({error:'invalid_category'},400)
 const draft:Draft={format:external?'article':format as Draft['format'],topic:ai?'ai':media?'entertainment':'gaming',subject:game==='General'?'':game,category:category==='Other'?'':category,title:String(x.title||''),content:article||external?content:String(x.description||''),summary:String(x.summary||''),videoId:link?.id}
 const suggestions=basicSuggestions(draft,source?.title)
 const title=String(x.title||source?.title||suggestions.title).trim().replace(/[<>\x00-\x1f\x7f]/g,' ').trim().slice(0,150)
 if(!title)return agentReply({error:'title_required'},400)
 const payload={action:article||external?'article':'post',...(link?{id:link.id,short:format==='short'}:{}),title,game,category,...(externalUrl?{externalUrl}:{}),...(relatedUrl?{relatedUrl}:{}),description:article||external?content:String(x.description??suggestions.description).trim(),tags:(x.tags as string[]|undefined??suggestions.tags).join(','),...(article?{summary:String(x.summary??suggestions.description)}:{}),...(media?{mediaTitleId:media.id}:{}),...(ai?{ai:{...ai,rightsConfirmed:true}}:{}),rightsConfirmed:true}
 const fingerprint=hash(JSON.stringify({format,source:link?.id||null,content:article?content:null,title:x.title??null,description:x.description??null,summary:x.summary??null,tags:x.tags??null,game:x.game??null,mediaTitleId:x.mediaTitleId??null,category:x.category??null,ai:ai??null,...(externalUrl?{externalUrl}:{}),...(relatedUrl?{relatedUrl}:{})}))
 const key=hash(owner+':'+(x.idempotencyKey||fingerprint)),requestHash=hash(key+':'+fingerprint)
 const id=link?.id||hash('agent-article:'+key).slice(0,11)
 if(action==='preview')return agentReply({status:'preview',format,title,description:article?payload.summary:payload.description,tags:payload.tags.split(',').filter(Boolean),game:game==='General'?null:game,mediaTitleId:media?.id??null,category,source:externalUrl?{url:externalUrl,host:linkHost(externalUrl),verified:false}:source,...(relatedUrl?{relatedUrl}:{}),needsRightsConfirmation:true,notice:game==='General'?'No unique directory match; optionally provide a game or media title. Otherwise publish as General.':'Review metadata and rights before publishing.'})
 return {input:{...payload,id},source,requestHash,requestKey:key}
}
