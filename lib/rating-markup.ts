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

export type RatingTotals={up:number;down:number}
// Render the actual public aggregate in the page HTML. Account-specific
// selection remains private and is resolved only by the authenticated client.
export function hubRatingRow(id:string,name:string,kind:'game'|'title',totals:RatingTotals|null){
 const count=totals?totals.up+totals.down:0,percent=count?Math.round(100*totals!.up/count):0
 const thumb='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v10H3V10h4Zm0 1 5-7c1-1 3 0 3 2l-1 4h5a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/></svg>'
 const summary=count?'<div class="gameRatingSummary"><div class="gameRatingLabel">'+percent+'% positive · '+count.toLocaleString('en-US')+(count===1?' vote':' votes')+'</div><div class="gameRatingBar has-votes" role="img" aria-label="'+e(totals!.up+' positive, '+totals!.down+' negative votes for '+name)+'"><span style="width:'+percent+'%"></span></div></div>':''
 const controls='<div class="gameRatingActions'+(!count?' gameRatingUnrated':'')+'" role="group" aria-label="'+e('Rate '+name)+'">'+['up','down'].map(direction=>'<button type="button" data-game-vote="'+direction+'" data-game-id="'+e(id)+'" aria-label="'+e((direction==='up'?'Recommend ':'Not recommend ')+name)+'" aria-pressed="false" disabled>'+thumb+'</button>').join('')+'</div>'
 return '<div class="gameRatingRow'+(kind==='game'&&count?' gameRatingHasVotes':'')+'" id="gameCommunityRating" aria-label="Community rating"'+(totals?'':' hidden')+'><div class="gameRatingIntro"><h2>Community rating</h2><p'+(kind==='game'&&count?' hidden':'')+'>Would you recommend this '+kind+'?</p></div>'+(totals?'<div class="gameRating" data-rating-id="'+e(id)+'" data-rating-name="'+e(name)+'" data-rating-up="'+totals.up+'" data-rating-down="'+totals.down+'" aria-busy="true">'+summary+controls+'</div>':ratingMarkup(id,name))+'<p id="gameRatingNotice" class="gameVoteSrOnly" role="status">One vote per signed-in member.</p></div>'
}
