# Disaster Recovery — Alyara Perfumes

This document explains how to recover the Alyara Perfumes database after data loss, a bad migration, or a Supabase project incident, and what a logical backup does and does **not** contain.

## 1. What we back up

| Item | How | Where |
| --- | --- | --- |
| `public` schema: all business tables, data, RLS policies, functions, triggers, grants, sequences | `scripts/backup-db.sh` → `pg_dump --no-owner --format=plain` → `gzip` + `.sha256` | Private S3-compatible bucket (`alyara-db-backups/`), 30-day retention (default) |
| `auth`, `storage`, `realtime`, `vault`, `graphql` schemas (as they exist at dump time) | Included in the same dump | Same archive |

Backups run from `.github/workflows/db-backup.yml` (daily 02:00 UTC once `BACKUP_ENABLED=true`; manual `workflow_dispatch` always allowed). Every backup is checksum-verified twice (locally and after download round-trip) and then **restored into a throwaway Postgres 17 container** by `scripts/verify-restore.sh`. A weekly drill (`.github/workflows/db-restore-drill.yml`) restores the latest stored archive independently.

**Not in the backup:** Storage object bytes (Supabase Storage buckets such as the private `product-images` bucket), Auth users' passwords/sessions/MFA factors, project API keys and JWT secret, Auth configuration (redirect URLs, signup settings, email templates), Realtime/GraphQL configuration, Vault secrets, and database/role settings managed outside SQL. See §4.

## 2. Recovery options at a glance

| Scenario | Recommended recovery | Typical RPO |
| --- | --- | --- |
| Accidental `DELETE`/`UPDATE`, bad migration, dropped table | Restore the latest backup into a **staging** Supabase project, copy back the affected rows/schema, or promote staging | Up to 24 h (daily backup) |
| Whole database corrupted or project unusable | Restore backup into a **new** Supabase project, then repoint app env vars | Up to 24 h |
| Supabase platform incident / region outage | Supabase paid-plan backups / PITR (if enabled on the plan) or restore the latest dump into a new project in another region | Plan-dependent (PITR: minutes) |
| Ransomware / compromised credentials | Rotate keys, create a new project, restore from the last known-good backup | Up to 24 h |

## 3. Two restoration modes

### 3.1 Public-schema restore (recommended for staging / new Supabase projects)

Use this when the target is a Supabase project (existing or newly created). Supabase already provides the managed schemas, roles and extensions, so restore only the application schema:

```bash
# 1. Verify the archive checksum
sha256sum -c alyara-<UTC>.sql.gz.sha256

# 2. Restore into the staging project (as postgres). Errors from Supabase-managed
#    schemas that already exist are expected; any error mentioning "public." is not.
gunzip -c alyara-<UTC>.sql.gz | psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=0 2> restore-errors.log
grep -i 'public\.' restore-errors.log   # must be empty
```

What is restored by the `public` part of the dump: all 13 tables and rows, 36 RLS policies, RLS enabled on every table, table/function grants (`anon`, `authenticated`, `service_role`), the analytics RPCs, `apply_order_effects`, `has_role`, `handle_new_user` / `sync_profile_email`, and the `ensure_rls` event trigger.

What you must create/verify separately in the target project:
- **Roles**: `anon`, `authenticated`, `service_role` exist in every Supabase project. A custom read-only backup role (like `alyara_backup`) must be recreated if you want to keep using it.
- **Extensions**: `pgcrypto`, `uuid-ossp`, `pg_stat_statements`, `supabase_vault` — already enabled in Supabase; the dump's `CREATE EXTENSION IF NOT EXISTS` lines are no-ops.
- **Storage buckets**: create the private `product-images` bucket (and any others) and re-upload objects if needed.
- **Auth**: users are in `auth.users` (restored by the full dump when restoring into an empty project; otherwise create/invite them). The triggers `on_auth_user_created_profile` and `on_auth_user_email_sync` on `auth.users` are restored only if the dump is restored with sufficient privileges (the `postgres` role owns them).
- **Project config**: API keys, Auth settings, redirect URLs, and Vercel environment variables are **not** in the dump.

