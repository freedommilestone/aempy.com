import {createClient} from '@supabase/supabase-js'
import {createHash} from 'node:crypto'
import {parseIdentity,type PublicIdentity} from './profile'

export async function memberContext(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
 if(!token)return null
 const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:'Bearer '+token}}})
 const {data,error}=await client.auth.getUser(token)
 return error||!data.user||data.user.is_anonymous?null:{user:data.user,client}
}
export async function verifiedMember(req:Request){
 return (await memberContext(req))?.user??null
}
export async function verifiedProfile(req:Request):Promise<{user:NonNullable<Awaited<ReturnType<typeof verifiedMember>>>;profile:PublicIdentity|null}|null>{
 const member=await memberContext(req)
 if(!member)return null
 const {data,error}=await member.client.from('aempy_profiles').select('username,display_name').eq('user_id',member.user.id).maybeSingle()
 if(error)throw error
 return {user:member.user,profile:data?parseIdentity({username:data.username,displayName:data.display_name}):null}
}
export async function articleAuthor(req:Request){
 const user=await verifiedMember(req)
 if(!user)return
 const hash=createHash('sha256').update('aempy-player:user:'+user.id).digest('hex')
 return {owner:'member:'+hash,channel:'Player '+hash.slice(0,7)}
}
