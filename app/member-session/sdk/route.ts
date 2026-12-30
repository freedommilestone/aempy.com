import {readFile} from 'node:fs/promises'
import path from 'node:path'
export const dynamic='force-dynamic'
// Serve the exact installed SDK, same origin. Guests never download it.
export async function GET(){
 const body=await readFile(path.join(process.cwd(),'node_modules/@supabase/supabase-js/dist/umd/supabase.js'))
 return new Response(new Uint8Array(body),{headers:{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}})
}
