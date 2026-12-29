import {readDirectory,publicGame} from '../../../lib/game-directory'
export const dynamic='force-dynamic'
export async function GET(){
 const {games,available}=await readDirectory()
 if(!available&&process.env.VERCEL_ENV==='production')return Response.json({error:'Directory temporarily unavailable'},{status:503,headers:{'Retry-After':'60'}})
 return Response.json({name:'Aempy Game Directory',count:games.length,games:games.map(g=>({...publicGame(g),url:'https://www.aempy.com/game/'+g.id}))},{headers:{'Cache-Control':'public, max-age=60, s-maxage=60','X-Robots-Tag':'noindex, follow'}})
}
