import {readAudience} from '../../../lib/age-session'
import {galleryFeed} from '../../../lib/gallery-feed'
export const dynamic='force-dynamic'
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params
 return galleryFeed({audience:readAudience(req),kind:'game',id})
}
