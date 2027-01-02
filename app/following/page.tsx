import Account from '../account/Account'
import {redirect} from 'next/navigation'
import '../account/account.css'

export const metadata = {title:'Following | Aempy',description:'Your private list of creators and followers.',robots:{index:false,follow:false}}

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const q=await searchParams;if(q.view==='followers'){const params=new URLSearchParams();for(const [key,value] of Object.entries(q)){if(key==='view')continue;for(const v of Array.isArray(value)?value:[value])if(typeof v==='string')params.append(key,v)}redirect('/followers'+(params.size?'?'+params:''))}
 return <main className="playerAuth">
  <a className="authBrand" href="/">aempy<span>.</span></a>
  <div className="authCard"><div className="authArt"/><Account followingPage/></div>
  <a href="/">← Back to videos</a>
  <nav className="authPolicyLinks" aria-label="Account help and policies"><a href="/help">Help &amp; safety</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav>
 </main>
}
