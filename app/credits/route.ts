import { readFile } from 'node:fs/promises'
import path from 'node:path'
import {withGalleryFooter} from '../../lib/gallery-footer'

export const dynamic = 'force-dynamic'
export async function GET() {
  const page = await readFile(path.join(process.cwd(), 'app/credits/preview.html'), 'utf8')
  return new Response(await withGalleryFooter(page), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' } })
}
