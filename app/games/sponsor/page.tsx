import Sponsor from './Sponsor'
import './sponsor.css'


export const metadata={title:'Sponsor a game | Aempy'}
export default function Page(){
 return <main className="adPage"><link rel="stylesheet" href="/gallery/sponsors.css"/>
  <div className="adInner">
   <a href="/games">← Discover Games</a>
   <h1>Sponsor a game<span>.</span></h1>
   <p>Feature a game above the editorial picks on Discover Games.</p>
   <Sponsor/>
  </div>
 </main>
}
