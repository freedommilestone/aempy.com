import Account from './Account'
import {redirect} from 'next/navigation'
import {accountViewFromQuery} from '../../lib/account-view'
import './account.css'

export const metadata = { title: 'Your account | Aempy', description: 'Create or access your Aempy account.' }

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const q=await searchParams
  // Preserve old bookmarks without keeping a redundant library destination.
  // Do not discard OAuth/recovery callbacks or their return destination.
  if(!q.code&&!q.error&&!q.reset&&!q.returnTo&&!q.settings&&!q.interests){
    if(q.library==='following')redirect('/following')
    if(q.library==='saved')redirect('/save-history')
    if(q.view==='library'&&!q.library)redirect('/account?view=posts')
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
