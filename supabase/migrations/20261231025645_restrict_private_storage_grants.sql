-- Supabase existing projects grant broad defaults to service_role.
-- Restore exact privileges expected by the private storage facade.
revoke all on table public.aempy_storage_documents from public, anon, authenticated, service_role;
grant select, insert, update on table public.aempy_storage_documents to service_role;
revoke all on table public.aempy_storage_migration from public, anon, authenticated, service_role;
grant select, insert on table public.aempy_storage_migration to service_role;
