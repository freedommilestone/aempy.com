import {readAudience} from '../lib/age-session'
import {galleryFeed} from '../lib/gallery-feed'
export const dynamic='force-dynamic'
const redirect=(location:string)=>new Response(null,{status:307,headers:{Location:location}})
export async function GET(request:Request){
 const url=new URL(request.url)
 if(url.searchParams.get('write')==='article')return redirect('/create?type=article')
 if(url.searchParams.get('share')==='video')return redirect('/create?type=video')
 if(url.searchParams.get('create')==='1')return redirect('/create')
 return galleryFeed({kind:'home',audience:readAudience(request),feed:url.searchParams.get('feed')||undefined,samplePreview:url.searchParams.get('sample')==='1',legacyPlayer:/^[a-f0-9]{20}$/.test(url.searchParams.get('player')||'')})
}
