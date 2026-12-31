// Stable visual identity per title, including titles without official artwork.
// These values are decorative, not achievements, rarity tiers or proof of play.
export function activityHue(key:string){
 let hash=2166136261
 for(let i=0;i<key.length;i++)hash=Math.imul(hash^key.charCodeAt(i),16777619)
 return (hash>>>0)%360
}
export function activityInitials(name:string){
 return name.trim().split(/\s+/).slice(0,3).map(part=>Array.from(part)[0]||'').join('').toUpperCase()||'•'
}
const hosts=new Set(['static-cdn.jtvnw.net','cdn.cloudflare.steamstatic.com','shared.akamai.steamstatic.com','cdn.akamai.steamstatic.com','images.squarespace-cdn.com','www.ghibli.jp','lumiere-a.akamaihd.net','dw9to29mmj727.cloudfront.net','www.toei-animation.com'])
export function activityArtwork(art:string|null|undefined){
 if(!art)return undefined
 if(/^\/gallery\/[a-zA-Z0-9/_\-.]+$/.test(art)&&!art.includes('..'))return art
 try{const url=new URL(art);if(url.protocol==='https:'&&!url.username&&!url.password&&hosts.has(url.hostname))return url.href}catch{}
 return undefined
}
