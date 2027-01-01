import {get,put} from '@/lib/private-storage'
import {validPublicId} from './profile'

// A private, receipt-deduplicated record of confirmed live supporter payments.
// This is an earnings history, not a cash balance or a payout/refund ledger.
export type CreatorEarning={receipt:string;thread:string;at:number;gross:number;share:number;held?:true}
const threadValid=(s:string)=>/^[\w-]{11}-\d{1,16}$/.test(s)||/^badge:[a-f0-9]{64}:(?:game|show):[a-z0-9][a-z0-9-]{0,99}:(?:legacy|[a-f0-9]{32})$/.test(s)
const valid=(e:CreatorEarning)=>!!e&&/^[a-f0-9]{64}$/.test(e.receipt)&&threadValid(e.thread)&&Number.isSafeInteger(e.at)&&e.at>0&&Number.isSafeInteger(e.gross)&&e.gross>=100&&e.gross<=50000&&Number.isSafeInteger(e.share)&&e.share>=0&&e.share<=e.gross&&(e.held===undefined||e.held===true)
const month=(at:number)=>new Date(at).toISOString().slice(0,7)
const path=(profileId:string,period:string)=>'creator-earnings/v1/'+profileId+'/'+period+'.json'
export const estimatedShare=(gross:number)=>Math.round(gross*70/100)
async function readMonth(profileId:string,period:string){
 const b=await get(path(profileId,period),{access:'private',useCache:false})
 const rows:CreatorEarning[]=b?.stream?await new Response(b.stream).json():[]
 if(!Array.isArray(rows)||rows.some(e=>!valid(e)))throw Error('Earnings records unavailable.')
 return {rows,etag:b?.blob.etag}
}
export async function recordCreatorEarning(profileId:string,e:CreatorEarning){
 if(!validPublicId(profileId)||!valid(e)||e.at>Date.now()+60000)throw Error('Invalid earning record.')
 // Month sharding bounds the read cost of the 30-day dashboard. No receipts
 // are dropped to meet a count cap. A duplicate confirmed webhook is a no-op.
 const period=month(e.at)
 for(let i=0;i<5;i++){
  const {rows,etag}=await readMonth(profileId,period)
  const old=rows.find(r=>r.receipt===e.receipt)
  if(old){
   if(old.thread!==e.thread||old.gross!==e.gross||old.share!==e.share)throw Error('Conflicting receipt requires reconciliation.')
   // A late completion can never release a financial hold. Keep the original
   // timestamp and gross history rather than rewriting it as a zero payment.
   if(old.held||!e.held)return
   old.held=true
  }
  try{await put(path(profileId,period),JSON.stringify(old?rows:[...rows,e]),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'});return}catch(error){if(i===4)throw error}
 }
}
export async function readRecentCreatorEarnings(profileId:string,from:number,to:number){
 if(!validPublicId(profileId))throw Error('Invalid profile.')
 // Read one extra prior calendar month so a legacy confirmation dated in
 // the next month cannot be double-counted or bypass a checkout-date hold.
 const periods=[...new Set(Array.from({length:64},(_,i)=>month(to-i*86400000)))]
 const results=await Promise.all(periods.map(p=>readMonth(profileId,p)))
 const unique=new Map<string,CreatorEarning>()
 for(const e of results.flatMap(r=>r.rows)){const prior=unique.get(e.receipt);if(!prior||e.held&&!prior.held)unique.set(e.receipt,e)}
 return [...unique.values()].filter(e=>!e.held&&e.at>=from&&e.at<=to)
}
export function validEarningThread(thread:string){return threadValid(thread)}
