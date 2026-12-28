# Alyara Perfumes — Production Readiness Report

This document is the final deliverable of the production upgrade. It records what was  
implemented, what was verified, and what still requires external configuration or a  
decision before the site is truly production-ready.

---

## 1. Implemented features

### Security hardening

| Item                   | Implementation                                                                                                                                                                                                                                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fail-closed admin auth | `src/lib/admin-auth.server.ts` — `ADMIN_EMAILS` allowlist (hardcoded legacy fallback removed) or Clerk `publicMetadata.role = "admin"`; no env ⇒ nobody is admin.                                                                                                                                                                                        |
| Server-side RBAC       | `requireAdmin` for destructive/config operations (orders, settings, delete, roles, activity log); `requireStaff` for read/editorial operations (lists, products, reviews, coupons, FAQs, subscribers). Enforced in every admin server function.                                                                                                          |
| Security headers       | CSP (Clerk/Supabase/Google allowed, `frame-ancestors 'none'`, `object-src 'none'`, no `unsafe-eval` in production), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production, `X-DNS-Prefetch-Control: off`. Applied in `src/start.ts` (SSR/API), `vercel.json` (static assets), `vite.config.ts` (dev). |
| CORS / CSRF            | Same-origin only (cross-origin `OPTIONS` ⇒ 403); `createCsrfMiddleware` on all server functions.                                                                                                                                                                                                                                                         |
| Rate limiting          | Per-IP sliding window on `placeOrder` (8 / 10 min), `submitReview` (6 / 10 min), `sendContactMessage` (6 / 10 min), `subscribeNewsletter` (8 / 10 min), `validateCoupon` (30 / 5 min), admin image uploads (30 / 10 min).                                                                                                                                |
| Input validation       | Zod on every server function; product `image_url` restricted to `/api/public/product-image/<uuid>`; uploads validated by magic bytes, size and MIME.                                                                                                                                                                                                     |
| Secrets                | All secrets server-side env vars; `.env` gitignored; `.env.example` has no real credentials.                                                                                                                                                                                                                                                             |
| Safe errors            | Error middleware renders a generic page (no stack traces); server functions return user-safe messages.                                                                                                                                                                                                                                                   |

### Performance

| Item             | Implementation                                                                                                                                                                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Caching          | Bounded in-process TTL cache (`src/lib/cache.server.ts`, 500 entries) for public reads: FAQs, social proof, per-product reviews, home reviews, best sellers, admin nav counts. Tag-based invalidation on admin writes and new orders.                    |
| Pagination       | Server-side pagination (`limit/offset`, `count: exact`) for admin products, reviews, coupons, messages, subscribers, profiles and customers; page sizes 10/20/50 with `TablePagination`; orders keeps bounded loading ("Showing X of Y") with Load more. |
| Debounced search | `useDebouncedValue` on admin products, orders and customers search; wildcard-safe `ilike` (`escapeLike`).                                                                                                                                                |
| Bug fix          | `getBestSellers()` no longer reads `.data` on an already-unwrapped array — homepage Best Sellers now renders real products.                                                                                                                              |
| Images           | 11 WebP variants for bundled assets (`public/images/*.webp`), `<picture>` via `ResponsiveImage` with `srcset`/`sizes`, lazy loading below the fold, `fetchPriority="high"` on hero, explicit width/height to prevent layout shift.                       |
| Query defaults   | QueryClient `staleTime` 30s, `retry` 1, `refetchOnWindowFocus` off; per-request QueryClient on the server.                                                                                                                                               |
| Database         | Migration `0004` adds 6 indexes (orders status+created_at, products active+created_at, reviews product+status, faqs active+sort, subscribers created_at, active coupons). Supabase calls bounded by a 20s timeout.                                       |

### Reliability & monitoring

