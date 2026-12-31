import {galleryInfo} from '../../lib/gallery-info'
export const dynamic='force-dynamic'
export async function GET(){const r=await galleryInfo('agent-access.html');return new Response(r.body,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}})}
