import {communityPage} from '../../../lib/communities-page'
import {readAudience} from '../../../lib/age-session'
export const dynamic='force-dynamic'
export async function GET(req:Request,{params}:{params:Promise<{slug:string}>}){return communityPage((await params).slug,readAudience(req))}
