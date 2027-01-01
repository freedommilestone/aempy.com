import {hasStudioSession,SESSION_COOKIE} from '../../../lib/studio-auth'
import {privateHeaders,redirectAdmin} from '../../../lib/admin-pages'
import {cookies} from 'next/headers'
export async function POST(req:Request){
 if(!await hasStudioSession()||req.headers.get('origin')!==new URL(req.url).origin)return new Response('Unauthorized',{status:403,headers:privateHeaders})
 ;(await cookies()).delete(SESSION_COOKIE)
 return redirectAdmin()
}
