# Alyara Perfumes — Operations Guide

## Environment variables

Required in `.env` locally and in Vercel Project Settings:

| Variable | Purpose |
|---|---|
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Database & storage (service role is **server-only**) |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser Supabase client |
| `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Admin authentication (Clerk) |
| `ADMIN_EMAILS` | Comma-separated admin allowlist (no hardcoded fallback) |
| `VITE_SITE_URL` | Public origin for Open Graph / Twitter preview URLs |

Optional:

| Variable | Purpose |
|---|---|
| `RESEND_API_KEY`, `OWNER_EMAIL`, `EMAIL_FROM` | Owner order/message emails; skipped safely when unset |
| `DATABASE_URL` / `SUPABASE_DB_URL` | Direct Postgres URL used by `scripts/backup-db.sh` and `drizzle-kit` |

Never commit `.env`, `.env.local`, or service-role keys. See `.env.example`.

## Deployment (Vercel)

1. Import the repo in Vercel — `vercel.json` sets `framework: tanstack-start` and security headers; Nitro emits `.vercel/output` (Build Output API v3).
2. Set all environment variables above in Vercel Project Settings.
3. Use a **Clerk production instance** with your real domain in allowed origins; add its keys to Vercel.
4. Add `VITE_SITE_URL=https://your-domain.com` so link previews use absolute URLs.
5. Deploy with `vercel --prod` or the dashboard.
6. Verify `GET /api/health` returns `{"status":"ok","db":"ok"}` and check `/admin` sign-in.

**Rollback:** Vercel retains previous deployments and supports instant rollback from the Deployments tab (or `vercel rollback <deployment-url>`). No rollback is configured automatically — verify `/api/health` before promoting a deployment.

## Backups and restore

Supabase managed Postgres provides platform backups on paid plans. The repository also ships a self-managed logical backup:

- `scripts/backup-db.sh` — `pg_dump --no-owner --format=plain` piped through `gzip -9`, validated with `gzip -t`, plus a `.sha256` checksum file (relative file name, verifiable from any directory). Writes to `$BACKUP_DIR` (default `$HOME/alyara-backups`, **outside the repository**), owner-only permissions, 14-day local retention (`RETENTION_DAYS` override). Requires `DATABASE_URL` — use the read-only backup role (see below), never the service-role key.
- Privileges are **kept** in the dump (no `--no-privileges`): table grants, function grants and RLS policies all survive a restore. Dropping them leaves a restored database where `anon`/`authenticated`/`service_role` cannot read anything.
- Recovery procedures, restoration modes and the Supabase-managed components checklist are in [`DISASTER_RECOVERY.md`](DISASTER_RECOVERY.md).

### Scheduling (choose one)

**GitHub Actions (recommended for the Vercel deployment).** `.github/workflows/db-backup.yml` runs daily at 02:00 UTC and on demand; `.github/workflows/db-restore-drill.yml` runs weekly (Mondays 03:30 UTC) and on demand.

Scheduling is **gated** by the repository variable `BACKUP_ENABLED`: the cron jobs only run when it equals `true`. Manual `workflow_dispatch` runs are always allowed. Set the variable only after the secrets below are configured.

| Repository secret | Purpose |
| --- | --- |
| `DATABASE_URL` | Required. Postgres URL for the read-only backup role (direct or session pooler, `sslmode=require`). |
| `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | Required. Private S3-compatible bucket outside GitHub (backups are never uploaded as workflow artifacts). Scope the key to the `alyara-db-backups/` prefix. |
| `BACKUP_S3_REGION`, `BACKUP_S3_ENDPOINT` | Optional. Defaults to `us-east-1` / AWS; set `BACKUP_S3_ENDPOINT` for R2 or other S3-compatible providers. |
| `BACKUP_ALERT_WEBHOOK` | Optional. Incoming webhook (Slack/Teams style) POSTed on failure. |

| Repository variable | Purpose |
| --- | --- |
| `BACKUP_ENABLED` | Set to `true` to activate the daily backup and weekly restore-drill schedules. |
| `BACKUP_RETENTION_DAYS` | Optional. Remote retention window in days (default 30). |

Each backup run: creates the archive → verifies the SHA-256 locally → uploads archive + checksum to `s3://<bucket>/alyara-db-backups/` → downloads both again and verifies the checksum (round-trip) → prunes archives older than the retention window → restores the latest archive into a throwaway `postgres:17` container and runs `scripts/verify-restore.sh` (tables, RLS, policies, grants, functions, triggers, row counts, functional reads). On failure, a `Database backup failed` (or `Database restore drill failed`) issue is opened or commented on, and the optional webhook is called. Credentials are passed only through environment variables and are never echoed.

**Read-only backup role.** The backup job should not use the `postgres` superuser password. Create a dedicated role with read-only access (see the SQL in the security remediation notes):

```sql
create role alyara_backup login password '<strong-random-password>'
  nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 5;
grant pg_read_all_data to alyara_backup;
alter role alyara_backup bypassrls;   -- required for pg_dump to read RLS-protected rows
```

The role has SELECT on all tables (including `auth.users` for a complete dump), cannot write or run DDL, and needs `BYPASSRLS` only because `pg_dump` sets `row_security = off`. Store its connection string as the `DATABASE_URL` secret (session pooler, port 5432, `sslmode=require`) and never print it.

