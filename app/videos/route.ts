import {get,put} from '@vercel/blob';
import {createHash,randomUUID} from 'node:crypto';
import {cookies} from 'next/headers';
import {hasStudioSession} from '../../lib/studio-auth';

export const dynamic='force-dynamic';
const path='community/videos.json';
const types=['Gameplay','Highlights','Guides','Speedruns','Reviews','Trailers'];
type Clip={id:string;title:string;channel:string;game:string;category:string;created:number;owner:string;reports:string[]};
async function read(){
 const result=await get(path,{access:'private',useCache:false});
 const posts:Clip[]=result?.stream?await new Response(result.stream).json():[];
 return {posts,etag:result?.blob.etag};
}
function hash(value:string){return createHash('sha256').update(value).digest('hex')}
function publicList(posts:Clip[],owner:string,admin:boolean){
 return Response.json(posts.filter(p=>admin||p.owner===owner||p.reports.length<3).map(p=>({
  id:p.id,title:p.title,channel:p.channel,category:p.category,game:p.game,created:p.created,
  mine:p.owner===owner,canDelete:p.owner===owner||admin,reported:p.reports.includes(owner),flags:admin?p.reports.length:undefined
 })),{headers:{'Cache-Control':'private, no-store'}});
}
const error=(message:string,status=400)=>Response.json({message},{status});
export async function GET(){
 try{
  const key=(await cookies()).get('aempy_clips')?.value||'';
  return publicList((await read()).posts,hash(key),await hasStudioSession());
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
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return error('Invalid request.',403);
 const input=await req.json().catch(()=>null);
 if(!input||typeof input.id!=='string'||!/^[a-zA-Z0-9_-]{11}$/.test(input.id)||!['post','remove','report'].includes(input.action))return error('Invalid video.');
 const {id,action,category}=input;
 const game=typeof input.game==='string'?input.game.trim():'';
 if(action==='post'&&(!types.includes(category)||!game||game.length>65||/https?:|www\.|[<>]/i.test(game)))return error('Enter the game name and a category.');
 const jar=await cookies();
 const key=jar.get('aempy_clips')?.value||randomUUID();
 jar.set('aempy_clips',key,{httpOnly:true,sameSite:'lax',secure:new URL(req.url).protocol==='https:',path:'/',maxAge:31536000});
 const owner=hash(key),admin=await hasStudioSession();
 const info=action==='post'?await metadata(id):null;
 if(action==='post'&&!info)return error('Could not verify this video. Use a public YouTube video that allows embedding.');
 for(let attempt=0;attempt<3;attempt++){
  try{
   const {posts,etag}=await read();
   const item=posts.find(p=>p.id===id);
   if(action==='post'&&info){
    if(item)return error('This video is already in the community feed.',409);
    if(posts.filter(p=>p.owner===owner&&Date.now()-p.created<3600000).length>=5)return error('You can share five videos per hour. Please try again later.',429);
    if(posts.length>=2000)return error('The feed is full. Please try again later.',503);
    posts.unshift({id,...info,game,category,owner,created:Date.now(),reports:[]});
   }else if(!item)return error('Video no longer available.',404);
   else if(action==='remove'){
    if(!admin&&item.owner!==owner)return error('Only the sharer can remove this video.',403);
    posts.splice(posts.indexOf(item),1);
   }else if(!item.reports.includes(owner)&&item.reports.length<3)item.reports.push(owner);
   await put(path,JSON.stringify(posts),{access:'private',allowOverwrite:!!etag,ifMatch:etag,addRandomSuffix:false,contentType:'application/json'});
   return publicList(posts,owner,admin);
  }catch{if(attempt===2)return error('Could not save. Please retry.',503)}
 }
 return error('Please retry.',503);
}
