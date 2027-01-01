import {apiRateGuard} from '../../../../lib/security-rate-limit'
import {manageAgentKey} from '../../../../lib/agent-access'
export const dynamic='force-dynamic'
export async function GET(req:Request){return await apiRateGuard(req,'agent-key-api')??manageAgentKey(req)}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin)return manageAgentKey(req)
 return await apiRateGuard(req,'agent-key-api')??manageAgentKey(req)
}
export const DELETE=manageAgentKey
