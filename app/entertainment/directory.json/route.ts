import {mediaTitles,publicMediaTitle} from '../../../lib/media-directory'
export const dynamic='force-static'
export async function GET(){return Response.json({name:'Aempy Entertainment Directory',count:mediaTitles.length,titles:mediaTitles.map(publicMediaTitle)},{headers:{'Cache-Control':'public, max-age=3600','X-Robots-Tag':'noindex, follow'}})}
