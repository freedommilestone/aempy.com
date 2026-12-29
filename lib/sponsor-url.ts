// Accept only public-looking HTTPS web addresses. The server never fetches these
// URLs; review the destination before approval. Do not use a redirector.
export function safeSponsorUrl(value:unknown):string|null{
 if(typeof value!=='string'||value.length>400||!/^https:\/\//i.test(value)||/[\s\\\x00-\x1f\x7f]/.test(value))return null
 try{
  const url=new URL(value)
  const host=url.hostname.toLowerCase()
  if(url.protocol!=='https:'||url.username||url.password||url.port||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)||host.length>253)return null
  if(/(?:^|\.)(?:localhost|local|lan|internal|test|invalid|example|onion)$/.test(host)||host==='aempy.com'||host.endsWith('.aempy.com'))return null
  // Stripe metadata values have a bounded length. Revalidate canonical URL
  // after percent-encoding and reject any ambiguous/oversized input.
  return url.href.length<=400?url.href:null
 }catch{return null}
}
export const validSponsorId=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{32}$/.test(value)
