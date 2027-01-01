import Account from './Account'
import {redirect} from 'next/navigation'
import {accountViewFromQuery} from '../../lib/account-view'
import './account.css'

export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const q=await searchParams
 const profile=q.view==='profile'||q.view==='posts'||q.view==='library'&&!q.library
 const settings=q.settings==='1'||q.view==='settings'||q.interests==='1'
 return {title:profile?'My Profile | Aempy':settings?'Account settings | Aempy':'Your account | Aempy',description:profile?'Manage your posts and joined communities.':settings?'Manage your Aempy account preferences and profile.':'Create or access your Aempy account.',robots:{index:false,follow:false}}
}

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const q=await searchParams
  // Preserve old bookmarks without keeping a redundant library destination.
  // Do not discard OAuth/recovery callbacks or their return destination.
  if(!q.code&&!q.error&&!q.reset&&!q.returnTo&&!q.settings&&!q.interests&&!q.onboarding){
    if(q.library==='following')redirect('/following')
    if(q.library==='saved')redirect('/save-history')
    if(q.view==='library'&&!q.library||q.view==='posts')redirect('/account?view=profile')
  }
  const initialView=accountViewFromQuery(key=>{const value=q[key];return typeof value==='string'?value:null})
  return <main className="playerAuth">
    <a className="authBrand" href="/">aempy<span>.</span></a>
    <div className="authCard">
      <div className="authArt" />
      <Account initialView={initialView} />
    </div>
    <a href="/">← Back to videos</a>
    <nav className="authPolicyLinks" aria-label="Account help and policies"><a href="/help">Help &amp; safety</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav>
  </main>
}
