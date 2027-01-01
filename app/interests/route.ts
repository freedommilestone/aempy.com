export const dynamic='force-dynamic'
export async function GET(req:Request){
 const url=new URL(req.url),key=url.searchParams.get('people')||url.searchParams.get('add')||''
 const dest=/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(key)?'/communities/title/'+encodeURIComponent(key):'/account?view=profile&section=interests'
 return new Response(null,{status:307,headers:{Location:dest,'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}})
}
