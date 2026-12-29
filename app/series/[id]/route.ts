import {readAudience} from '../../../lib/age-session'
import {entertainmentSeries} from '../../../lib/entertainment-page'
export const dynamic='force-dynamic'
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){return entertainmentSeries((await params).id,readAudience(req))}
