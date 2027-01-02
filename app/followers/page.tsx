import Account from '../account/Account'
import '../account/account.css'
export const metadata={title:'Followers | Aempy',description:'Your private followers list.',robots:{index:false,follow:false}}
export default function Page(){
 return <main className="playerAuth">
  <a className="authBrand" href="/">aempy<span>.</span></a>
  <div className="authCard"><div className="authArt"/><Account followingPage connectionView="followers"/></div>
  <a href="/">← Back to videos</a>
  <nav className="authPolicyLinks" aria-label="Account help and policies"><a href="/help">Help &amp; safety</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav>
 </main>
}
