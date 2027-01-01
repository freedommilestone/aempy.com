import {renderDiscover} from '../../lib/discover-page'
import {readAudience} from '../../lib/age-session'
export const dynamic='force-dynamic'
export async function GET(req:Request){const query=new URL(req.url).searchParams;return renderDiscover('all',readAudience(req),query.get('sample')==='1',query.get('view')==='charts')}
