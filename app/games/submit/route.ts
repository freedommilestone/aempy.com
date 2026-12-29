import {galleryInfo} from '../../../lib/gallery-info'
import {genres,platforms,releaseStatuses} from '../../../lib/game-directory'
import {htmlEscape as e} from '../../../lib/gallery-seo'
export const dynamic='force-static'
export async function GET(){
 const options=(values:string[])=>values.map(x=>'<option>'+e(x)+'</option>').join('')
 const page=await galleryInfo('submit-game.html',{'<!--genres-->':options(genres),'<!--platforms-->':platforms.map(p=>'<label class="submitPlatform"><input type="checkbox" name="platform" value="'+e(p)+'"> '+e(p)+'</label>').join(''),'<!--release-statuses-->':options(releaseStatuses)})
 return new Response(page.body,{headers:{'Content-Type':'text/html; charset=utf-8','X-Robots-Tag':'noindex, follow'}})
}
