// User-submitted destinations are navigation only: never fetch, embed, or
// proxy arbitrary pages. Display their real host and qualify outbound links.
export type PostLinks={externalUrl?:string;relatedUrl?:string}
export function publicLink(value:unknown):string|null{
 if(typeof value!=='string'||value.length>2048||/[\x00-\x20\x7f\\]/.test(value.trim()))return null
 try{
  const u=new URL(value.trim()),host=u.hostname
  if(u.protocol!=='https:'||u.username||u.password||u.port||host.endsWith('.')||!/^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/i.test(host)||/\.(localhost|local|internal|test|invalid|example|onion|lan|home|corp)$/i.test(host)||/^localhost\./i.test(host))return null
  // Common tracking parameters are not part of a post's identity.
  for(const k of [...u.searchParams.keys()])if(/^utm_/i.test(k)||['fbclid','gclid','mc_cid','mc_eid'].includes(k.toLowerCase()))u.searchParams.delete(k)
  if(['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'].includes(host)){
   const m=u.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status\/(\d{1,25})(?:\/.*)?$/)
   if(m)return 'https://x.com/'+m[1].toLowerCase()+'/status/'+m[2]
  }
  return u.href.length<=2048?u.href:null
 }catch{return null}
}
export function publicPostLinks(p:PostLinks):PostLinks{
 const externalUrl=publicLink(p.externalUrl),relatedUrl=publicLink(p.relatedUrl)
 return {...(externalUrl?{externalUrl}:{}),...(relatedUrl&&relatedUrl!==externalUrl?{relatedUrl}:{})}
}
export function linkHost(url:string){return new URL(url).hostname.replace(/^www\./,'')}
