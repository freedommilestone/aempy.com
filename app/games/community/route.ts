import {get, put} from '@vercel/blob';
import {createHash} from 'node:crypto';
import catalog from '../catalog.json';

export const dynamic = 'force-dynamic';
const file = 'games/recommendations.json';
type Ballots = Record<string, number[]>;
async function read() {
  const res = await get(file, {access:'private',useCache:false});
  const ballots: Ballots = res?.stream ? await new Response(res.stream).json() : {};
  return {ballots,etag:res?.blob.etag};
}
function counts(ballots:Ballots) {
  const totals:Record<number,number> = {};
  for (const games of Object.values(ballots)) for (const id of games) totals[id]=(totals[id]||0)+1;
  return totals;
}
export async function GET(){
  try {return Response.json(counts((await read()).ballots),{headers:{'Cache-Control':'public, s-maxage=30'}})}
  catch {return new Response(null,{status:503})}
}
export async function POST(req:Request){
  if(req.headers.get('origin')!==new URL(req.url).origin || req.headers.get('content-type')!=='application/json')return new Response(null,{status:403});
  const body=await req.json().catch(()=>null);
  if(!body||typeof body.visitor!=='string'||!/^[-a-f0-9]{36}$/.test(body.visitor)||typeof body.vote!=='boolean'||!catalog.games.some(g=>g.id===body.id))return new Response(null,{status:400});
  const key=createHash('sha256').update(body.visitor).digest('hex');
  for(let n=0;n<3;n++){
    try {
      const {ballots,etag}=await read();
      const votes=new Set(ballots[key]);
      if(body.vote)votes.add(body.id);else votes.delete(body.id);
      if(votes.size)ballots[key]=Array.from(votes);else delete ballots[key];
      await put(file,JSON.stringify(ballots),{access:'private',addRandomSuffix:false,contentType:'application/json',allowOverwrite:!!etag,ifMatch:etag});
      return Response.json(counts(ballots));
    }catch{if(n===2)return new Response(null,{status:503})}
  }
  return new Response(null,{status:503});
}
