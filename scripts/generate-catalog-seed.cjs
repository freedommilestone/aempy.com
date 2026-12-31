// Source-backed static catalog snapshot. No user records, secrets or file uploads.
// Usage from repo root: node scripts/generate-catalog-seed.cjs > catalog.sql
const fs=require('fs'),path=require('path'),ts=require('typescript'),crypto=require('crypto'),assert=require('node:assert/strict')
function load(file){
 const out={},code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 new Function('require','exports',code)(name=>name.startsWith('.')?require(path.resolve(path.dirname(file),name)):require(name),out);return out
}
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex')
const games=load('lib/discover-catalog.ts').discoverGames.map(row=>{
 const metadata={...row,id:String(row.id)}
 return {id:metadata.id,name:row.name,genre:row.genre,genres:row.genres,platforms:row.platforms||[],metadata,source_digest:sha(metadata)}
})
const shows=load('lib/media-directory.ts').mediaTitles.map(row=>{
 const metadata={...row,id:String(row.id)}
 return {id:metadata.id,name:row.name,format:row.format,anime:row.anime,release_year:row.year,genres:row.genres,metadata,source_digest:sha(metadata)}
})
assert.equal(new Set(games.map(r=>r.id)).size,games.length)
assert.equal(new Set(shows.map(r=>r.id)).size,shows.length)
function insert(table,rows,columns,types){
 const json=JSON.stringify(rows)
 assert(!json.includes('$aempy_catalog$'))
 const cols=columns.join(', '),record=columns.map((c,i)=>c+' '+types[i]).join(', ')
 console.log('insert into public.'+table+' ('+cols+')\nselect '+cols+' from jsonb_to_recordset($aempy_catalog$'+json+'$aempy_catalog$::jsonb) as r('+record+')\non conflict (id) do update set '+columns.filter(c=>c!=='id').map(c=>c+'=excluded.'+c).join(', ')+', updated_at=now()\nwhere '+table+'.source_digest<>excluded.source_digest;')
}
console.log('-- Verified static catalog snapshot: '+games.length+' games and '+shows.length+' entertainment titles.\n-- No deletion, no inferred user activity or fake ratings.')
insert('aempy_catalog_games',games,['id','name','genre','genres','platforms','metadata','source_digest'],['text','text','text','text[]','text[]','jsonb','text'])
insert('aempy_catalog_entertainment',shows,['id','name','format','anime','release_year','genres','metadata','source_digest'],['text','text','text','boolean','integer','text[]','jsonb','text'])