| Item               | Implementation                                                                                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health check       | `GET /api/health` — DB ping, `200 {"status":"ok","db":"ok"}` or `503`, `cache-control: no-store`, no secrets.                                                                    |
| Latency metrics    | In-process P50/P95/P99/max over the last 1000 requests (`src/lib/metrics.server.ts`), surfaced in Admin → Activity & Health with `x-response-time-ms`.                           |
| Structured logging | JSON lines `{ts, level, requestId, event, data}`; request IDs via `AsyncLocalStorage`; sensitive keys/values redacted; raw `console.error` replaced in server modules.           |
| Request IDs        | `x-request-id` + `x-response-time-ms` on SSR responses and API routes.                                                                                                           |
| Audit log          | `admin_activity_log` (migration `0003`); every admin mutation records actor, action, request id; Admin → Activity page lists recent actions.                                     |
| Timeouts / retries | Supabase 20s; Resend 10s with one retry on 5xx/network only and an `Idempotency-Key`.                                                                                            |
| Circuit breaker    | Resend breaker: opens after 5 consecutive failures for 60s, then one half-open trial (`src/lib/circuit-breaker.ts`).                                                             |
| Order idempotency  | Client UUID per cart state, `orders.idempotency_key` unique index; retried submissions return the original order; unique-violation race resolved to the original order.          |
| Backups            | `scripts/backup-db.sh` (pg_dump → gzip, 14-day retention, `chmod 600`) + restore procedure in `docs/OPERATIONS.md`. **Not scheduled** — requires `DATABASE_URL` and a scheduler. |

### Admin panel & UI/UX

- Loading skeletons on admin lists (`LoadingSkeleton`), empty states, error notes, confirmation dialogs for deletes.
- Optimistic UI with rollback for coupon active toggle, product active/featured toggles and customer block toggle (verified round-trip against the DB).
- Responsive admin tables (`overflow-x-auto`), responsive sidebar navigation, accessible labels on icon buttons, keyboard-usable dialogs (Radix).
- New **Activity & Health** page (DB ping, latency percentiles, cache entries, uptime, audit trail).
- Search + pagination + page-size controls across admin lists.

### Scalability

- Stateless app: no in-memory sessions; Clerk sessions and cart live client-side/cookies; shared state in Supabase.
- Idempotent order placement, circuit breaker, upstream timeouts, bounded caches/maps (no unbounded memory growth).
- Supabase PostgREST is HTTP-based, so there is no application-side DB connection pool to exhaust.
- **Not implemented (documented):** Redis-backed shared cache/rate limit, background job queue, OpenTelemetry collector.

---

## 2. Files created / modified in this upgrade

**Created**

- Security/reliability: `src/lib/security-headers.server.ts`, `src/lib/logger.server.ts`, `src/lib/metrics.server.ts`, `src/lib/rate-limit.ts`, `src/lib/rate-limit.server.ts`, `src/lib/cache.server.ts`, `src/lib/circuit-breaker.ts`, `src/lib/activity.server.ts`, `src/lib/system.server.ts`, `src/lib/system.functions.ts`
- Helpers: `src/lib/image-url.ts`, `src/lib/pagination.ts`, `src/lib/search.ts`, `src/lib/optimistic.ts`, `src/hooks/use-debounced-value.ts`
- UI: `src/components/admin/table-pagination.tsx`, `src/components/responsive-image.tsx`, `src/routes/_authenticated/admin.activity.tsx`, `public/images/*.webp` (11 files)
- API: `src/routes/api/health.ts`
- Database: `drizzle/migrations/0003_activity_log.sql`, `drizzle/migrations/0004_idempotency_and_indexes.sql`
- Ops: `scripts/backup-db.sh`, `scripts/smoke-test.mjs`, `docs/OPERATIONS.md`, `docs/PRODUCTION_READINESS.md`
- Tests: `src/test/security-rules.test.ts`, `src/test/platform-rules.test.ts`, `src/test/orders.integration.test.ts`

**Modified**

