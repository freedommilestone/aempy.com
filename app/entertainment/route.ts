import {mediaDirectoryPage} from '../../lib/media-directory-page'
export const dynamic='force-dynamic'
export async function GET(req:Request){
 const url=new URL(req.url)
 if(url.searchParams.has('kind'))return Response.redirect(new URL('/entertainment/ai'+url.search,url.origin),308)
 return mediaDirectoryPage()
}
