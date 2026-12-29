import {readAudience} from '../../lib/age-session'
import {entertainmentPage} from '../../lib/entertainment-page'
export const dynamic='force-dynamic'
export async function GET(req:Request){return entertainmentPage(readAudience(req))}
