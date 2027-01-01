// Match the hosted Supabase authentication setting when this release is enabled.
// Existing users may still sign in with their previously accepted password.
export const newPasswordMinimum=12
export function newPasswordError(password:string){
 if([...password].length<newPasswordMinimum)return 'Use at least '+newPasswordMinimum+' characters. A longer, unique passphrase is best.'
 if(!password.trim()||new Set(password).size===1)return 'Choose a less predictable password.'
 return null
}
