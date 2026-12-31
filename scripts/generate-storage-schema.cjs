// Generate exact domain table/check constraints from the application's path map.
// Usage: node scripts/generate-storage-schema.cjs > /tmp/domain-schema.sql
const fs=require('fs'),ts=require('typescript'),out={}
new Function('exports',ts.transpileModule(fs.readFileSync('lib/storage-domains.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(out)
const q=s=>"'"+s.replaceAll("'","''")+"'"
const condition=d=>[...d.exact.map(p=>'path = '+q(p)),...d.prefix.map(p=>'left(path, '+p.length+') = '+q(p))].join(' or ')
const lines=[
 '-- Additive domain tables; no rows are deleted or copied here.',
 '-- The current destination must be empty and not cut over. C collation makes',
 '-- keyset pagination consistent across tables and JavaScript ASCII path sort.',
 'do $$ begin',
 "  if exists (select 1 from public.aempy_storage_documents) or exists (select 1 from public.aempy_storage_migration) then",
 "    raise exception 'Existing storage must be migrated using a reviewed data-preserving plan';",
 "  end if;",
 "end $$;",
 'alter table public.aempy_storage_documents alter column path type text collate "C";'
]
for(const d of out.storageDomains){
 lines.push(
  'create table public.'+d.table+' (like public.aempy_storage_documents including all);',
  'alter table public.'+d.table+' add constraint '+d.table+'_domain check ('+condition(d)+');',
  'alter table public.'+d.table+' enable row level security;',
  'revoke all on table public.'+d.table+' from public, anon, authenticated, service_role;',
  'grant select, insert, update on table public.'+d.table+' to service_role;'
 )
}
// Unknown historical JSON retains its original path and exact bytes. It is
// not discarded, but classified records cannot accidentally land here.
lines.push('alter table public.aempy_storage_documents add constraint aempy_storage_documents_unclassified check (not ('+out.storageDomains.map(d=>'('+condition(d)+')').join(' or ')+'));')
lines.push(`
-- The static, source-backed directory gets actual per-title relational rows.
-- The current public directory continues to render the bundled catalog even
-- during outages. These tables are seeded from it and ready for future sync.
create table public.aempy_catalog_games (
  id text primary key check (char_length(id) between 1 and 140),
  name text not null check (char_length(name) between 1 and 300),
  genre text not null,
  genres text[] not null,
  platforms text[] not null,
  metadata jsonb not null check (jsonb_typeof(metadata)='object' and metadata->>'id'=id),
  source_digest text not null check (source_digest ~ '^[a-f0-9]{64}$'),
  updated_at timestamptz not null default now()
);
create index aempy_catalog_games_name_idx on public.aempy_catalog_games (lower(name));
create index aempy_catalog_games_genres_idx on public.aempy_catalog_games using gin(genres);
alter table public.aempy_catalog_games enable row level security;
revoke all on table public.aempy_catalog_games from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_catalog_games to service_role;

create table public.aempy_catalog_entertainment (
  id text primary key check (char_length(id) between 1 and 140),
  name text not null check (char_length(name) between 1 and 300),
  format text not null check (format in ('series','movie')),
  anime boolean not null,
  release_year integer check (release_year between 1800 and 2200),
  genres text[] not null,
  metadata jsonb not null check (jsonb_typeof(metadata)='object' and metadata->>'id'=id),
  source_digest text not null check (source_digest ~ '^[a-f0-9]{64}$'),
  updated_at timestamptz not null default now()
);
create index aempy_catalog_entertainment_name_idx on public.aempy_catalog_entertainment (lower(name));
create index aempy_catalog_entertainment_genres_idx on public.aempy_catalog_entertainment using gin(genres);
alter table public.aempy_catalog_entertainment enable row level security;
revoke all on table public.aempy_catalog_entertainment from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_catalog_entertainment to service_role;
`)
console.log(lines.join('\n'))
