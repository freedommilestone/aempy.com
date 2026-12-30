import {get,put} from '@/lib/private-storage';
import catalog from '../catalog.json';
export const dynamic='force-dynamic';
type Prices=Record<number,{price:number,discount:number,low:number,at:string}>;
const file='games/us-prices.json';
export async function GET(){
 const prices:Prices={};
 for(const g of catalog.games)if(g.price!=null)prices[g.id]={price:g.price,discount:g.discount,low:g.price,at:catalog.asOf};
 try{
  const previous=await get(file,{access:'private',useCache:false});
  if(previous?.stream)Object.assign(prices,await new Response(previous.stream).json());
  if(!previous||Date.now()-previous.blob.uploadedAt.getTime()>3600000){
   const paid=catalog.games.filter(g=>!g.free).map(g=>g.id);
   let updated=false;
   for(let i=0;i<paid.length;i+=50){
    const r=await fetch('https://store.steampowered.com/api/appdetails?appids='+paid.slice(i,i+50).join(',')+'&filters=price_overview&cc=us',{signal:AbortSignal.timeout(5000)});
    if(!r.ok)continue;
    const batch=await r.json();
    for(const id of paid.slice(i,i+50)){
     const p=batch?.[id]?.data?.price_overview;
     if(p?.currency==='USD'&&Number.isInteger(p.final)){
      prices[id]={price:p.final,discount:p.discount_percent,low:Math.min(prices[id]?.low??Infinity,p.final),at:new Date().toISOString()};
      updated=true;
     }
    }
   }
   if(updated)await put(file,JSON.stringify(prices),{access:'private',addRandomSuffix:false,allowOverwrite:!!previous,ifMatch:previous?.blob.etag});
  }
 }catch{/* Retain last known dated prices. */}
 return Response.json(prices,{headers:{'Cache-Control':'public, s-maxage=3600'}});
}
