import {readAudience} from '../../../lib/age-session'
import {galleryFeed} from '../../../lib/gallery-feed'
import {getProfilesByChannelKeys} from '../../../lib/public-profile'
import {readPublicCatalog} from '../../../lib/gallery-posts'
export const dynamic='force-dynamic'
export async function GET(req:Request,{params}:{params:Promise<{name:string}>}){
 const {name}=await params
 if(!name.startsWith('@')||name.length<2||name.length>91)return new Response('Source unavailable',{status:404})
 const key=name.slice(1)
 // The internal short legacy channel key is not a public identity. Redirect
 // only if the public profile is unique and catalog ownership agrees.
 if(/^Player [a-f0-9]{7}$/.test(key)){
  try{
   const [profiles,catalog]=await Promise.all([getProfilesByChannelKeys([key]),readPublicCatalog()])
   const p=profiles.get(key),same=catalog.posts.filter(x=>x.channel===key)
   if(p?.publicId&&catalog.available&&same.every(x=>x.profileId===p.publicId))return new Response(null,{status:308,headers:{Location:'/profile/'+p.publicId,'Cache-Control':'public, max-age=300'}})
  }catch{/* No guessed redirect during an outage. */}
 }
 return galleryFeed({audience:readAudience(req),kind:'channel',id:key})
}
