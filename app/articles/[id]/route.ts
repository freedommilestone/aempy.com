import { GET as feed } from '../../route'

export async function GET(_request: Request, {params}: {params: Promise<{id:string}>}) {
  const {id} = await params
  if (!/^[\w-]{11}$/.test(id)) return new Response('Article unavailable', {status:404})
  const html = await (await feed()).text()
  return new Response(html.replace('Aempy — Gaming videos','Article | Aempy')
    .replace('href="/" aria-current="page"', 'href="/"')
    .replace('<main>', '<main class="watchPage">'), {headers:{'Content-Type':'text/html; charset=utf-8'}})
}