### 3.2 Full project recovery (new empty Supabase project)

Use when the original project is gone. Create a new Supabase project (same or another region), then restore the full dump into it:

```bash
# Verify checksum first
sha256sum -c alyara-<UTC>.sql.gz.sha256

# Restore into the new project's direct/session connection string (as postgres)
gunzip -c alyara-<UTC>.sql.gz | psql "$NEW_PROJECT_DATABASE_URL" -v ON_ERROR_STOP=0 2> restore-errors.log
grep -i 'public\.' restore-errors.log    # must be empty
```

Then:
1. Recreate Storage buckets/objects.
2. Recreate Auth users (if `auth.users` rows were not restored cleanly) and re-invite admins in Clerk (Clerk is separate and unaffected).
3. Update `SUPABASE_URL`, `VITE_SUPABASE_URL`, publishable key, `SUPABASE_SERVICE_ROLE_KEY` in Vercel (and locally in `.env`), and `DATABASE_URL` for backups.
4. Run `node scripts/smoke-test.mjs https://<domain>` and check `GET /api/health`.
5. Take a fresh backup immediately after recovery.

### 3.3 Full Supabase project recovery (platform-level)

Supabase's own physical backups and Point-in-Time Recovery (PITR) are plan features (the current project has WAL-G enabled but no PITR and no listed backups on its plan). If the plan is upgraded, platform backups can restore the project in place without a dump. Our logical dumps remain the portable fallback and the only option for restoring into a different project/region.

## 4. Supabase-managed components checklist

| Component | Managed by | Restored by our dump? | Action after restore |
| --- | --- | --- | --- |
| `auth.users`, `auth.identities`, sessions | Supabase Auth | Rows only (if full dump into empty project); sessions are not portable | Re-create/invite users or confirm rows restored |
| Auth config (signup, redirects, email) | Supabase dashboard | No | Reconfigure (see `docs/OPERATIONS.md`) |
| Storage buckets + objects (`product-images`) | Supabase Storage | Bucket rows only; **object bytes are not in the dump** | Re-create bucket, re-upload images (or keep a separate object backup) |
| Extensions (`pgcrypto`, `uuid-ossp`, `pg_stat_statements`, `supabase_vault`) | Supabase | `CREATE EXTENSION IF NOT EXISTS` lines only | Already present in Supabase |
| Roles (`anon`, `authenticated`, `service_role`, `supabase_*`) | Supabase | Grants only (roles must exist) | Exist by default; recreate custom backup role if needed |
| Realtime publication (`supabase_realtime`) | Supabase | Publication definition | Verify if Realtime is used |
| GraphQL / pg_meta / pgbouncer schemas | Supabase | Not portable (restore errors expected on stock Postgres) | Provided by Supabase |
| Event trigger `ensure_rls` + `rls_auto_enable()` | Our migration + Supabase event trigger | Yes (`public` schema) | Verify `select * from pg_event_trigger where evtname='ensure_rls'` |
| API keys, JWT secret | Supabase | No | Copy from the project settings into Vercel/env |

## 5. Restore drills

### 5.1 Local / CI drill (verified, automated)

`scripts/verify-restore.sh <backup.sql.gz> <local_database_url>` restores into a **fresh local** Postgres database and checks:
- checksum + gzip integrity; refuses non-local targets and non-empty databases;
- restore errors involving the `public` schema = 0 (errors in Supabase-managed schemas are expected on stock Postgres: the Supabase-only `pg_attver` column option and the missing `supabase_vault` extension);
- 13 public tables, RLS enabled on 13, 36 policies;
- grants: `anon` can read `products` but not `orders`; `authenticated` can read `orders` and execute `has_role` but **not** `dashboard_summary`; `service_role` can execute `dashboard_summary`; `anon` cannot execute `apply_order_effects`;
- legacy `grant_owner_admin` is absent; `auth.users` triggers are exactly `on_auth_user_created_profile` and `on_auth_user_email_sync`; `ensure_rls` event trigger exists;
- row counts for every public table equal the `COPY` blocks in the archive;
- functional reads: `anon` reads products through RLS, is denied orders; `service_role` `dashboard_summary()` matches the orders count.

