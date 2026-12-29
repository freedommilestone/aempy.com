import {steamSnapshot} from '../../../lib/discover-metrics'
export const dynamic='force-static'
export async function GET(){return Response.json(steamSnapshot,{headers:{'Cache-Control':'public, max-age=3600, s-maxage=3600','X-Robots-Tag':'noindex, follow'}})}
