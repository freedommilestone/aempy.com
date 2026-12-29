import Account from './Account'
import './account.css'

export const metadata = { title: 'Your account | Aempy', description: 'Create or access your Aempy account.' }

export default function Page() {
  return <main className="playerAuth">
    <a className="authBrand" href="/">aempy<span>.</span></a>
    <div className="authCard">
      <div className="authArt" />
      <Account />
    </div>
    <a href="/">← Back to videos</a>
    <nav className="authPolicyLinks" aria-label="Account help and policies"><a href="/help">Help &amp; safety</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav>
  </main>
}
