import 'server-only'
export async function youtubeMetadata(id:string){
 if(!/^[-_a-zA-Z0-9]{11}$/.test(id))return null
 const url=encodeURIComponent('https://www.youtube.com/watch?v='+id)
 for(const prefix of ['https://www.youtube.com/oembed?format=json&url=','https://noembed.com/embed?url=']){
  try{
   const r=await fetch(prefix+url,{signal:AbortSignal.timeout(4500),next:{revalidate:3600}})
   if(!r.ok)continue
   const m=await r.json()
   if(m.provider_name==='YouTube'&&typeof m.title==='string'&&typeof m.author_name==='string'&&m.title.trim()&&m.author_name.trim())
    return {title:m.title.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,150),channel:m.author_name.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,90)}
  }catch{}
 }
 return null
}
