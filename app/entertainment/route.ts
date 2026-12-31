export async function GET(req:Request){
 const url=new URL(req.url)
 return new Response(null,{status:308,headers:{Location:(url.searchParams.has('kind')?'/entertainment/ai':'/discover/watch')+url.search}})
}
