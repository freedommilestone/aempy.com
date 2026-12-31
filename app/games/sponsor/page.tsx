import Sponsor from './Sponsor'
import './sponsor.css'


export const metadata={title:'Sponsor a game | Aempy'}
export default function Page(){
 return <main className="adPage"><link rel="stylesheet" href="/gallery/sponsors.css"/>
  <div className="adInner">
   <a href="/discover">← Discover</a>
   <h1>Sponsor a game<span>.</span></h1>
   <p>Promote a game in Discover’s rotating Featured Games shelves.</p>
   <Sponsor/>
  </div>
 </main>
}
