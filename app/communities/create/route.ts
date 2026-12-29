import {createCommunityPage} from '../../../lib/communities-page'
import {readAudience} from '../../../lib/age-session'
export const dynamic='force-dynamic'
export async function GET(req:Request){return createCommunityPage(readAudience(req))}