**Windows Task Scheduler (local workstation).** Requires `bash` (Git for Windows) and `pg_dump` on `PATH`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-backup-task.ps1            # daily 02:00
powershell -ExecutionPolicy Bypass -File scripts\install-backup-task.ps1 -At 03:30
powershell -ExecutionPolicy Bypass -File scripts\install-backup-task.ps1 -Uninstall
```

`DATABASE_URL` is stored DPAPI-encrypted for the current user in `%LOCALAPPDATA%\Alyara\backup-db.secret`; the task runs `scripts/run-backup-task.ps1`, logs to `%USERPROFILE%\alyara-backups\backup.log`.

### Verify and restore

```bash
sha256sum -c alyara-<UTC>.sql.gz.sha256                    # or: shasum -a 256 -c ...
# Full automated drill against a throwaway LOCAL Postgres (refuses remote/Supabase hosts):
scripts/verify-restore.sh alyara-<UTC>.sql.gz "postgresql://postgres:<pw>@127.0.0.1:5432/restore_verify"
```

Restore into a **fresh database** (staging project, or a new Supabase project) — never on top of production. `scripts/verify-restore.sh` checks: 13 tables, RLS on all 13, 36 policies, grants (`anon`/`authenticated`/`service_role`), analytics RPC permissions, legacy trigger removal, `auth.users` triggers, `ensure_rls`, per-table row counts against the archive, and `anon`/`service_role` functional reads. Restore errors from Supabase-managed schemas (`auth`, `storage`, `vault`, `realtime`, `graphql`) are expected on stock Postgres; any error mentioning `public.` fails the drill.

For a Supabase project where the `auth` schema already exists, see [`DISASTER_RECOVERY.md`](DISASTER_RECOVERY.md) §3 (public-schema vs full-project recovery).

## Monitoring

- `GET /api/health` — public readiness probe, returns `503` when the DB check fails.
- Admin → **Activity & Health** — DB ping, in-process P50/P95/P99 latency, cache entries, uptime, and the `admin_activity_log` audit trail.
- Structured JSON logs (`ts`, `level`, `requestId`, `event`, sanitized `data`) are emitted to stdout; `x-request-id` and `x-response-time-ms` headers are set on SSR responses and API routes. Sensitive keys (`password`, `token`, `secret`, `authorization`, `cookie`, `api_key`) and secret-looking values are redacted.
- Security headers (CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production) are applied at three layers: `src/start.ts` (SSR + API responses), `vercel.json` (static assets / Vercel edge), and `vite.config.ts` (local dev only).

## Verification and tests

```bash
npm test                             # unit tests only — no database, no network
npm run test:integration             # staging-only order/idempotency/stock/coupon tests (skipped unless TEST_* is configured)
node scripts/smoke-test.mjs https://your-domain.com  # post-deploy: health, pages, headers, admin gate, CORS, assets, 404
```

**Unit tests** (`vitest.config.ts`) cover pure logic: order/coupon/stock rules, validation, routing, security helpers and the test-database guard. They never read `.env` credentials and never touch a database.

**Integration tests** (`vitest.integration.config.ts`, `src/test/orders.integration.test.ts`) run only against a **dedicated staging Supabase project**. They read `TEST_DATABASE_URL`, `TEST_SUPABASE_URL` and `TEST_SUPABASE_SERVICE_ROLE_KEY` from `.env.test` (gitignored — see `.env.test.example`) or the process environment, and never from `.env`. `src/test/test-db-guard.ts` refuses to run if any value is missing, equals a production value, or points at the production project, and every destructive operation (insert/update/delete/cleanup) re-checks the target before executing. Without a staging configuration the suite is skipped.

To prepare a staging project: create a new Supabase project (never reuse the production project), apply `drizzle/migrations/0000`–`0005`, seed a few products, then copy `.env.test.example` to `.env.test` and fill in the staging values. See [`DISASTER_RECOVERY.md`](DISASTER_RECOVERY.md) §5.2.

## Reliability behavior

- **Order idempotency:** checkout sends a client-generated UUID per cart state (`orders.idempotency_key`, unique index). A retried submission returns the original order instead of creating a duplicate; a unique-violation race also resolves to the original order.
- **Stock rollback:** `apply_order_effects` decrements stock atomically; if any line cannot be covered the order and items are removed and the shopper is asked to review the cart.
- **Email circuit breaker:** after 5 consecutive Resend failures (5xx/timeouts) the breaker opens for 60s and skips email attempts, then allows a single half-open trial. 4xx responses count as provider-reachable. Orders are never blocked by email failures.
- **Timeouts:** Supabase calls 20s, Resend 10s, email retried once on transient failure with an `Idempotency-Key`.
- **Cache invalidation:** admin writes and new orders invalidate tagged cache entries (`products`, `reviews`, `orders`, `messages`, `faqs`).

## Known limitations (not configured)

- **Redis / distributed cache and rate limiting:** current cache and rate limiter are bounded in-process per instance. Multi-instance deployments need Redis/Upstash for shared state.
- **OpenTelemetry:** no collector or OTel SDK configured; structured JSON logs with request IDs and in-process latency percentiles are provided instead.
- **Automatic backups and rollback:** scripts/docs exist, but scheduling and rollback automation are not enabled.
- **Compression:** handled by Vercel/Cloudflare CDN; no custom compression middleware.
- **Background job queue:** none; email notifications run inline with a 10s timeout, one retry, a circuit breaker and an idempotency key.
- **Image conversion at upload:** new admin uploads are validated (magic bytes, size, MIME) and served through `/api/public/product-image/<id>`; WebP variants exist only for bundled static assets, not for runtime uploads.
- **Database connection pooling:** Supabase PostgREST is HTTP-based, so there is no app-side pool; direct `psql`/backup connections use Supabase's pooler/direct URL.
