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


// The same control and data key appear on the directory's title community
// and the game/show hub. It uses the private interest library as sole source.
export function titleBadgeControl(key:string,name:string,art:string|null|undefined){
 const image=activityArtwork(art),encoded=e(encodeURIComponent(key))
 const emblem='<span class="activityEmblem" data-emblem-key="'+e(key)+'" style="--badge-hue:'+activityHue(key)+'" aria-hidden="true"><span class="activityEmblemFace"><strong>'+e(activityInitials(name))+'</strong>'+(image?'<img src="'+e(image)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':'')+'</span><span class="activityEmblemCheck">✓</span></span>'
 const label=key.startsWith('show:')?'Watched':'Played'
 return '<div class="gameSocialAction titleBadgeAction"><a class="gameSocialLink gameLogActivity" data-activity-key="'+e(key)+'" href="/account?view=profile&amp;section=interests&amp;add='+encoded+'"><span class="gameSocialIcon">'+emblem+'</span><span class="gameSocialText"><strong>'+label+'</strong><small>Public badge joins community</small></span><span class="gameSocialArrow" aria-hidden="true">›</span></a><button class="titleBadgeShare" type="button" hidden aria-label="Share badge publicly and join community">Share &amp; join</button><span class="gameActivityNotice" role="status" aria-live="polite"></span></div>'
}
