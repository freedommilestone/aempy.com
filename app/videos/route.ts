import {apiRateGuard,readBoundedJson} from '../../lib/security-rate-limit'
import {publicLink,publicPostLinks,type PostLinks} from '../../lib/post-links'
import {ownsPost,postMemberOwner,sourceName} from '../../lib/post-identity'
import {adultMember,readAudience} from '../../lib/age-session'
import {contentAllowed,type Audience} from '../../lib/age'
import {decorateProfiles,profileIdFromPost} from '../../lib/public-profile'
import {articleAuthor} from '../../lib/member'
import {get,put} from '@/lib/private-storage';
import {createHash,randomUUID} from 'node:crypto';
import {cookies} from 'next/headers';
import {hasStudioSession} from '../../lib/studio-auth';

import {picks} from '../../lib/paid-comments';
import {hiddenPost,readVisibility,ageSuitable} from '../../lib/post-moderation';
import curated from '../../lib/curated-posts.json';
import {mediaById} from '../../lib/media-directory';
import {AI_TOPIC,aiKinds,parseAIInput,publicAI,seriesKey,seriesSlug,type AIPost} from '../../lib/entertainment';
export const dynamic='force-dynamic';
const path='community/videos.json';
const types=['Gameplay','Highlights','Guides','Speedruns','Reviews','Trailers','Other'];
type Clip=PostLinks&{article?:boolean;short?:boolean;description?:string;summary?:string;sourceTitle?:string;tags?:string[];id:string;title:string;channel:string;game:string;category:string;created:number;owner:string;accountOwner?:string;sourceChannel?:string;reports:string[];ai?:AIPost;mediaTitleId?:string;rightsConfirmed?:boolean;agentRequestHash?:string;agentRequestKey?:string};
async function read(){
 const result=await get(path,{access:'private',useCache:false});
 const posts:Clip[]=result?.stream?await new Response(result.stream).json():[];
 return {posts,etag:result?.blob.etag};
}
function hash(value:string){return createHash('sha256').update(value).digest('hex')}
async function publicList(posts:Clip[],owner:string,admin:boolean,member?:string,full?:string,includeCurated=false,audience:Audience='guest',decisions?:Awaited<ReturnType<typeof readVisibility>>){
 const moderation=decisions??await readVisibility();
 const owns=(p:Clip)=>ownsPost(p,owner,member);
 const result=await decorateProfiles(posts.filter(p=>contentAllowed({...p,ageSuitable:ageSuitable(p,moderation)},audience)&&!hiddenPost(p.id,p.reports.length,moderation)).map(p=>({
  id:p.id,...publicPostLinks(p),ageSuitable:ageSuitable(p,moderation),article:p.article,short:p.short===true,description:p.article&&full!==p.id?p.description?.slice(0,240):p.description||'',minutes:p.article?Math.ceil((p.description||'').split(/\s+/).length/220):undefined,tags:p.tags||[],title:p.title,...(p.sourceTitle?{sourceTitle:p.sourceTitle}:{}),...(p.summary?{summary:p.summary}:{}),channel:p.channel,...(profileIdFromPost(p)?{profileId:profileIdFromPost(p)}:{}),category:p.category,game:p.game,created:p.created,...(sourceName(p.sourceChannel)?{sourceChannel:sourceName(p.sourceChannel)}:{}),
  mine:owns(p),canDelete:owns(p)||admin,reported:false,...(mediaById(p.mediaTitleId)?{mediaTitleId:p.mediaTitleId}:{}),...(publicAI(p.ai)?{ai:publicAI(p.ai)}:{})
 })));
 return Response.json(includeCurated?[...result,...curated.filter(p=>contentAllowed({...p,ageSuitable:ageSuitable(p,moderation)},audience)&&!hiddenPost(p.id,0,moderation)).map(p=>({...p,ageSuitable:ageSuitable(p,moderation)}))]:result,{headers:{'Cache-Control':'private, no-store'}});
}
const error=(message:string,status=400)=>Response.json({message},{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow',...(status===429?{'Retry-After':'3600'}:{}),...(status===503?{'Retry-After':'60'}:{})}});
export async function GET(req:Request){
 const rate=await apiRateGuard(req,'feed-api');if(rate)return rate
 try{
  const audience=readAudience(req)
  const pick=new URL(req.url).searchParams.get('pick')
  if(pick){
   const decisions=await readVisibility()
   if(!picks.has(pick)||!curated.some(p=>p.id===pick&&contentAllowed({...p,ageSuitable:ageSuitable(p,decisions)},audience))||hiddenPost(pick,0,decisions))return error('Unknown pick.',404)
   const blob=await get('editorial/'+pick+'.json',{access:'private',useCache:false})
   const details=blob?.stream?await new Response(blob.stream).json():{}
   return Response.json({...details,editable:await hasStudioSession()},{headers:{'Cache-Control':'private, no-store'}})
  }
  const query=new URL(req.url).searchParams
  if(query.get('updates')==='1'){
   // A foreground feed check sends only audience-eligible public post keys,
   // without hydrating creator profiles or returning descriptions and tags.
   const [{posts},moderation]=await Promise.all([read(),readVisibility()])
   const own=query.get('mine')==='1'
   const browser=own?hash((await cookies()).get('aempy_clips')?.value||''):''
   const account=own?(await articleAuthor(req))?.owner:undefined
   const seen=new Set<string>()
   const entries=posts.filter(p=>/^[\w-]{11}$/.test(p.id)&&Number.isFinite(p.created)&&typeof p.channel==='string'&&contentAllowed({...p,ageSuitable:ageSuitable(p,moderation)},audience)&&!hiddenPost(p.id,p.reports.length,moderation)).flatMap(p=>{
    if(seen.has(p.id))return [];seen.add(p.id)
    return [{id:p.id,key:p.id+'-'+p.created,channel:p.channel,...(sourceName(p.sourceChannel)?{sourceChannel:sourceName(p.sourceChannel)}:{}),...(profileIdFromPost(p)?{profileId:profileIdFromPost(p)}:{}),...(own?{mine:!!p.owner&&ownsPost(p,browser,account)}:{})}]
   })
   for(const p of curated)if(!seen.has(p.id)&&contentAllowed({...p,ageSuitable:ageSuitable(p,moderation)},audience)&&!hiddenPost(p.id,0,moderation))entries.push({id:p.id,key:p.id,channel:p.channel,...(own?{mine:false}:{})})
   return Response.json({entries},{headers:{'Cache-Control':'private, no-store','Vary':'Cookie, Authorization'}})
  }
  const key=(await cookies()).get('aempy_clips')?.value||'';
  return await publicList((await read()).posts,hash(key),await hasStudioSession(),(await articleAuthor(req))?.owner,new URL(req.url).searchParams.get('article')||'',new URL(req.url).searchParams.get('catalog')==='1',audience);
 }catch{return error('Community videos are temporarily unavailable.',503)}
}
async function metadata(id:string){
 const url=encodeURIComponent('https://www.youtube.com/watch?v='+id);
 for(const prefix of ['https://www.youtube.com/oembed?format=json&url=','https://noembed.com/embed?url=']){
  try{
   const r=await fetch(prefix+url,{signal:AbortSignal.timeout(6000)});
   if(!r.ok)continue;
   const m=await r.json();
   if(m.provider_name==='YouTube'&&typeof m.title==='string'&&typeof m.author_name==='string')
    return {title:m.title.slice(0,150),channel:m.author_name.slice(0,90)};
  }catch{continue}
 }
 return null;
}
export async function POST(req:Request){
 const agentMode=new URL(req.url).pathname==='/api/v1/posts';
 let agent:import('../../lib/agent-access').AgentGrant|undefined,prepared:Exclude<Awaited<ReturnType<typeof import('../../lib/agent-post').readAgentPost>>,Response>|undefined;
 let input,author,admin=false;
 if(agentMode){
  // Scoped credentials are accepted only at the dedicated creation endpoint.
  // Neither session cookies nor arbitrary action/owner fields grant authority.
  if(req.headers.has('origin')&&req.headers.get('origin')!==new URL(req.url).origin)return error('Invalid origin.',403);
  const rate=await apiRateGuard(req,'agent-api');if(rate)return rate;
  const {authorizeAgent}=await import('../../lib/agent-access');
  const grant=await authorizeAgent(req);if(grant instanceof Response)return grant;agent=grant;author=grant.author;
  const {readAgentPost}=await import('../../lib/agent-post');const result=await readAgentPost(req,author.owner);if(result instanceof Response)return result;
  prepared=result;input=result.input;
 }else{
  if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return error('Invalid request.',403);
  if(Number(req.headers.get('content-length'))>100000)return error('Post request too large.',413);
  const rate=await apiRateGuard(req,'post-api');if(rate)return rate;
  admin=await hasStudioSession();if(!admin&&!await adultMember(req))return error('Sign in and confirm an eligible adult account before publishing or editing content.',403);
  author=await articleAuthor(req);
  if(author){const memberRate=await apiRateGuard(req,'post-member',author.owner);if(memberRate)return memberRate;}
  input=await readBoundedJson(req,100000);if(input instanceof Response)return input;
 }
 const writing=input?.action==='article'||input?.action==='editArticle';
 if(writing&&!author)return error('Sign in to write an article.',401)
 if(input?.action==='article'&&!agent)input.id=randomUUID().replaceAll('-','').slice(0,11)
 if(!input||typeof input.id!=='string'||!/^[a-zA-Z0-9_-]{11}$/.test(input.id)||!['article','editArticle','post','remove','report','edit','editPick','linkProfile'].includes(input.action))return error('Invalid video.');
 const {id,action,category}=input;
 const sourceProvided=input.externalUrl!==undefined,relatedProvided=input.relatedUrl!==undefined
 const externalUrl=sourceProvided?publicLink(input.externalUrl):undefined
 const relatedUrl=relatedProvided?(input.relatedUrl===''?'':publicLink(input.relatedUrl)):undefined
 if(sourceProvided&&(!externalUrl||!writing||input.rightsConfirmed!==true))return error('Use a public HTTPS source link and confirm your rights.')
 if(relatedProvided&&(relatedUrl===null||!['article','editArticle','post','edit'].includes(action)))return error('Use a public HTTPS related link.')
 if(externalUrl&&relatedUrl===externalUrl)return error('Choose a different related link.')
 const linkFields={...(externalUrl?{externalUrl}:{}),...(relatedUrl?{relatedUrl}:{})};
 if(action==='post'&&!author&&!admin)return error('Sign in to publish to your profile.',401);
 if(action==='report')return error('Use the Report post form so the moderation team receives a reason.',400);
 const description=input.description??'', rawTags=input.tags??''
 if(typeof description!=='string'||description.length>(writing?20000:5000)||typeof rawTags!=='string'||rawTags.length>600)return error('Use up to 5,000 characters and 600 characters of tags.')
 const tags=[...new Set<string>(rawTags.split(',').map((t:string)=>t.trim().replace(/^#+/,'').trim()).filter(Boolean))]
 if(tags.length>12||tags.some(t=>t.length>40))return error('Use up to 12 tags, each up to 40 characters.')
 const details={description:description.trim(),tags}
 if(action==='editPick'){
  if(!picks.has(id)||!admin)return error('Studio access required.',403)
  await put('editorial/'+id+'.json',JSON.stringify(details),{access:'private',allowOverwrite:true,addRandomSuffix:false,contentType:'application/json'})
  return Response.json(details)
 }
 const aiInput=input.ai!==undefined?parseAIInput(input.ai):null;
 if(input.ai!==undefined&&(action!=='post'||!aiInput))return error('Choose an AI entertainment type, disclosure and confirm your rights.',400);
 if(aiInput&&!author)return error('Sign in to publish AI entertainment.',401);
 if(action==='post'&&picks.has(id))return error('This video is already an Aempy pick.',409)
 const media=input.mediaTitleId!==undefined?mediaById(input.mediaTitleId):undefined
 if(input.mediaTitleId!==undefined&&(!media||aiInput||!['post','article'].includes(action)||input.rightsConfirmed!==true))return error('Choose a listed anime or movie and confirm your content rights.',400)
 if(media&&!author)return error('Sign in to publish entertainment posts.',401)
 const game=media?media.name:aiInput?AI_TOPIC:typeof input.game==='string'?input.game.trim():'';
 if(media&&action==='post'&&!['Reviews','Guides','Highlights','Trailers','Other'].includes(category))return error('Choose an entertainment post category.',400);
 if(action==='post'&&!aiInput&&(!types.includes(category)||!game||game.length>65||/https?:|www\.|[<>]/i.test(game)))return error('Enter the game name and a category.');
 const title=typeof input.title==='string'?input.title.trim():''
 const summaryValue=input.summary===undefined?undefined:typeof input.summary==='string'?input.summary.trim():null
 if((action==='post'||action==='edit')&&input.title!==undefined&&(typeof input.title!=='string'||title.length>150||/[<>\x00-\x1f\x7f]/.test(title)))return error('Use a plain-text title of up to 150 characters.')
 if(writing&&summaryValue!==undefined&&(summaryValue===null||summaryValue.length>200||/[<>\x00-\x1f\x7f]/.test(summaryValue)))return error('Use a plain-text summary of up to 200 characters.')
 if(externalUrl&&(details.description.length<20||details.description.length>5000))return error('Add 20–5,000 characters of your own commentary.')
 if(writing&&(!title||title.length>150||!details.description||!game||game.length>65||/[<>]/.test(game)))return error('Enter a title, game and article text.')
 let moderation:Awaited<ReturnType<typeof readVisibility>>;
 try{moderation=await readVisibility()}catch{return error('Community videos are temporarily unavailable.',503)}
 if((action==='post'||action==='article')&&hiddenPost(id,0,moderation))return error('Post unavailable.',403);
 let owner='';
 if(!agent){const jar=await cookies();const key=jar.get('aempy_clips')?.value||randomUUID();jar.set('aempy_clips',key,{httpOnly:true,sameSite:'lax',secure:new URL(req.url).protocol==='https:',path:'/',maxAge:31536000});owner=hash(key)}
 const info=action==='post'?(prepared?.source||await metadata(id)):null;
 const agentReceipt=(p:Clip,duplicate:boolean)=>Response.json({status:duplicate?'already_published':'published',id:p.id,title:p.title,format:p.externalUrl?'link':p.article?'article':p.short?'short':'video',url:'https://www.aempy.com'+(p.article?'/articles/':'/watch/')+p.id,visibility:'age_appropriate',duplicate},{status:duplicate?200:201,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}});
 if(action==='post'&&!info)return error('Could not verify this video. Use a public YouTube video that allows embedding.');
 for(let attempt=0;attempt<3;attempt++){
  try{
   const {posts,etag}=await read();
   const item=posts.find(p=>p.id===id);
   const mine=!!item&&ownsPost(item,owner,author?.owner)
   if(agent&&posts.some(p=>postMemberOwner(p)===author?.owner&&p.agentRequestKey===prepared?.requestKey&&p.id!==id))return error('This idempotency key was already used for another post.',409);
   if(agent&&item){
    if(hiddenPost(item.id,item.reports.length,moderation))return error('Post unavailable.',403);
    if(mine&&item.agentRequestHash===prepared?.requestHash)return agentReceipt(item,true);
    return error('A post already exists for this source or idempotency key. No post was changed.',409);
   }
   if(agent&&posts.filter(p=>(postMemberOwner(p)||p.owner)===author?.owner&&Date.now()-p.created<3600000).length>=5)return error('Publishing limit reached. Please try later.',429);
   if(writing&&author){
    if(action==='article'){
     if(externalUrl&&posts.some(p=>p.article&&p.externalUrl===externalUrl&&p.owner===author.owner))return error('You already shared this link. Edit your existing post instead.',409)
     if(item||picks.has(id))return error('Please try publishing again.',409)
     if(posts.length>=2000||posts.filter(p=>p.owner===author.owner&&Date.now()-p.created<3600000).length>=5)return error('Publishing limit reached. Please try later.',429)
     posts.unshift({id,article:true,...author,title,game,...linkFields,...(externalUrl?{rightsConfirmed:true}:{}),...(summaryValue?{summary:summaryValue}:{}),...(media?{mediaTitleId:media.id,rightsConfirmed:true}:{}),...details,category:externalUrl?'Links':'Articles',created:Date.now(),reports:[]})
    }else{
     if(!item?.article||!mine)return error('Only the author can edit this post.',403)
     if(sourceProvided&&!item.externalUrl)return error('Publish a separate link post instead.')
     if(item.externalUrl&&(details.description.length<20||details.description.length>5000))return error('Add 20–5,000 characters of your own commentary.')
     if(externalUrl&&posts.some(p=>p.id!==id&&p.externalUrl===externalUrl&&p.owner===author.owner))return error('You already shared this link.',409)
     if((relatedUrl||(!relatedProvided?item.relatedUrl:''))===(externalUrl||item.externalUrl)&&item.externalUrl)return error('Choose a different related link.')
     if(relatedProvided&&!relatedUrl)delete item.relatedUrl
     Object.assign(item,{...linkFields,title,game:mediaById(item.mediaTitleId)?.name||game,...(summaryValue!==undefined?{summary:summaryValue}:{}),...details})
    }
   }else if(action==='post'&&info){
    if(item)return error('This video is already in the community feed.',409);
    const publisher=author?author.owner:owner
    if(posts.filter(p=>(postMemberOwner(p)||p.owner)===publisher&&Date.now()-p.created<3600000).length>=5)return error('You can share five videos per hour. Please try again later.',429);
    if(posts.length>=2000)return error('The feed is full. Please try again later.',503);
    if(aiInput&&author){
     const seriesId=aiInput.seriesTitle?seriesSlug(aiInput.seriesTitle)+'-'+hash('aempy-ai-series:'+author.owner+':'+seriesKey(aiInput.seriesTitle)).slice(0,16):undefined
     if(seriesId&&posts.some(p=>p.ai?.seriesId===seriesId&&p.ai.episode===aiInput.episode))return error('This episode number is already published in your series.',409)
     const ai:AIPost={...aiInput,sourceChannel:info.channel.replace(/[\x00-\x1f]/g,' ').trim(),...(seriesId?{seriesId}:{})}
     if(!publicAI(ai))return error('Could not verify source attribution. Try another video.');
     posts.unshift({id,...linkFields,short:input.short===true,title:title||info.title,...(title&&title!==info.title?{sourceTitle:info.title}:{}),channel:author.channel,...details,game,category:aiKinds[ai.type],owner:author.owner,ai,rightsConfirmed:true,created:Date.now(),reports:[]})
    }else posts.unshift({id,...linkFields,short:input.short===true,...info,...(title&&title!==info.title?{title,sourceTitle:info.title}:{}),...details,game,category,...(media?{mediaTitleId:media.id,rightsConfirmed:true}:{}),...(author?{channel:author.channel,sourceChannel:sourceName(info.channel)}:{}),owner:publisher,created:Date.now(),reports:[]});
   }else if(!item)return error('Post no longer available.',404);
   else if(action==='linkProfile'){
    // Explicitly link only an unclaimed post owned by this exact browser.
    // Preserve the original owner hash, payment destination, ID and creation time.
    if(!author||!mine||input.confirm!==true||postMemberOwner(item)||item.article||item.ai)return error('Only the original browser publisher can link this post.',403);
    if(hiddenPost(item.id,item.reports.length,moderation))return error('Post unavailable.',403)
    Object.assign(item,{accountOwner:author.owner,sourceChannel:sourceName(item.sourceChannel||item.channel),channel:author.channel})
   }
   else if(action==='edit'){
    if(item.article||!mine)return error('Only the original poster can edit this video.',403)
    if(typeof input.short==='boolean')item.short=input.short
    if(title&&title!==item.title){item.sourceTitle=item.sourceTitle||item.title;item.title=title}
    if(relatedProvided&&!relatedUrl)delete item.relatedUrl
    Object.assign(item,details,linkFields)
   }else if(action==='remove'){
    if(!admin&&!mine)return error('Only the publisher can remove this post.',403);
    posts.splice(posts.indexOf(item),1);
   }else return error('Invalid action.');
   if(agent){
    const {agentStillAuthorized}=await import('../../lib/agent-access');
    if(!await agentStillAuthorized(agent.keyHash))return error('Posting key revoked or expired.',401);
    const created=posts.find(p=>p.id===id);if(!created||!prepared)return error('Could not prepare post.',503);
    created.agentRequestHash=prepared.requestHash;created.agentRequestKey=prepared.requestKey;created.rightsConfirmed=true;
    await put(path,JSON.stringify(posts),{access:'private',allowOverwrite:!!etag,ifMatch:etag,addRandomSuffix:false,contentType:'application/json'});
    return agentReceipt(created,false);
   }
   await put(path,JSON.stringify(posts),{access:'private',allowOverwrite:!!etag,ifMatch:etag,addRandomSuffix:false,contentType:'application/json'});
   return await publicList(posts,owner,admin,author?.owner,id,false,'adult',moderation);
  }catch{if(attempt===2)return error('Could not save. Please retry.',503)}
 }
 return error('Please retry.',503);
}
