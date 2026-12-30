export type PublicIdentity = { username:string; displayName:string }
const reserved=new Set(['aempy','admin','administrator','support','moderator','staff','system','official','root'])
export function normalizedUsername(value:unknown) {
 if(typeof value!=='string')return null
 const username=value.trim().toLowerCase().replace(/^@/,'')
 return /^[a-z0-9_]{3,20}$/.test(username)&&!reserved.has(username)?username:null
}
export function validDisplayName(value:unknown) {
 if(typeof value!=='string')return null
 const displayName=value.trim()
 // Use code points, consistent with Postgres char_length, and reject controls.
 if(!displayName||Array.from(displayName).length>40||/[\p{Cc}]/u.test(displayName))return null
 return displayName
}
export function parseIdentity(value:unknown):PublicIdentity|null {
 if(!value||typeof value!=='object')return null
 const data=value as Record<string,unknown>
 const username=normalizedUsername(data.username)
 const displayName=data.displayName===''||data.displayName===null||data.displayName===undefined?username:validDisplayName(data.displayName)
 return username&&displayName?{username,displayName}:null
}

export type ProfileDetails=PublicIdentity&{publicId?:string;channelKey?:string;channelName?:string;avatarUrl?:string;createdAt?:string;trackingSince?:string;history?:{username:string[];displayName:string[];channelName:string[];avatar:string[]}}
export function validPublicId(value:unknown):value is string{return typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)}
export function validChannelName(value:unknown){
 if(typeof value!=='string')return null
 const name=value.trim()
 return name&&Array.from(name).length<=60&&!/[\p{Cc}\p{Cf}]/u.test(name)&&!reserved.has(name.toLowerCase())?name:null
}
export function validAvatar(value:unknown){
 return typeof value==='string'&&value.length>=24&&value.length<=80000&&/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value)?value:null
}
