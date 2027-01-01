import {htmlEscape as e} from './gallery-seo'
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


// Single membership action on the title hub and its community page.
export function titleMembershipControl(key:string,name:string,returnTo:string){
 const show=key.startsWith('show:'),label=show?'Watching':'Playing'
 const icon=show?'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m10 8 6 4-6 4z"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6h10c2.4 0 3.7 2 4.8 6.6l.4 2.3c.5 2.7-1.9 4.4-3.8 2.5l-3-2.4H8.6l-3 2.4c-1.9 1.9-4.3.2-3.8-2.5l.4-2.3C3.3 8 4.6 6 7 6Zm0 3v5m-2.5-2.5h5m6 .5h.1m2.9-2h.1"/></svg>'
 return '<div class="gameSocialAction titleBadgeAction titleMembershipAction"><a class="gameSocialLink gameLogActivity" data-activity-key="'+e(key)+'" aria-label="'+e(label+' · Join '+name+' community')+'" href="/account?returnTo='+e(encodeURIComponent(returnTo))+'"><span class="gameSocialIcon titleMembershipIcon">'+icon+'</span><span class="gameSocialText"><strong>'+label+'</strong><small>Join community · Public</small></span><span class="gameSocialArrow" aria-hidden="true">›</span></a><span class="gameActivityNotice" role="status" aria-live="polite"></span></div>'
}
