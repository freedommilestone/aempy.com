// Search-friendly drafts are suggestions, not search-volume or ranking predictions.
export type Draft={format:'video'|'short'|'article';topic:'gaming'|'entertainment'|'ai';subject:string;category:string;title:string;content:string;videoId?:string;summary:string}
export type Suggestions={title:string;description:string;tags:string[]}
const clean=(v:unknown,n:number)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):''
const unique=(tags:string[])=>[...new Map(tags.map(t=>[t.toLowerCase(),t])).values()]
export function parseDraft(x:unknown):Draft|null{
 if(!x||typeof x!=='object'||Array.isArray(x))return null
 const v=x as Record<string,unknown>
 if(!['video','short','article'].includes(String(v.format))||!['gaming','entertainment','ai'].includes(String(v.topic)))return null
 if(v.topic==='ai'&&v.format==='article')return null
 const videoId=v.format==='article'?undefined:typeof v.videoId==='string'&&/^[-_a-zA-Z0-9]{11}$/.test(v.videoId)?v.videoId:undefined
 if(v.format!=='article'&&!videoId)return null
 return {format:v.format as Draft['format'],topic:v.topic as Draft['topic'],subject:clean(v.subject,100),category:clean(v.category,60),title:clean(v.title,150),content:clean(v.content,6000),summary:clean(v.summary,200),videoId}
}
export function basicSuggestions(d:Draft,sourceTitle=''):Suggestions{
 const base=d.title||sourceTitle||d.content.split(/(?<=[.!?])\s/)[0]||d.subject
 let title=clean(base,120).replace(/[<>]/g,'')
 if(d.subject&&title&&!title.toLowerCase().includes(d.subject.toLowerCase())&&title.length+d.subject.length<140)title+=' | '+d.subject
 const description=clean(d.summary||d.content||(sourceTitle?sourceTitle+(d.subject&&!sourceTitle.toLowerCase().includes(d.subject.toLowerCase())?' — '+d.subject:''):''),200).replace(/[<>]/g,'')
 const tags=unique([d.subject,d.category,d.topic==='ai'?'AI entertainment':'',d.format==='short'?'Shorts':''].map(t=>clean(t,40).replace(/[<>,]/g,'')).filter(Boolean)).slice(0,8)
 return {title:clean(title,150).replace(/[<>]/g,''),description,tags}
}
export function validateSuggestions(x:unknown):Suggestions|null{
 if(!x||typeof x!=='object'||Array.isArray(x))return null
 const v=x as Record<string,unknown>
 if(typeof v.title!=='string'||!v.title.trim()||v.title.length>150||typeof v.description!=='string'||v.description.length>200||!Array.isArray(v.tags)||v.tags.length>12||v.tags.some(t=>typeof t!=='string'||!t.trim()||t.length>40||t.includes(',')))return null
 const title=clean(v.title,150),description=clean(v.description,200),tags=unique(v.tags.map(t=>clean(t,40).replace(/^#+/,'').trim()).filter(Boolean))
 if(!title||/[<>]/.test(title)||/[<>]/.test(description)||tags.some(t=>/[<>]/.test(t)))return null
 return {title,description,tags}
}
