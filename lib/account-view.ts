// Resolve the requested workspace before any account session or data is loaded.
// Server rendering and client navigation share these exact route semantics.
export type AccountTab='viewer'|'creator'|'settings'|'profile'
export type AccountLibraryTab='liked'|'opened'|'watched'
export type AccountView={tab:AccountTab;library:AccountLibraryTab;profileSection?:'posts'|'interests';add?:string}
export const defaultAccountView:AccountView={tab:'creator',library:'liked'}
export function accountViewFromQuery(get:(key:string)=>string|null|undefined):AccountView{
 const library=get('library'),view=get('view')
 if(get('settings')==='1'||view==='settings'||get('interests')==='1')return {tab:'settings',library:'liked'}
 if(view==='profile'||view==='posts'||view==='library'&&!library){
  const add=get('add')
  return {tab:'profile',library:'liked',profileSection:get('section')==='interests'||add?'interests':'posts',...(add&&/^(game|show):[a-z0-9][a-z0-9-]{0,99}$/.test(add)?{add}:{})}
 }
 if(library==='liked'||library==='opened'||library==='watched')return {tab:'viewer',library}
 if(view==='library')return {tab:'viewer',library:'liked'}
 return defaultAccountView
}
export function accountViewFromSearch(search:string):AccountView{
 const query=new URLSearchParams(search)
 return accountViewFromQuery(key=>query.get(key))
}
