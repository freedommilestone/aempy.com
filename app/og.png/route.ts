import {createElement as h} from 'react'
import {ImageResponse} from 'next/og'
export const dynamic='force-static'
export async function GET(){
 return new ImageResponse(
  h('div',{style:{width:'100%',height:'100%',display:'flex',flexDirection:'column',alignItems:'flex-start',justifyContent:'center',padding:'72px 92px',background:'#10161c',color:'#f2f4ed',fontFamily:'sans-serif'}},
   h('div',{style:{display:'flex',fontSize:77,fontWeight:800,letterSpacing:-4,marginBottom:60}},'aempy',h('span',{style:{color:'#d5ff64'}},'.')),
   h('div',{style:{display:'flex',fontSize:68,fontWeight:800,letterSpacing:-2,lineHeight:1.05}},'Watch. Create.'),
   h('div',{style:{display:'flex',fontSize:68,fontWeight:800,letterSpacing:-2,color:'#d5ff64',lineHeight:1.1}},'Support creators.'),
   h('div',{style:{display:'flex',fontSize:28,color:'#b7c4ce',marginTop:40}},'Gaming videos · Indie games · Paid comments'),
   h('div',{style:{display:'flex',position:'absolute',bottom:42,right:92,fontSize:23,color:'#b7c4ce'}},'aempy.com')
  ),{width:1200,height:630}
 )
}
