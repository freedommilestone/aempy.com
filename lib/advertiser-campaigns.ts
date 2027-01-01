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
 const reviews=await readAdReviews()
 return {drafts:drafts.rows.sort((a,b)=>b.updatedAt-a.updatedAt),reviews:reviews.rows.filter(r=>r.owner===owner).map(r=>({draftId:r.draft.id,draftVersion:r.draft.version,status:r.status,note:r.note})),delivery,legacyDraft,plans,gameCheckoutAvailable:gameEnabled()&&process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')===true,historyComplete:process.env.AEMPY_STORAGE_BACKEND!=='supabase-fresh'||process.env.AEMPY_PAYMENT_HISTORY_RECONCILED==='yes'}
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

export type AdReview={id:string;owner:string;draft:Draft;status:'pending'|'approved'|'rejected'|'withdrawn';created:number;updated:number;version:number;note:string}
const reviewPath='game-ad-drafts/reviews-v1.json'
export async function readAdReviews(){
 const blob=await get(reviewPath,{access:'private',useCache:false})
 const rows:AdReview[]=blob?.stream?await new Response(blob.stream).json():[]
 if(!Array.isArray(rows)||rows.length>5000)throw Error('Review queue unavailable')
 return {rows,etag:blob?.blob.etag}
}
async function updateReviews(fn:(rows:AdReview[])=>{status:number;error?:string;review?:AdReview}){
 for(let attempt=0;attempt<5;attempt++){
  const {rows,etag}=await readAdReviews(),result=fn(rows)
  if(result.error)return result
  try{await put(reviewPath,JSON.stringify(rows),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return result}catch(e){if(attempt===4)throw e}
 }
 throw Error('Review queue unavailable')
}
export async function requestAdReview(owner:string,input:Record<string,unknown>){
 const id=String(input.id||''),action=input.action
 if(!idPattern.test(id)||!['request-review','withdraw-review'].includes(String(action)))return {status:400,error:'Invalid review request'}
 const draft=(await read(owner)).rows.find(d=>d.id===id)
 if(!draft||draft.version!==input.version)return {status:409,error:'Refresh your current draft first.'}
 if(action==='request-review'&&(draft.archived||input.consent!==true))return {status:400,error:'Confirm sharing this draft with Aempy moderation.'}
 return updateReviews(rows=>{
  const old=rows.find(r=>r.owner===owner&&r.draft.id===id)
  if(action==='withdraw-review'){
   if(!old||old.status==='withdrawn')return {status:404,error:'Review not found'}
   old.status='withdrawn';old.updated=Date.now();old.version++;return {status:200,review:old}
  }
  if(old?.draft.version===draft.version&&['pending','approved'].includes(old.status))return {status:409,error:'This draft is already submitted'}
  if(!old&&(rows.length>=5000||rows.filter(r=>r.owner===owner).length>=50))return {status:429,error:'Review queue limit reached'}
  const now=Date.now(),review:AdReview={id:old?.id||crypto.randomUUID(),owner,draft:{...draft},status:'pending',created:now,updated:now,version:(old?.version||0)+1,note:''}
  if(old)rows[rows.indexOf(old)]=review;else rows.push(review)
  return {status:200,review}
 })
}
export async function decideAdReview(id:string,version:number,status:string,note:string){
 if(!idPattern.test(id)||!Number.isSafeInteger(version)||!['approved','rejected'].includes(status)||!note.trim()||note.trim().length>1000)return {status:400,error:'A valid review and decision note are required.'}
 const r=(await readAdReviews()).rows.find(r=>r.id===id)
 if(!r)return {status:404,error:'Review not found'}
 const draft=(await read(r.owner)).rows.find(d=>d.id===r.draft.id)
 if(status==='approved'&&(!draft||draft.archived||draft.version!==r.draft.version))return {status:409,error:'Advertiser draft changed. Request a fresh submission.'}
 return updateReviews(rows=>{
  const row=rows.find(r=>r.id===id)
  if(!row||row.status!=='pending'||row.version!==version||row.version!==r.version)return {status:409,error:'Review changed. Refresh before deciding.'}
  row.status=status as 'approved'|'rejected';row.note=note.trim();row.updated=Date.now();row.version++
  return {status:200,review:row}
 })
}
export async function approvedGameDraft(owner:string,ad:Record<string,unknown>,quantity:string){
 if(!idPattern.test(owner))return false
 const [drafts,reviews]=await Promise.all([read(owner),readAdReviews()])
 return drafts.rows.some(d=>!d.archived&&d.kind==='game'&&d.quantity===quantity&&['title','sponsor','pitch','url','theme'].every(k=>d[k as keyof Draft]===ad[k])&&reviews.rows.some(r=>r.owner===owner&&r.status==='approved'&&r.draft.id===d.id&&r.draft.version===d.version&&r.draft.quantity===quantity&&['title','sponsor','pitch','url','theme'].every(k=>r.draft[k as keyof Draft]===ad[k])))
}
