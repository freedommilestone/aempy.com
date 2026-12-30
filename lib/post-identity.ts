// Ownership and payout identifiers are separate from the public presentation.
// Existing browser-published posts may opt into a member profile without
// changing their original payment destination or discussion key.
export const memberOwner=(value:unknown):value is string=>typeof value==='string'&&/^member:[a-f0-9]{64}$/.test(value)
export type PostIdentity={owner?:string;accountOwner?:string;channel:string}
export function postMemberOwner(p:PostIdentity){
 return memberOwner(p.accountOwner)?p.accountOwner:memberOwner(p.owner)?p.owner:undefined
}
export function ownsPost(p:PostIdentity,browser:string,member?:string){
 const account=postMemberOwner(p)
 return account?account===member:!!p.owner&&p.owner===browser
}
export function sourceName(value:unknown){
 return typeof value==='string'?value.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,90):''
}
