-- Audit trail for admin writes. Accessible only through Clerk-guarded server functions
-- using the service-role client; no direct anon/authenticated table access.
create table if not exists public.admin_activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_email text not null,
  actor_user_id text not null,
  action text not null,
  created_at timestamptz not null default now()
);

alter table public.admin_activity_log enable row level security;
revoke all on public.admin_activity_log from public, anon, authenticated;
grant all on public.admin_activity_log to service_role;

create index if not exists admin_activity_log_created_at_idx
  on public.admin_activity_log (created_at desc);
