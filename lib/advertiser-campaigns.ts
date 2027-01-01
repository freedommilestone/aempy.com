import {get,put} from '@/lib/private-storage'
import {creative,plans,advertiserDelivery,gameEnabled} from './boosts'
import {safeSponsorUrl} from './sponsor-url'

export const formats=['game','boost','entertainment','comment'] as const
export type Format=typeof formats[number]
export type Draft={id:string;kind:Format;title:string;sponsor:string;pitch:string;url:string;theme:string;quantity:string|null;createdAt:number;updatedAt:number;version:number;archived:boolean}
type Fields=Omit<Draft,'id'|'createdAt'|'updatedAt'|'version'|'archived'>
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const text=(v:unknown,max:number)=>typeof v==='string'&&v.trim()&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v.trim())?v.trim():null
function postUrl(value:unknown,kind:Format){
 if(typeof value!=='string'||value.length>250||/[\s\\\x00-\x1f\x7f]/.test(value))return null
 try{
  const parsed=new URL(value,'https://www.aempy.com')
  if(parsed.protocol!=='https:'||!['aempy.com','www.aempy.com'].includes(parsed.hostname)||parsed.username||parsed.password||parsed.port||parsed.search||parsed.hash)return null
  if(!/^\/(watch|articles)\/[-\w]{11}$/.test(parsed.pathname)||kind==='boost'&&!parsed.pathname.startsWith('/watch/'))return null
  return 'https://www.aempy.com'+parsed.pathname
 }catch{return null}
}
export function fields(value:unknown):Fields|null{
 if(!value||typeof value!=='object')return null
 const v=value as Record<string,unknown>,kind=v.kind as Format
 if(!formats.includes(kind))return null
 const title=text(v.title,60)
 if(!title)return null
 const quantity=kind==='game'||kind==='boost'?typeof v.quantity==='string'&&Object.hasOwn(plans,v.quantity)?v.quantity:null:null
 if((kind==='game'||kind==='boost')&&!quantity)return null
 if(kind==='game'){
  const ad=creative({title,sponsor:text(v.sponsor,48)||'',pitch:text(v.pitch,150)||'',url:text(v.url,300)||'',theme:typeof v.theme==='string'?v.theme:''})
  return ad?{...ad,kind,quantity}:null
 }
 if(kind==='entertainment'){
  const sponsor=text(v.sponsor,48),pitch=text(v.pitch,150),url=safeSponsorUrl(v.url)
  return sponsor&&pitch&&url?{kind,title,sponsor,pitch,url,theme:'night',quantity:null}:null
 }
 const url=postUrl(v.url,kind)
 if(!url)return null
 const pitch=kind==='comment'?text(v.pitch,150):''
 if(kind==='comment'&&!pitch)return null
 return {kind,title,sponsor:'',pitch:pitch||'',url,theme:'night',quantity}
}
const path=(owner:string)=>{if(!idPattern.test(owner))throw Error('Invalid account.');return 'game-ad-drafts/'+owner+'/campaigns-v1.json'}
async function read(owner:string){
 const blob=await get(path(owner),{access:'private',useCache:false})
 const rows:Draft[]=blob?.stream?await new Response(blob.stream).json():[]
 if(!Array.isArray(rows)||rows.length>50)throw Error('Campaign drafts temporarily unavailable.')
 return {rows,etag:blob?.blob.etag}
}
export async function advertiserSnapshot(owner:string){
 const [drafts,delivery,legacy]=await Promise.all([read(owner),advertiserDelivery(owner).catch(()=>null),get('game-ad-drafts/'+owner+'.json',{access:'private',useCache:false})])
 const old=legacy?.stream?await new Response(legacy.stream).json():null
 const legacyDraft=old?fields({kind:'game',...old.ad,quantity:old.quantity}):null
 return {drafts:drafts.rows.sort((a,b)=>b.updatedAt-a.updatedAt),delivery,legacyDraft,plans,gameCheckoutAvailable:gameEnabled()&&process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')===true,historyComplete:process.env.AEMPY_STORAGE_BACKEND!=='supabase-fresh'||process.env.AEMPY_PAYMENT_HISTORY_RECONCILED==='yes'}
}
export async function modifyDraft(owner:string,input:Record<string,unknown>){
 const action=input.action,id=typeof input.id==='string'?input.id:''
 if(!idPattern.test(id)||!['create','edit','archive','restore'].includes(String(action)))return {status:400,error:'Invalid campaign request.'}
 const data=action==='create'||action==='edit'?fields(input.draft):null
 if((action==='create'||action==='edit')&&!data)return {status:400,error:'Check the campaign fields, package and destination link.'}
 for(let attempt=0;attempt<5;attempt++){
  const {rows,etag}=await read(owner),index=rows.findIndex(row=>row.id===id),old=rows[index]
  let row:Draft
  if(action==='create'){
   if(old)return {status:200,draft:old}
   if(rows.length>=50)return {status:429,error:'You have reached the 50 campaign draft limit.'}
   const now=Date.now();row={...data!,id,createdAt:now,updatedAt:now,version:1,archived:false};rows.push(row)
  }else{
   if(!old)return {status:404,error:'Campaign draft not found.'}
   if(old.version!==input.version)return {status:409,error:'This draft changed. Refresh your dashboard before editing.'}
   if(action==='edit'&&old.archived)return {status:409,error:'Restore this draft before editing.'}
   row={...old,...(data||{}),updatedAt:Date.now(),version:old.version+1,archived:action==='archive'?true:action==='restore'?false:old.archived}
   rows[index]=row
  }
  try{
   await put(path(owner),JSON.stringify(rows),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'})
   return {status:200,draft:row}
  }catch(e){if(attempt===4)throw e}
 }
 throw Error('Campaign drafts temporarily unavailable.')
}
