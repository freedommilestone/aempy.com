# Moving Aempy's private storage to Supabase

## Architecture

Aempy still runs on Vercel. Auth and existing profile/birthday tables remain unchanged in Supabase. The new server-only storage facade preserves existing JSON record paths and optimistic concurrency (ETags). Private JSON is stored in PostgreSQL with an atomic conditional update, not in a public bucket. Comment attachments use a separate, private Supabase Storage bucket. Existing route authorization, age checks and moderation remain the only way to access application data.

The schema is additive and the normal deployment defaults to the original Blob store. No empty fallback is allowed on an authorization error. Supabase cutover requires a nonempty, verified source-inventory marker. This prevents missing records from being treated as zero earnings, empty moderation, or a new follow graph. The compatibility document table is a transition layer; high-volume counters, reactions and notifications should later move to indexed relational tables.

## Prerequisites

- Supabase schema migration `aempy_private_storage_migration` applied in the existing Aempy project. Verify RLS is enabled and that anon/authenticated roles have no grants. The service role can insert/select/update documents but is not granted document deletion.
- Generate a dedicated server **secret API key** in the existing Supabase project. Enter it directly in the Vercel project's production environment as sensitive `SUPABASE_STORAGE_SECRET_KEY`. Never use a publishable key, put the secret in a NEXT_PUBLIC variable, check it into the repo, or send it in chat.
- Recover read access to the original **private** Vercel Blob store first. A blocked/suspended source cannot be copied. Check the store's usage/account status; do not delete it or create a replacement Vercel store. If restoration needs paid service, obtain the owner’s approval. The tool will not certify an empty or unreadable inventory.
- Existing auth/profile data does not need re-import.

## Controlled release

1. Deploy this code with the existing Blob backend (the default) so it can be rolled out without switching providers. Leave the migration route disabled by default.
2. When source access and the server key are available, set production `AEMPY_STORAGE_BACKEND=vercel-readonly` and `AEMPY_STORAGE_MIGRATION=enabled`, redeploy and verify the domain serves the frozen build. This blocks storage writes, paid-comment checkout and advertising checkout. Confirm **all older deployment URLs and other writers are quiescent**, allow in-flight requests to finish, and check for any pending payment sessions/webhooks. Never approve new purchases during the freeze. The Stripe webhook should retry if a storage mutation is temporarily unavailable.
3. Sign into Aempy Studio and open `/studio/storage-migration`. It shows source inventory counts/bytes, not private contents. Confirm the write freeze and copy. The private media bucket is created by the official SDK only if missing. The copy does not use public object URLs.
4. Each object is copied without overwriting a different existing record; exact original bytes are compared with SHA-256. The destination object inventory and source snapshot must match before the SQL marker is created. Re-run an interrupted copy only while the exact source remains frozen. Unknown source paths, conflicts, inaccessible data, provider errors or a changed source abort without a verification marker. The Studio flow caps inventory at 500 objects/80 MiB and individual documents at 20 MiB and media at 4 MB. If the limit is exceeded, plan a reviewed, resumable batch transfer rather than increasing limits or dropping records.
5. After successful verification, confirm the source is still frozen and no additional writes occurred. Set `AEMPY_STORAGE_BACKEND=supabase`, remove/disable `AEMPY_STORAGE_MIGRATION`, and deploy. The application requires the verified migration marker and a private media bucket. Do authenticated smoke checks (account, following, post publishing, save history, moderation, comments, earnings), verify actual payment records only with read-only or authorized test-mode checks, and check source/destination counts and errors. Do not create real financial transactions for testing.
6. Keep original Blob objects intact during review. **After new writes have occurred in Supabase, never simply flip back to the legacy Blob store**; reconcile new records first. Before any new writes, a rollback can return to the frozen source. Do not remove legacy data or credentials until the owner approves the archival plan.

## Cost and security

Monitor Supabase database size, storage/egress and request usage. Do not represent the free tier as unlimited; avoid adding costs or upgrading without approval. Keep private documents and payment metadata server-only. Do not persist private contents or credentials in build logs, screenshots, public artifacts, GitHub, or migration summaries.
