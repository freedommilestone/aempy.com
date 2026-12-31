-- Additive domain tables; no rows are deleted or copied here.
-- The current destination must be empty and not cut over. C collation makes
-- keyset pagination consistent across tables and JavaScript ASCII path sort.
do $$ begin
  if exists (select 1 from public.aempy_storage_documents) or exists (select 1 from public.aempy_storage_migration) then
    raise exception 'Existing storage must be migrated using a reviewed data-preserving plan';
  end if;
end $$;
alter table public.aempy_storage_documents alter column path type text collate "C";
create table public.aempy_post_records (like public.aempy_storage_documents including all);
alter table public.aempy_post_records add constraint aempy_post_records_domain check (path = 'community/videos.json' or left(path, 10) = 'editorial/');
alter table public.aempy_post_records enable row level security;
revoke all on table public.aempy_post_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_post_records to service_role;
create table public.aempy_comment_records (like public.aempy_storage_documents including all);
alter table public.aempy_comment_records add constraint aempy_comment_records_domain check (left(path, 9) = 'comments/');
alter table public.aempy_comment_records enable row level security;
revoke all on table public.aempy_comment_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_comment_records to service_role;
create table public.aempy_engagement_records (like public.aempy_storage_documents including all);
alter table public.aempy_engagement_records add constraint aempy_engagement_records_domain check (path = 'community/reposts.json' or path = 'community/viewers.json');
alter table public.aempy_engagement_records enable row level security;
revoke all on table public.aempy_engagement_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_engagement_records to service_role;
create table public.aempy_follow_records (like public.aempy_storage_documents including all);
alter table public.aempy_follow_records add constraint aempy_follow_records_domain check (path = 'community/subscriptions.json' or path = 'community/profile-follows-v1.json' or path = 'community/profile-follow-opt-in-v1.json');
alter table public.aempy_follow_records enable row level security;
revoke all on table public.aempy_follow_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_follow_records to service_role;
create table public.aempy_collection_records (like public.aempy_storage_documents including all);
alter table public.aempy_collection_records add constraint aempy_collection_records_domain check (path = 'community/saved-collections-v1.json');
alter table public.aempy_collection_records enable row level security;
revoke all on table public.aempy_collection_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_collection_records to service_role;
create table public.aempy_community_records (like public.aempy_storage_documents including all);
alter table public.aempy_community_records add constraint aempy_community_records_domain check (path = 'community/creator-communities-v1.json');
alter table public.aempy_community_records enable row level security;
revoke all on table public.aempy_community_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_community_records to service_role;
create table public.aempy_activity_records (like public.aempy_storage_documents including all);
alter table public.aempy_activity_records add constraint aempy_activity_records_domain check (path = 'community/interest-library-v1.json');
alter table public.aempy_activity_records enable row level security;
revoke all on table public.aempy_activity_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_activity_records to service_role;
create table public.aempy_preference_records (like public.aempy_storage_documents including all);
alter table public.aempy_preference_records add constraint aempy_preference_records_domain check (left(path, 22) = 'community/preferences/');
alter table public.aempy_preference_records enable row level security;
revoke all on table public.aempy_preference_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_preference_records to service_role;
create table public.aempy_directory_records (like public.aempy_storage_documents including all);
alter table public.aempy_directory_records add constraint aempy_directory_records_domain check (path = 'community/game-submissions.json' or path = 'games/us-prices.json');
alter table public.aempy_directory_records enable row level security;
revoke all on table public.aempy_directory_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_directory_records to service_role;
create table public.aempy_rating_records (like public.aempy_storage_documents including all);
alter table public.aempy_rating_records add constraint aempy_rating_records_domain check (path = 'games/member-ratings-v1.json' or path = 'entertainment/member-ratings-v1.json');
alter table public.aempy_rating_records enable row level security;
revoke all on table public.aempy_rating_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_rating_records to service_role;
create table public.aempy_moderation_records (like public.aempy_storage_documents including all);
alter table public.aempy_moderation_records add constraint aempy_moderation_records_domain check (left(path, 11) = 'moderation/');
alter table public.aempy_moderation_records enable row level security;
revoke all on table public.aempy_moderation_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_moderation_records to service_role;
create table public.aempy_earnings_records (like public.aempy_storage_documents including all);
alter table public.aempy_earnings_records add constraint aempy_earnings_records_domain check (left(path, 17) = 'creator-earnings/' or left(path, 16) = 'comment-payouts/');
alter table public.aempy_earnings_records enable row level security;
revoke all on table public.aempy_earnings_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_earnings_records to service_role;
create table public.aempy_advertising_records (like public.aempy_storage_documents including all);
alter table public.aempy_advertising_records add constraint aempy_advertising_records_domain check (path = 'community/boosts-live.json' or path = 'community/boosts-test.json' or left(path, 15) = 'game-ad-drafts/' or left(path, 23) = 'comment-sponsor-clicks/');
alter table public.aempy_advertising_records enable row level security;
revoke all on table public.aempy_advertising_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_advertising_records to service_role;
create table public.aempy_notification_records (like public.aempy_storage_documents including all);
alter table public.aempy_notification_records add constraint aempy_notification_records_domain check (path = 'community/confirmed-comment-notices-v1.json' or left(path, 14) = 'notifications/');
alter table public.aempy_notification_records enable row level security;
revoke all on table public.aempy_notification_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_notification_records to service_role;
create table public.aempy_support_records (like public.aempy_storage_documents including all);
alter table public.aempy_support_records add constraint aempy_support_records_domain check (left(path, 8) = 'support/');
alter table public.aempy_support_records enable row level security;
revoke all on table public.aempy_support_records from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_support_records to service_role;
alter table public.aempy_storage_documents add constraint aempy_storage_documents_unclassified check (not ((path = 'community/videos.json' or left(path, 10) = 'editorial/') or (left(path, 9) = 'comments/') or (path = 'community/reposts.json' or path = 'community/viewers.json') or (path = 'community/subscriptions.json' or path = 'community/profile-follows-v1.json' or path = 'community/profile-follow-opt-in-v1.json') or (path = 'community/saved-collections-v1.json') or (path = 'community/creator-communities-v1.json') or (path = 'community/interest-library-v1.json') or (left(path, 22) = 'community/preferences/') or (path = 'community/game-submissions.json' or path = 'games/us-prices.json') or (path = 'games/member-ratings-v1.json' or path = 'entertainment/member-ratings-v1.json') or (left(path, 11) = 'moderation/') or (left(path, 17) = 'creator-earnings/' or left(path, 16) = 'comment-payouts/') or (path = 'community/boosts-live.json' or path = 'community/boosts-test.json' or left(path, 15) = 'game-ad-drafts/' or left(path, 23) = 'comment-sponsor-clicks/') or (path = 'community/confirmed-comment-notices-v1.json' or left(path, 14) = 'notifications/') or (left(path, 8) = 'support/')));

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

