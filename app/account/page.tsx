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
  </main>
}
