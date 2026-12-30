import 'server-only'
import {get,put} from '@/lib/private-storage'
import {createHash} from 'node:crypto'

export type Direction='up'|'down'
type Ballots=Record<string,Record<string,Direction>>
type Totals=Record<string,{up:number;down:number}>
type RatingNamespace='games'|'entertainment'
const path=(scope:RatingNamespace)=>scope+'/member-ratings-v1.json'
const validId=(id:unknown,scope:RatingNamespace):id is string=>typeof id==='string'&&(scope==='games'?/^[a-z0-9][a-z0-9-]{0,99}$/.test(id)&&!['constructor','prototype'].includes(id):/^title-[a-z0-9][a-z0-9-]{0,99}$/.test(id)||/^series-[a-z0-9][a-z0-9-]{0,59}-[a-f0-9]{16}$/.test(id)||/^ai-[A-Za-z0-9_-]{11}-[0-9]{1,16}$/.test(id))
const accountKey=(id:string,scope:RatingNamespace)=>createHash('sha256').update(scope==='games'?'aempy-game-rating:v1:'+id:'aempy-entertainment-rating:v1:'+id).digest('hex')
export function ratingInput(value:unknown,scope:RatingNamespace='games'):{id:string;vote:Direction|null}|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null
 const {id,vote}=value as Record<string,unknown>
 return validId(id,scope)&&(vote==='up'||vote==='down'||vote===null)?{id,vote}:null
}
async function read(scope:RatingNamespace){
 const res=await get(path(scope),{access:'private',useCache:false})
 const data=res?.stream?await new Response(res.stream).json():{}
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid rating store')
 // Null-prototype maps prevent special object keys from entering mutations.
 const ballots:Ballots=Object.create(null)
 for(const [id,rows] of Object.entries(data)){
  if(!validId(id,scope)||!rows||typeof rows!=='object'||Array.isArray(rows))throw Error('Invalid rating store')
  const list:Record<string,Direction>=Object.create(null)
  for(const [key,vote] of Object.entries(rows)){
   if(!/^[a-f0-9]{64}$/.test(key)||vote!=='up'&&vote!=='down')throw Error('Invalid rating store')
   list[key]=vote
  }
  ballots[id]=list
 }
 return {ballots,etag:res?.blob.etag}
}
function aggregate(ballots:Ballots,allowed?:Set<string>,userId?:string,scope:RatingNamespace='games'){
 const ratings:Totals=Object.create(null),mine:Record<string,Direction>=Object.create(null)
 const key=userId?accountKey(userId,scope):null
 for(const [id,rows] of Object.entries(ballots)){
  if(allowed&&!allowed.has(id))continue
  let up=0,down=0
  for(const vote of Object.values(rows)){if(vote==='up')up++;else down++}
  if(up+down)ratings[id]={up,down}
  if(key&&rows[key])mine[id]=rows[key]
 }
 return {ratings,mine}
}
export async function readRatings(allowed?:Set<string>,userId?:string,scope:RatingNamespace='games'){
 return aggregate((await read(scope)).ballots,allowed,userId,scope)
}
export async function setRating(id:string,userId:string,vote:Direction|null,scope:RatingNamespace='games'){
 if(!validId(id,scope)||!userId||vote!==null&&vote!=='up'&&vote!=='down')throw Error('Invalid vote')
 const key=accountKey(userId,scope)
 for(let attempt=0;attempt<4;attempt++){
  const {ballots,etag}=await read(scope)
  const row=ballots[id]??(ballots[id]=Object.create(null))
  const before=row[key]??null
  // Repeated writes with the same intended choice do not create more votes.
  if(before===vote){
   const {ratings}=aggregate(ballots,new Set([id]))
   return {id,rating:ratings[id]??{up:0,down:0},vote}
  }
  if(vote)row[key]=vote;else delete row[key]
  if(!Object.keys(row).length)delete ballots[id]
  // Guard storage size until traffic warrants dedicated relational storage.
  if(!before&&vote&&Object.values(ballots).reduce((n,r)=>n+Object.keys(r).length,0)>100000)throw Error('Rating store full')
  try{
   await put(path(scope),JSON.stringify(ballots),{access:'private',addRandomSuffix:false,contentType:'application/json',allowOverwrite:!!etag,ifMatch:etag})
   const {ratings}=aggregate(ballots,new Set([id]))
   return {id,rating:ratings[id]??{up:0,down:0},vote}
  }catch(error){if(attempt===3)throw error}
 }
 throw Error('Rating store unavailable')
}