- Server core: `src/start.ts`, `src/integrations/supabase/client.server.ts`, `src/integrations/supabase/types.ts`
- Auth/RBAC: `src/lib/admin-auth.ts`, `src/lib/admin-auth.server.ts`
- Admin data: `src/lib/admin.server.ts`, `src/lib/admin.functions.ts`
- Orders/checkout: `src/lib/orders.server.ts`, `src/lib/order-rules.ts`, `src/lib/orders.functions.ts`, `src/routes/checkout.tsx`
- Public server functions: `src/lib/contact.functions.ts`, `src/lib/coupons.functions.ts`, `src/lib/coupons.server.ts`, `src/lib/newsletter.functions.ts`, `src/lib/faqs.functions.ts`, `src/lib/social.functions.ts`, `src/lib/social.server.ts`, `src/lib/product-images.functions.ts`, `src/lib/product-images.server.ts`, `src/lib/image-link.server.ts`, `src/lib/email.server.ts`, `src/lib/contact.server.ts`
- Storefront UI: `src/routes/index.tsx`, `src/routes/about.tsx`, `src/routes/categories.tsx`, `src/routes/product.$id.tsx`, `src/components/product-card.tsx`, `src/components/category-cards.tsx`, `src/lib/products.ts`
- Admin UI: `src/routes/_authenticated/admin.tsx`, `admin.index.tsx`, `admin.orders.tsx`, `admin.products.tsx`, `admin.reviews.tsx`, `admin.coupons.tsx`, `admin.messages.tsx`, `admin.customers.tsx`, `src/components/admin/common.tsx`
- Auth routes (type fixes): `src/routes/auth.tsx`, `src/routes/sign-in.$.tsx`, `src/routes/sign-up.$.tsx`
- Tests/config: `src/test/setup.ts`, `src/test/product-list.test.ts`, `vite.config.ts`, `vercel.json`, `.env.example`, `README.md`

---

## 3. New dependencies

**None.** The upgrade uses packages already in the project (`zod`, `@tanstack/react-query`, `@tanstack/react-start`, `@clerk/tanstack-react-start`, `@supabase/supabase-js`).

---

## 4. Required environment variables

| Variable                                                                | Required   | Notes                                                   |
| ----------------------------------------------------------------------- | ---------- | ------------------------------------------------------- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | yes        | Service role key is server-only                         |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`                    | yes        | Browser client                                          |
| `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`                        | yes        | Use a **Clerk production instance** for the live domain |
| `ADMIN_EMAILS`                                                          | yes        | Comma-separated admin allowlist                         |
| `VITE_SITE_URL`                                                         | yes (prod) | Public origin for OG/preview URLs                       |
| `RESEND_API_KEY`, `OWNER_EMAIL`, `EMAIL_FROM`                           | optional   | Emails skipped safely when unset                        |
| `DATABASE_URL` / `SUPABASE_DB_URL`                                      | optional   | For `scripts/backup-db.sh`                              |

See `.env.example` for a template without credentials.

---

## 5. Database migrations

| Migration                                             | Status                                    | Purpose                                                                |
| ----------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------- |
| `drizzle/migrations/0003_activity_log.sql`            | Applied to project `ayjcxjuvtsgvtvvufzyt` | `admin_activity_log` table + index + RLS (service role only)           |
| `drizzle/migrations/0004_idempotency_and_indexes.sql` | Applied to project `ayjcxjuvtsgvtvvufzyt` | `orders.idempotency_key` + unique partial index; 6 performance indexes |

`src/integrations/supabase/types.ts` was updated by hand for `admin_activity_log` and `orders.idempotency_key`; regenerate with `npx supabase gen types typescript --project-id <ref>` when convenient.

---


## 6. Security improvements (summary)

1. Removed hardcoded admin email fallback — admin access is fail-closed.
2. Split admin permissions into `requireAdmin` and `requireStaff` and applied them to every admin server function.
3. Added full security header set + CSP (no `unsafe-eval` in production) at three layers.
4. Same-origin-only CORS and CSRF protection on server functions.
5. Per-IP rate limits on all public mutation endpoints and admin image uploads.
6. Image URL validation and upload magic-byte/size validation.
7. Structured logging with redaction; generic error pages; no stack traces to clients.
8. Request IDs for tracing; audit log of admin actions.

## 7. Performance improvements (summary)

1. Tagged TTL cache with invalidation for public reads and nav counts.
2. Server-side pagination with total counts and page-size controls on admin lists.
3. Debounced, wildcard-safe server-side search.
4. Fixed Best Sellers data bug.
5. WebP variants + responsive `srcset` + lazy loading + explicit dimensions.
6. QueryClient defaults tuned; per-request server QueryClient.
7. New database indexes; Supabase fetch timeout.

## 8. Test results

| Suite                                               | Result                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx tsc --noEmit`                                  | **0 errors** (down from 18 pre-existing)                                                                                                                                                                                                                                                                                                                      |
| `npm test`                                          | **44/44 pass** — 39 unit tests + 5 real-database integration tests (orders: pricing, idempotent retry, unknown product, coupon valid/invalid, stock overflow rollback)                                                                                                                                                                                        |
| Production build (`vite build`, node-server preset) | **OK**                                                                                                                                                                                                                                                                                                                                                        |
| `scripts/smoke-test.mjs` against production build   | **11/11 pass** (health, 5 pages + headers, admin gate, cross-origin preflight, assets, request ID, 404)                                                                                                                                                                                                                                                       |
| Browser checks                                      | Homepage (best sellers, FAQ, newsletter, WebP, lazy images), checkout order placed with `idempotency_key` stored and stock decremented (cleaned up), admin sign-in via Clerk ticket, all admin pages render, pagination "Showing 1–10 of 10", coupon toggle round-trip to DB, Activity & Health page shows healthy + audit rows, sign-in console **0 errors** |

