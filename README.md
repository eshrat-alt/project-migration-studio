# Alyara Perfumes

E-commerce storefront and admin panel for Alyara Perfumes — built with TanStack Start, Supabase and Tailwind CSS, deployed on Vercel.

## Features

- **Shop**: home, shop (search, category filter, sort), categories, product details, cart (localStorage), checkout with Cash on Delivery (coupons, stock limits, retry-safe order placement), about, contact, FAQ, newsletter signup.
- **Admin** (`/admin`, Clerk sign-in, invite-only allowlist): overview stats, orders (status updates, timeline, delete), products (CRUD, image upload or import from link), categories, customers, coupons, reviews (moderation), reports + CSV export, messages, settings, activity & health.
- **Database**: products, orders, order items, order status history, customers/profiles, coupons, reviews, FAQs, newsletter subscribers, store settings, admin activity log — all with row-level security.
- **Production hardening**: security headers/CSP, per-IP rate limiting, server-side pagination + debounced search, bounded TTL cache with invalidation, structured JSON logs with request IDs, `/api/health`, latency metrics, audit log, order idempotency, email circuit breaker, backup script. See [`docs/OPERATIONS.md`](docs/OPERATIONS.md) and [`docs/PRODUCTION_READINESS.md`](docs/PRODUCTION_READINESS.md).

## Development

Requires Node.js 22+.

```sh
npm install
cp .env.example .env   # then fill in the values
npm run dev            # http://localhost:3000
```

Scripts: `npm run build`, `npm run preview`, `npm test` (unit tests, no database), `npm run test:integration` (staging-only, requires `TEST_*` config), `npm run lint`, `node scripts/smoke-test.mjs <url>` (post-deploy checks), `scripts/backup-db.sh` (database backup), `scripts/verify-restore.sh` (restore drill). See [`docs/OPERATIONS.md`](docs/OPERATIONS.md) and [`docs/DISASTER_RECOVERY.md`](docs/DISASTER_RECOVERY.md).

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | browser + server | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | browser + server | Supabase publishable (anon) key |
| `SUPABASE_URL` | server | Same project URL |
| `SUPABASE_PUBLISHABLE_KEY` | server | Same publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Service-role key for server functions (never expose) |
| `VITE_CLERK_PUBLISHABLE_KEY` | browser | Clerk publishable key (admin sign-in) |
| `CLERK_SECRET_KEY` | server only | Clerk secret key (verify admin sessions) |
| `ADMIN_EMAILS` | server only | Comma-separated admin allowlist (no hardcoded fallback) |
| `VITE_SITE_URL` | browser + server | Public origin for Open Graph / preview URLs (e.g. `https://your-domain.com`) |
| `RESEND_API_KEY` | server only | Resend API key for owner notification emails (optional in dev) |
| `OWNER_EMAIL` | server | Where order/contact notifications go |
| `EMAIL_FROM` | server | Sender, e.g. `Alyara Perfumes <orders@yourdomain.com>` |
| `DATABASE_URL` | server / scripts | Postgres URL for `scripts/backup-db.sh` (read-only backup role) |
| `TEST_DATABASE_URL`, `TEST_SUPABASE_URL`, `TEST_SUPABASE_SERVICE_ROLE_KEY` | integration tests only | Separate staging Supabase project for `npm run test:integration` (`.env.test`, see `.env.test.example`) |

## Database

Schema migrations are in `drizzle/migrations/` (`0000_create_shop.sql`, `0001_store_management.sql`, `0002_accounts_and_features.sql`, `0003_activity_log.sql`, `0004_idempotency_and_indexes.sql`, `0005_harden_db_security.sql`). Apply new SQL to the Supabase project, then regenerate types:

```sh
npx supabase gen types typescript --project-id <project-ref> > src/integrations/supabase/types.ts
```

Integration tests are separate from unit tests: `npm test` runs only unit tests, while `npm run test:integration` requires a dedicated staging project configured via `.env.test` (`TEST_DATABASE_URL`, `TEST_SUPABASE_URL`, `TEST_SUPABASE_SERVICE_ROLE_KEY`) and refuses to run against production.

## Admin sign-in (Clerk)

1. Create a Clerk application (use a production instance with your real domain before launch).
2. Put `VITE_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in `.env` / Vercel env vars.
3. Add the admin email(s) to `ADMIN_EMAILS` (or set `publicMetadata.role = "admin"` on the Clerk user).
4. Sign-up is hidden on the site; create the admin user from the Clerk dashboard. Only allowlisted admins pass `requireAdmin`; staff-role reads/editorial writes use `requireStaff`.

## Deploy to Vercel

1. Push this repository to GitHub and import it at vercel.com. `vercel.json` sets the `tanstack-start` framework and security headers; Nitro produces `.vercel/output`.
2. Add the environment variables above in Vercel → Project Settings → Environment Variables (no `VITE_` prefix for server secrets). Set `VITE_SITE_URL=https://your-domain.com`.
3. Use a **Clerk production instance** for the live domain (add the domain in Clerk → Domains and allowed origins).
4. Deploy, then run `node scripts/smoke-test.mjs https://your-domain.com` and check `GET /api/health`.
5. Rollback: Vercel → Deployments → promote a previous deployment (or `vercel rollback`). Verify `/api/health` after every deploy. Details in [`docs/OPERATIONS.md`](docs/OPERATIONS.md).
