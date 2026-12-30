import {htmlEscape as e} from './gallery-seo'
// No private vote state is embedded in public HTML. The shared client fills
// this placeholder from the appropriate public or authenticated endpoint.
export function ratingMarkup(id:string,name:string,compactEmpty=false){
 if(compactEmpty)return '<div class="gameRating" data-rating-id="'+e(id)+'" data-rating-name="'+e(name)+'" data-rating-compact="true" hidden></div>'
 return '<div class="gameRating" data-rating-id="'+e(id)+'" data-rating-name="'+e(name)+'"><div class="gameRatingSummary"><div class="gameRatingLabel">Community rating</div><div class="gameRatingBar" aria-hidden="true"><span></span></div></div></div>'
}
export const titleRatingId=(id:string)=>'title-'+id
export const seriesRatingId=(id:string)=>'series-'+id
export const originalRatingId=(p:{id:string;created:number})=>Number.isSafeInteger(p.created)&&p.created>=0&&/^[A-Za-z0-9_-]{11}$/.test(p.id)?'ai-'+p.id+'-'+p.created:null
