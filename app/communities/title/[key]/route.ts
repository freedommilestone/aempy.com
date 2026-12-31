import {titleCommunityPage} from '../../../../lib/communities-page'
import {readAudience} from '../../../../lib/age-session'
export const dynamic='force-dynamic'
export async function GET(req:Request,{params}:{params:Promise<{key:string}>}){return titleCommunityPage((await params).key,readAudience(req))}
