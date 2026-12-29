// Shared neutral date validation. Dates are interpreted as calendar dates in UTC.
export type Audience='guest'|'teen'|'adult'
export function ageAt(value:unknown,now=new Date()):number|null{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null
 const [year,month,day]=value.split('-').map(Number),date=new Date(value+'T00:00:00.000Z')
 if(!Number.isFinite(date.valueOf())||date.getUTCFullYear()!==year||date.getUTCMonth()+1!==month||date.getUTCDate()!==day)return null
 const passed=now.getUTCMonth()+1>month||now.getUTCMonth()+1===month&&now.getUTCDate()>=day
 const age=now.getUTCFullYear()-year-(passed?0:1)
 return age>=0&&age<=125?age:null
}
export function audienceFromBirthdate(value:unknown,now=new Date()):Audience{
 const age=ageAt(value,now)
 return age===null||age<13?'guest':age>=18?'adult':'teen'
}
// Aempy's conservative starter policy: selected first-party, lower-rating game
// trailers only. Game ratings aren't ratings of UGC; unknown community content
// is adults-only until reviewed. Never trust a creator-supplied game/title.
const teenCurated=new Set(['FYH9n37B7Yw','ot7uXNQskhs','UAO2urG23S4'])
export function contentAllowed(post:{id:string;art?:string;ageSuitable?:boolean},audience:Audience){
 return audience==='adult'||post.ageSuitable===true||post.ageSuitable!==false&&!!post.art&&teenCurated.has(post.id)
}
