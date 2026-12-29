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
 const displayName=validDisplayName(data.displayName)
 return username&&displayName?{username,displayName}:null
}
