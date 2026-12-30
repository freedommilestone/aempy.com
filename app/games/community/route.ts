import {readRatings} from '../../../lib/game-ratings'
import {readDirectory} from '../../../lib/game-directory'
export const dynamic='force-dynamic'
// Legacy Steam-table positive count, now derived only from member ratings.
// Historical anonymous/browser votes are not imported or editable here.
export async function GET(){
 try{
  const directory=await readDirectory()
  if(!directory.available)throw Error('Directory unavailable')
  const {ratings}=await readRatings(new Set(directory.games.map(g=>String(g.id))))
  return Response.json(Object.fromEntries(Object.entries(ratings).map(([id,r])=>[id,r.up])),{headers:{'Cache-Control':'public, max-age=0, s-maxage=30'}})
 }catch{return Response.json({error:'Ratings unavailable.'},{status:503,headers:{'Cache-Control':'no-store'}})}
}
export async function POST(){
 return Response.json({error:'Browser-only voting has been retired. Sign in and vote on Discover.'},{status:410,headers:{'Cache-Control':'private, no-store'}})
}
