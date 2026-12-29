import {readAudience} from '../../lib/age-session'
import {galleryInfo} from '../../lib/gallery-info'
import {readDirectory} from '../../lib/game-directory'
import {htmlEscape} from '../../lib/gallery-seo'

export const dynamic='force-dynamic'
export async function GET(req:Request){
 const {games:discoverGames}=await readDirectory()
 const options=[...new Set(discoverGames.map(game=>game.name))].sort((a,b)=>a.localeCompare(b)).map(name=>'<option value="'+htmlEscape(name)+'"></option>').join('')
 const response=await galleryInfo('create.html',{'<!--game-options-->':options,'<!--age-context-->':'<script>window.AEMPY_AUDIENCE='+JSON.stringify(readAudience(req))+';</script><script src="/gallery/age-client.js"></script>'})
 return new Response(response.body,{headers:{'Content-Type':'text/html; charset=utf-8','X-Robots-Tag':'noindex, follow','Cache-Control':'private, no-store','Vary':'Cookie, Authorization'}})
}
