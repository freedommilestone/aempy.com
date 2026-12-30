import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {jsonScript} from './gallery-seo'
import type {Audience} from './age'
import {memberStorageKey} from './member-session-config'

export async function withGalleryFooter(html:string,audience?:Audience){
 const footer=await readFile(path.join(process.cwd(),'public/gallery/footer.html'),'utf8')
 const config={url:process.env.NEXT_PUBLIC_SUPABASE_URL||'',key:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||'',storageKey:memberStorageKey}
 const bootstrap='<script>window.AEMPY_AUTH_CONFIG='+jsonScript(config)+';</script><script src="/gallery/member-session.js"></script>'+
  (audience&&!html.includes('window.AEMPY_AUDIENCE=')?'<script>window.AEMPY_AUDIENCE='+jsonScript(audience)+';</script><script src="/gallery/age-client.js"></script>':'')
 // Older gallery templates use an implicit HTML head. Insert before their
 // first header (or main), so the shared bootstrap always precedes page JS.
 html=html.includes('</head>')?html.replace('</head>',()=>bootstrap+'</head>'):html.replace(/<(?:header|main)(?:\s|>)/i,match=>bootstrap+match)
 return html.replace('<!--site-footer-->',()=>footer)
}
