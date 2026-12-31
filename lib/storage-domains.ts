/**
 * A lossless domain-routing layer for the existing private records.
 * This is intentionally not a semantic rewrite of historical JSON: exact
 * bytes and conditional-write ETags remain the compatibility contract.
 */
export const DOCUMENTS='aempy_storage_documents'
export const storageDomains=[
 {table:'aempy_post_records',exact:['community/videos.json'],prefix:['editorial/']},
 {table:'aempy_comment_records',exact:[],prefix:['comments/']},
 {table:'aempy_engagement_records',exact:['community/reposts.json','community/viewers.json'],prefix:[]},
 {table:'aempy_follow_records',exact:['community/subscriptions.json','community/profile-follows-v1.json','community/profile-follow-opt-in-v1.json'],prefix:[]},
 {table:'aempy_collection_records',exact:['community/saved-collections-v1.json'],prefix:[]},
 {table:'aempy_community_records',exact:['community/creator-communities-v1.json'],prefix:[]},
 {table:'aempy_activity_records',exact:['community/interest-library-v1.json'],prefix:[]},
 {table:'aempy_preference_records',exact:[],prefix:['community/preferences/']},
 {table:'aempy_directory_records',exact:['community/game-submissions.json','games/us-prices.json'],prefix:[]},
 {table:'aempy_rating_records',exact:['games/member-ratings-v1.json','entertainment/member-ratings-v1.json'],prefix:[]},
 {table:'aempy_moderation_records',exact:[],prefix:['moderation/']},
 {table:'aempy_earnings_records',exact:[],prefix:['creator-earnings/','comment-payouts/']},
 {table:'aempy_advertising_records',exact:['community/boosts-live.json','community/boosts-test.json'],prefix:['game-ad-drafts/','comment-sponsor-clicks/']},
 {table:'aempy_notification_records',exact:['community/confirmed-comment-notices-v1.json'],prefix:['notifications/']},
 {table:'aempy_support_records',exact:[],prefix:['support/']}
] as const
export const documentTables=[DOCUMENTS,...storageDomains.map(d=>d.table)] as const
export function documentTable(path:string){
 for(const domain of storageDomains){
  if((domain.exact as readonly string[]).includes(path)||domain.prefix.some(prefix=>path.startsWith(prefix)))return domain.table
 }
 // Historical/unknown JSON must never be silently excluded from migration.
 return DOCUMENTS
}
export function candidateTables(prefix:string){
 const exclusive=storageDomains.find(d=>d.prefix.some(p=>prefix.startsWith(p)))
 if(exclusive)return [exclusive.table]
 return [DOCUMENTS,...storageDomains.filter(d=>d.exact.some(p=>p.startsWith(prefix))||d.prefix.some(p=>p.startsWith(prefix))).map(d=>d.table)]
}
