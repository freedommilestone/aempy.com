import {renderDiscover} from '../../lib/discover-page'
import {readAudience} from '../../lib/age-session'
export const dynamic='force-dynamic'
export async function GET(req:Request){return renderDiscover('all',readAudience(req),new URL(req.url).searchParams.get('sample')==='1')}
