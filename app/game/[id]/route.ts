import { GET as feed } from '../../route'

const games: Record<string,string> = {
  730:'Counter-Strike 2',570:'Dota 2',578080:'PUBG',413150:'Stardew Valley',1245620:'Elden Ring'
}

export async function GET(_request: Request, {params}: {params: Promise<{id:string}>}) {
  const {id} = await params
  if (!Object.hasOwn(games,id)) return new Response('Game unavailable', {status:404})
  const html = await (await feed()).text()
  return new Response(html.replace('Aempy — Gaming videos',games[id]+' videos | Aempy')
    .replace('href="/" aria-current="page"', 'href="/"')
    .replace('<main>', '<main class="gamePage">'), {headers:{'Content-Type':'text/html; charset=utf-8'}})
}
