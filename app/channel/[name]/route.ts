import { GET as feed } from '../../route'

export async function GET(_request: Request, {params}: {params: Promise<{name:string}>}) {
  const {name} = await params
  if (!name.startsWith('@') || name.length < 2 || name.length > 91) return new Response('Channel unavailable', {status:404})
  const title = name.slice(1).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const html = await (await feed()).text()
  return new Response(html.replace('Aempy — Gaming videos', () => title + ' | Aempy')
    .replace('href="/" aria-current="page"', 'href="/"')
    .replace('<main>', '<main class="channelPage">'), {headers:{'Content-Type':'text/html; charset=utf-8'}})
}
