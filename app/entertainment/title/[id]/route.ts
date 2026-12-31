import {mediaTitlePage} from '../../../../lib/media-directory-page'
import {readAudience} from '../../../../lib/age-session'
export const dynamic='force-dynamic'
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){return mediaTitlePage((await params).id,readAudience(req),new URL(req.url).searchParams.get('sort')==='recent'?'recent':'popular')}
