import {entertainmentPage} from '../../../lib/entertainment-page'
import {readAudience} from '../../../lib/age-session'
export const dynamic='force-dynamic'
export async function GET(req:Request){return entertainmentPage(readAudience(req))}