It runs automatically:
- in `.github/workflows/db-backup.yml` (`verify-restore` job) after every backup;
- weekly in `.github/workflows/db-restore-drill.yml` against the latest stored archive.

### 5.2 Staging Supabase project drill (procedure)

A staging project is required to test the Supabase-managed pieces (Auth triggers, Storage, PostgREST/RLS as seen by real JWT roles). **Status: not provisioned yet.**

Required permissions to create a separate Supabase staging project:
- **Dashboard route (recommended):** sign in as an **owner/admin of the Supabase organization**, create a new project, and add a payment method if the org's plan requires one. No API token needed.
- **Management API route:** a personal access token belonging to an org owner/admin with `organizations_read` and `projects:write` scopes, plus `organization_id` as the resource context. The current token has `organizations_read` missing (`GET /v1/organizations` → 403 `Missing required permission(s): organizations_read`) and `POST /v1/projects` → 403 `Resource context not found`, so it **cannot** provision staging.

**Never use the production project as a substitute for staging.**

1. Create a **new** Supabase project (free tier is enough) named e.g. `alyara-staging`; never reuse the production project ref.
2. Copy its connection string and API keys into `.env.test` (see `.env.test.example`): `TEST_DATABASE_URL`, `TEST_SUPABASE_URL`, `TEST_SUPABASE_SERVICE_ROLE_KEY`.
3. Apply migrations `drizzle/migrations/0000` … `0005` to the staging project (in order).
4. Seed minimal data (or restore the latest backup archive into it as in §3.1).
5. **Verify test isolation first** (before any integration test runs):
   ```bash
   npx vitest run src/test/test-db-guard.test.ts   # guard rules, incl. production-ref rejection
   npm run test:integration                       # must SKIP when .env.test / TEST_* are absent
   ```
   Confirm `TEST_SUPABASE_URL` and `TEST_DATABASE_URL` resolve to the **staging** project ref (not `ayjcxjuvtsgvtvvufzyt`), and that `TEST_SUPABASE_SERVICE_ROLE_KEY` differs from the production service-role key. The guard in `src/test/test-db-guard.ts` refuses production refs/values before any query runs, and `assertNotProductionTarget()` gates every destructive operation.
6. Run the integration suite against the verified staging target:
   ```bash
   npm run test:integration          # order creation, idempotency, coupons, stock — staging only
   ```
   Then re-check production row counts and sequences to confirm zero drift.
7. Re-run the restore drill into the staging project after schema changes and verify the checklist in §5.1.

**Guardrails:** never point a restore at production (`verify-restore.sh` refuses remote hosts; the test guard refuses the production project ref/values). Always confirm the target project ref in the connection string before running `psql`.

## 6. Recovery runbook (summary)

1. **Detect** — failed backup/restore workflow opens a GitHub issue; health check `/api/health` returns 503 when the database is unreachable.
2. **Stop writes if needed** — put the app in maintenance (or pause Vercel deployment) to avoid writing on top of a damaged database.
3. **Pick a backup** — latest checksum-verified archive from `s3://<BACKUP_S3_BUCKET>/alyara-db-backups/` (or `~/alyara-backups` for local backups).
4. **Restore to staging first** — run `scripts/verify-restore.sh` locally or restore into a staging Supabase project (§3.1) and verify row counts and the §5.1 checklist.
5. **Recover production** — for a partial data loss, copy the affected rows back; for a full loss, follow §3.2 with a new project and update env vars.
6. **Rotate credentials** if the incident involved credential exposure; invalidate the backup role password if needed.
7. **Post-incident** — take a fresh backup, confirm the next scheduled backup succeeds, and record RPO/RTO actually achieved.
