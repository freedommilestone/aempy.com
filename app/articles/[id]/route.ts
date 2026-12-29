import {galleryFeed} from '../../../lib/gallery-feed'
export const dynamic='force-dynamic'
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params
 if(!/^[\w-]{11}$/.test(id))return new Response('Article unavailable',{status:404})
 return galleryFeed({kind:'article',id,origin:new URL(req.url).origin})
}
