// Keep old main-directory bookmarks and backlinks valid. Subcategory pages,
// chart/data APIs and submission/ad tools remain at their existing /games/* URLs.
export const dynamic='force-dynamic'
export async function GET(req:Request){
 return new Response(null,{status:308,headers:{Location:'/discover'+new URL(req.url).search,'Cache-Control':'public, max-age=3600'}})
}
