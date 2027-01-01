import {hasStudioSession} from '../../../lib/studio-auth'
import {adminOverview,queues,queueData,type Queue} from '../../../lib/admin-operations'
import {privateHeaders} from '../../../lib/admin-pages'
export const dynamic='force-dynamic'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:privateHeaders})
export async function GET(req:Request){
 if(!await hasStudioSession())return reply({error:'Unauthorized'},401)
 const params=new URL(req.url).searchParams,key=params.get('queue')
 if(!key)return reply(await adminOverview())
 const offset=Number(params.get('offset')||'0')
 if(!Object.hasOwn(queues,key)||!Number.isSafeInteger(offset)||offset<0||offset>100000)return reply({error:'Invalid queue or offset'},400)
 return reply({version:1,queue:key,offset,pageSize:30,...await queueData(key as Queue,offset)})
}
