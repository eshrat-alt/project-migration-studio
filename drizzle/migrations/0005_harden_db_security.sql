-- 0005_harden_db_security.sql
-- Resolves findings F1 and F2 from docs/DATABASE_SECURITY_AUDIT.md.
--
-- F1: remove the legacy Supabase-Auth admin-grant path. Two triggers on auth.users
--     called grant_owner_admin(), which inserted an 'admin' row into public.user_roles
--     for two hard-coded email addresses. Admin access in this application is granted
--     by Clerk (publicMetadata.role / ADMIN_EMAILS) in server code, public.user_roles
--     is empty, and auth.users is empty, so nothing depends on these triggers.
--
-- F2: the internal analytics RPCs are only called from server functions through the
--     service-role client (src/lib/admin.server.ts, src/lib/social.server.ts). Revoke
--     PUBLIC / anon / authenticated EXECUTE and keep service_role. has_role() is NOT
--     touched: RLS policies call it as the authenticated role.
--     rls_auto_enable() is the function behind the ensure_rls event trigger; revoking
--     PUBLIC EXECUTE stops it being callable over the API. The event trigger itself
--     keeps firing because event triggers do not check EXECUTE on the trigger function.
--
-- Every statement is idempotent: the migration can be re-run safely.

-- ---------------------------------------------------------------------------
-- F1 - legacy admin-grant triggers and function
-- ---------------------------------------------------------------------------
drop trigger if exists grant_owner_admin_on_user on auth.users;
drop trigger if exists on_auth_user_grant_admin on auth.users;
drop function if exists public.grant_owner_admin();

-- ---------------------------------------------------------------------------
-- F2 - internal RPC execution (service_role only)
-- ---------------------------------------------------------------------------
revoke execute on function public.dashboard_summary() from public, anon, authenticated;
revoke execute on function public.sales_report(timestamptz, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.customer_summaries(text) from public, anon, authenticated;
revoke execute on function public.top_selling_products(integer) from public, anon, authenticated;
revoke execute on function public.category_performance() from public, anon, authenticated;
revoke execute on function public.order_stats() from public, anon, authenticated;

-- event-trigger function: not part of the API surface
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

grant execute on function public.dashboard_summary() to service_role;
grant execute on function public.sales_report(timestamptz, timestamptz, text) to service_role;
grant execute on function public.customer_summaries(text) to service_role;
grant execute on function public.top_selling_products(integer) to service_role;
grant execute on function public.category_performance() to service_role;
grant execute on function public.order_stats() to service_role;
