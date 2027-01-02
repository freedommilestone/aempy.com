import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {jsonScript} from './gallery-seo'
import type {Audience} from './age'
import {memberStorageKey} from './member-session-config'

export async function withGalleryFooter(html:string,audience?:Audience){
 const footer=await readFile(path.join(process.cwd(),'public/gallery/footer.html'),'utf8')
 const config={url:process.env.NEXT_PUBLIC_SUPABASE_URL||'',key:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||'',storageKey:memberStorageKey}
 // A saved session is only a loading hint, never identity or authorization.
 // Set it before any header can paint. The verified profile still comes from
 // /profiles; no profile fields are saved to localStorage.
 const bootstrap='<link rel="stylesheet" href="/gallery/context-search.css?v=screen-simple-20270102"><script src="/gallery/context-search.js?v=screen-simple-20270102"></script><script>window.AEMPY_AUTH_CONFIG='+jsonScript(config)+';try{var s=JSON.parse(localStorage.getItem(window.AEMPY_AUTH_CONFIG.storageKey)||"null");if(s&&s.user&&s.user.id&&((typeof s.access_token==="string"&&s.expires_at>Date.now()/1000)||typeof s.refresh_token==="string"&&s.refresh_token))document.documentElement.dataset.aempyAvatarPending="true"}catch{}</script><style>html[data-aempy-avatar-pending] .mobileProfileTrigger:not([data-avatar-state])>svg{visibility:hidden}</style><script src="/gallery/member-session.js"></script>'+
  (audience&&!html.includes('window.AEMPY_AUDIENCE=')?'<script>window.AEMPY_AUDIENCE='+jsonScript(audience)+';</script><script src="/gallery/age-client.js"></script>':'')
 // Older gallery templates use an implicit HTML head. Insert before their
 // first header (or main), so the shared bootstrap always precedes page JS.
 html=html.includes('</head>')?html.replace('</head>',()=>bootstrap+'</head>'):html.replace(/<(?:header|main)(?:\s|>)/i,match=>bootstrap+match)
 return html.replace('<!--site-footer-->',()=>footer).replace(/(src="\/gallery\/comments\.js|href="\/gallery\/(?:comments|videos)\.css)(?:\?v=[^"]*)?"/g,'$1?v=connections-screen-20270102"').replace(/(src="\/gallery\/(?:post-navigation|discover|media-directory|communities|member-profile|interests|saved-library|entertainment|repost-collections)\.js)(?:\?v=[^"]*)?"/g,'$1?v=connections-screen-20270102"').replace(/(src="\/gallery\/videos\.js)(?:\?v=[^"]*)?"/g,'$1?v=home-fast-feed-20270102"')
}
