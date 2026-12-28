import {createClient} from '@supabase/supabase-js'

export async function verifiedMember(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
 if(!token)return null
 const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
 const {data,error}=await client.auth.getUser(token)
 return error||data.user?.is_anonymous?null:data.user
}

import {createHash} from 'node:crypto'
export async function articleAuthor(req:Request){
 const user=await verifiedMember(req)
 if(!user)return
 const hash=createHash('sha256').update('aempy-player:user:'+user.id).digest('hex')
 return {owner:'member:'+hash,channel:'Player '+hash.slice(0,7)}
}
