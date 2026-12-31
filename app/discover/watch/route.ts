import {mediaDirectoryPage} from '../../../lib/media-directory-page'
import {readAudience} from '../../../lib/age-session'
export const dynamic='force-dynamic'
export async function GET(req:Request){
 const url=new URL(req.url)
 if(url.searchParams.has('kind'))return new Response(null,{status:308,headers:{Location:'/entertainment/ai'+url.search}})
 return mediaDirectoryPage('all',readAudience(req))
}
