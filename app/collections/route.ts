import {readAudience} from '../../lib/age-session'
import {collectionsPage} from '../../lib/repost-page'
export const dynamic='force-dynamic'
export async function GET(req:Request){return collectionsPage(readAudience(req))}
