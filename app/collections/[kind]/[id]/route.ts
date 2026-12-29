import {readAudience} from '../../../../lib/age-session'
import {topicPage,playerPage,profilePage} from '../../../../lib/repost-page'
export const dynamic='force-dynamic'
export async function GET(req:Request,{params}:{params:Promise<{kind:string;id:string}>}){
 const {kind,id}=await params,audience=readAudience(req)
 return kind==='player'?playerPage(id,audience):kind==='profile'?profilePage(id,audience):topicPage(kind,id,audience)
}