## 9. Deployment instructions

1. Push to GitHub, import in Vercel (`vercel.json` already sets `framework: tanstack-start` and security headers).
2. Set all environment variables in Vercel Project Settings (production + preview).
3. Create/configure a **Clerk production instance** for the live domain and set its keys.
4. Set `VITE_SITE_URL=https://your-domain.com`.
5. Deploy, then run `node scripts/smoke-test.mjs https://your-domain.com` and check `GET /api/health`.
6. Verify `/admin` sign-in with an allowlisted admin email.

## 10. Backup and recovery

- Script: `scripts/backup-db.sh` (requires `DATABASE_URL`; writes `backups/alyara-<UTC>.sql.gz`, 14-day retention, `chmod 600`).
- Schedule it (cron / GitHub Actions / Task Scheduler) and copy archives to encrypted off-site storage.  
  |  |  |  
  | --- | --- |
- Restore: `gunzip -c backups/alyara-<timestamp>.sql.gz | psql "$DATABASE_URL"` — restore to staging first, verify row counts, then production.
- Supabase platform backups (paid plans) are separate from this script.

## 11. Remaining limitations

- **Not deployed yet** — Vercel project, production Clerk instance and env vars are external steps.
- **Resend not configured** — `RESEND_API_KEY` unset, so owner emails are skipped (logged as `email_skipped_not_configured`).
- **Cache and rate limiter are per-instance** — fine on a single serverless region; multi-instance requires Redis/Upstash.
- **No OpenTelemetry** — JSON logs + in-process percentiles instead; no external collector.
- **Backups/rollback not automated** — scripts and documented procedures only.
- **No background job queue** — emails run inline (bounded by timeout, breaker, idempotency key).
- **Sample data still present** — 54 seed orders, demo reviews, subscribers; remove before launch if undesired.
- **Runtime image uploads are not converted to WebP** — only bundled static assets have WebP variants.
- **Customer accounts / AI chat / full page transitions** from the original roadmap were not built (guest checkout only, by earlier decision).

## 12. Production readiness checklist

| Check                                                  | Status                    |
| ------------------------------------------------------ | ------------------------- |
| TypeScript clean                                       | ✅ 0 errors                |
| Unit + integration tests pass                          | ✅ 44/44                   |
| Production build succeeds                              | ✅                         |
| Post-build smoke test                                  | ✅ 11/11                   |
| Security headers verified in production build          | ✅                         |
| Admin routes gated when signed out                     | ✅                         |
| Audit logging on admin mutations                       | ✅                         |
| Health endpoint + latency metrics                      | ✅                         |
| Order idempotency + stock rollback verified against DB | ✅                         |
| Database migrations applied                            | ✅ 0003, 0004              |
| Vercel deployment + env vars                           | ⏳ external                |
| Clerk production instance                              | ⏳ external                |
| `VITE_SITE_URL` set to live domain                     | ⏳ external                |
| Resend key + verified sender domain                    | ⏳ optional / external     |
| Scheduled backups configured                           | ⏳ external (script ready) |
| Sample data removed                                    | ⏳ optional                |

**Verdict:** the code, tests, build and operational documentation are ready. The application  
should not be called live-production-ready until the external items above (deployment,  
production Clerk instance, env vars, optional Resend and backup schedule) are completed.

