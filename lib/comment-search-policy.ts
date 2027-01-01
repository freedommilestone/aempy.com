// Consent and moderation eligibility are separate from payment confirmation.
// Only the exact live-confirmed text and public identity reviewed may be indexed.
import {createHash} from 'node:crypto'
import {normalizedUsername,validDisplayName,validPublicId} from './profile'
import {safeSponsorUrl,validSponsorId} from './sponsor-url'
export type SearchEntry={
 receipt?:string;name?:string;username?:string;profileId?:string;message?:string;created?:number
 live?:boolean;paymentHeld?:boolean;searchConsent?:boolean;searchReview?:{at:number;version:string;status:'approved'|'rejected'}
 media?:string;sponsorUrl?:string;sponsorId?:string
}
export function searchVersion(entry:SearchEntry){
 return createHash('sha256').update(JSON.stringify([entry.created,entry.name,entry.username,entry.profileId,entry.message,entry.media||'',entry.sponsorUrl||'',entry.sponsorId||''])).digest('hex')
}
export function eligibleSearchComment(entry:SearchEntry){
 const msg=typeof entry?.message==='string'?entry.message.trim():''
 return entry?.live===true&&entry.paymentHeld!==true&&entry.searchConsent===true&&typeof msg==='string'&&msg.length>=30&&msg.length<=400&&
  (msg.match(/[\p{L}\p{N}]/gu)||[]).length>=20&&
  // Reject markup, link dumps and email addresses from the public text. Sponsors have a separate reviewed link.
  !/(?:https?:\/\/|www\.|[\w.%+-]+@[\w.-]+\.[a-z]{2,}|<[^>]*>)/i.test(msg)&&
  !entry.media&&((!entry.sponsorUrl&&!entry.sponsorId)||(!!safeSponsorUrl(entry.sponsorUrl)&&validSponsorId(entry.sponsorId)))&&typeof entry.name==='string'&&!!validDisplayName(entry.name)&&normalizedUsername(entry.username)===entry.username&&
  validPublicId(entry.profileId)&&typeof entry.created==='number'&&Number.isFinite(entry.created)&&entry.created>0&&entry.created<=8640000000000000
}
export function isApprovedSearchComment(entry:SearchEntry){
 return eligibleSearchComment(entry)&&entry.searchReview?.status==='approved'&&
  Number.isFinite(entry.searchReview.at)&&entry.searchReview.at>0&&entry.searchReview.version===searchVersion(entry)
}
export function searchableCommentStatus(entry:SearchEntry){
 if(!entry.searchConsent)return 'private' as const
 if(isApprovedSearchComment(entry))return 'approved' as const
 if(entry.searchReview?.status==='rejected'&&entry.searchReview.version===searchVersion(entry))return 'rejected' as const
 return 'pending' as const
}
