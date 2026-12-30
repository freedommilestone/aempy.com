// Resolve the requested workspace before any account session or data is loaded.
// Server rendering and client navigation share these exact route semantics.
export type AccountTab='viewer'|'creator'|'settings'|'posts'
export type AccountLibraryTab='liked'|'opened'|'watched'
export type AccountView={tab:AccountTab;library:AccountLibraryTab}
export const defaultAccountView:AccountView={tab:'creator',library:'liked'}
export function accountViewFromQuery(get:(key:string)=>string|null|undefined):AccountView{
 const library=get('library'),view=get('view')
 if(get('settings')==='1'||view==='settings'||get('interests')==='1')return {tab:'settings',library:'liked'}
 if(view==='posts'||view==='library'&&!library)return {tab:'posts',library:'liked'}
 if(library==='liked'||library==='opened'||library==='watched')return {tab:'viewer',library}
 if(view==='library')return {tab:'viewer',library:'liked'}
 return defaultAccountView
}
export function accountViewFromSearch(search:string):AccountView{
 const query=new URLSearchParams(search)
 return accountViewFromQuery(key=>query.get(key))
}
