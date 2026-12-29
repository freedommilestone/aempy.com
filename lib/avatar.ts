import {validAvatar} from './profile'
// Browser uploads are re-encoded to a 192×192 JPEG. Verify actual JPEG marker
// structure and bound decoded dimensions even for direct database API writes.
export function avatarBytes(value:unknown){
 const raw=validAvatar(value);if(!raw)return null
 const b=Buffer.from(raw,'base64')
 if(b.length<24||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return null
 let i=2
 while(i+4<b.length){
  if(b[i++]!==255)return null
  while(b[i]===255)i++
  const marker=b[i++]
  if(marker===0xda||marker===0xd9)return null
  if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue
  if(i+2>b.length)return null
  const len=b.readUInt16BE(i)
  if(len<2||i+len>b.length)return null
  if([0xc0,0xc1,0xc2].includes(marker)){
   if(len<8)return null
   const h=b.readUInt16BE(i+3),w=b.readUInt16BE(i+5)
   return h>0&&w>0&&h<=512&&w<=512?b:null
  }
  i+=len
 }
 return null
}
