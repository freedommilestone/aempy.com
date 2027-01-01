import {apiRateGuard,readBoundedJson} from '../../lib/security-rate-limit'
import {memberContext} from '../../lib/member'
import {audienceFromBirthdate,contentAllowed} from '../../lib/age'
import {readDirectory} from '../../lib/game-directory'
import {readPublicCatalog} from '../../lib/gallery-posts'
import {parsePreferences,readPreferences,savePreferences,interestTopics,preferenceSignals,creatorSuggestions} from '../../lib/preferences'
import {normalizeGame} from '../../lib/discover-catalog'
export const dynamic='force-dynamic'
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization'}})
async function context(req:Request){
 const member=await memberContext(req)
 if(!member)return null
 const {data,error}=await member.client.from('aempy_birthdays').select('birth_date').eq('user_id',member.user.id).maybeSingle()
 if(error)throw error
 const audience=audienceFromBirthdate(data?.birth_date)
 return audience==='guest'?null:{member,audience}
}
async function options(audience:'adult'|'teen'){
 const [directory,catalog]=await Promise.all([readDirectory(),readPublicCatalog()])
 if(!directory.available||!catalog.available)throw Error('Discovery unavailable.')
 const eligible=catalog.posts.filter(p=>contentAllowed(p,audience))
 // For teen accounts, offer specific titles only where suitable content exists.
 // Generic interests are safe to express even when no matching posts exist.
 const eligibleNames=new Set(eligible.filter(p=>!p.ai&&!p.mediaTitleId).map(p=>normalizeGame(p.game)))
 const games=audience==='adult'?directory.games:directory.games.filter(g=>g.aliases.some(a=>eligibleNames.has(a)))
 return {games,creators:creatorSuggestions(eligible)}
}
export async function GET(req:Request){
 const rate=await apiRateGuard(req,'preference-api');if(rate)return rate
 try{
  const ctx=await context(req);if(!ctx)return json({error:'Confirm your account and age first.'},401)
  const {value}=await readPreferences(ctx.member.user.id)
  if(new URL(req.url).searchParams.get('options')==='1'){
   const {games,creators}=await options(ctx.audience)
   return json({preferences:value,topics:interestTopics.map(t=>({id:t.id,label:t.label,icon:t.icon})),games:games.map(g=>({id:String(g.id),name:g.name,genre:g.genre,art:g.art,top:g.top})),creators})
  }
  if(new URL(req.url).searchParams.get('status')==='1')return json({preferences:value})
  const directory=value.games.length||value.topics.length?await readDirectory():{games:[]}
  return json({preferences:value,signals:preferenceSignals(value,directory.games)})
 }catch{return json({error:'Preferences are temporarily unavailable.'},503)}
}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return json({error:'Invalid request.'},403)
 if(Number(req.headers.get('content-length'))>8000)return json({error:'Request too large.'},413)
 const rate=await apiRateGuard(req,'preference-api');if(rate)return rate
 try{
  const ctx=await context(req);if(!ctx)return json({error:'Confirm your account and age first.'},401)
  const input=await readBoundedJson(req,8000);if(input instanceof Response)return input
  // Skip is a genuine choice; no default follows or forced interests.
  const {value:current}=await readPreferences(ctx.member.user.id)
  if(input?.skip===true){const value={...current,completed:true};await savePreferences(ctx.member.user.id,value);return json({preferences:value})}
  const {games}=await options(ctx.audience)
  const value=parsePreferences(input,new Set(games.map(g=>String(g.id))))
  if(!value||!value.completed)return json({error:'Choose up to 8 interests and 12 available games.'},400)
  await savePreferences(ctx.member.user.id,value)
  return json({preferences:value,signals:preferenceSignals(value,games)})
 }catch{return json({error:'Could not save preferences. Try again.'},503)}
}
