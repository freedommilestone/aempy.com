import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { creditsPreviewEnabled } from '../../lib/credits-preview'

export const dynamic = 'force-dynamic'
export async function GET() {
  if (!creditsPreviewEnabled()) return new Response('Credit preview unavailable.', { status: 404 })
  const page = await readFile(path.join(process.cwd(), 'app/credits/preview.html'), 'utf8')
  return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' } })
}
