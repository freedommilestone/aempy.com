import {readAudience} from '../../../lib/age-session'
import {galleryFeed} from '../../../lib/gallery-feed'
export const dynamic='force-dynamic'
export async function GET(req:Request,{params}:{params:Promise<{name:string}>}){
 const {name}=await params
 if(!name.startsWith('@')||name.length<2||name.length>91)return new Response('Channel unavailable',{status:404})
 return galleryFeed({audience:readAudience(req),kind:'channel',id:name.slice(1)})
}
