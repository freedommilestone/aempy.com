import {mediaDirectoryPage} from '../../../lib/media-directory-page'
import {readAudience} from '../../../lib/age-session'
export const dynamic='force-dynamic'
export async function GET(req:Request){return mediaDirectoryPage('movies',readAudience(req))}
