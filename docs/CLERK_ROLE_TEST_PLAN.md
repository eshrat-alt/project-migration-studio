# Clerk Role Authorization — Safe Test Plan

**Scope:** Admin, staff (admin/editor), editor, and viewer roles for the Alyara Perfumes admin area.
**Rule:** Do **not** change existing Clerk users, their roles, or `ADMIN_EMAILS` without explicit approval. All live tests below use dedicated throwaway test users created only for the drill and deleted afterwards.

## 1. Authorization model (code)

`src/lib/admin-auth.server.ts` resolves the signed-in Clerk user:

| Role | How it is granted | `isAdmin` | `isStaff(role)` | Server functions allowed |
|---|---|---|---|---|
| `admin` | Email in `ADMIN_EMAILS` **or** `publicMetadata.role = "admin"` | `true` | `true` | All `requireStaff` reads/editorial + all `requireAdmin` destructive writes |
| `editor` | `publicMetadata.role = "editor"` (set in Clerk Dashboard / Backend API only) | `false` | `true` | `requireStaff` reads/editorial (products, coupons, reviews, FAQs, orders list, dashboard) — **denied** `requireAdmin` writes (order status/payment/delete, product/coupon/review/message delete, settings) |
| `viewer` | Any signed-in Clerk user without an admin email or recognised metadata role | `false` | `false` | No admin server functions (`Forbidden`) |
| anonymous | No valid Clerk session | — | — | `getAdminSession` redirects to `/sign-in`; all admin server functions return `Unauthorized` |

`ADMIN_EMAILS` is fail-closed: unset → `[]`. Unknown `publicMetadata.role` values resolve to `viewer`. Roles can never be set from the browser.

## 2. Already verified without changing any Clerk user

- **Unit matrix (10/10 PASS):** `src/test/admin-authorization.test.ts` with mocked Clerk server module covers anonymous, allowlisted admin (case-insensitive), metadata admin, editor, viewer, unknown role, fallback email, and unset `ADMIN_EMAILS`.
- **Live admin session (PASS):** short-lived Clerk Admin API session token for the existing admin user + Clerk dev-browser handshake:
  - `getAdminSession` anonymous → serialized redirect to `/sign-in`; signed-in → `role:"admin", isAdmin:true`.
  - `requireStaff` functions (`adminNavCounts`, `adminDashboard`, `adminListOrders`): anonymous → `Unauthorized`; admin → real data (`pendingOrders=11`, `pendingReviews=2`, `messages=0`, dashboard totals).
  - `CSRF`: cross-origin `OPTIONS` and cross-origin server-function POST → `403`; same-origin server function → `200`.
- **Live write operations:** intentionally **not executed** against production to avoid changing customer/order data.

## 3. Live read/write test plan (requires approval to create temporary test users)

Run against a **local preview of the built app** (never a deployed production site), using a throwaway Clerk test user for each role. Do not reuse production user IDs.

1. **Create temporary users** via Clerk Backend API (development instance only), with unique `+role-test` emails not in `ADMIN_EMAILS`:
   - `editor` → `PATCH /v1/users/{id}` with `public_metadata: {"role":"editor"}`
   - `viewer` → `public_metadata: {}`
   - `admin` → `public_metadata: {"role":"admin"}` (or use the existing admin session)
2. **For each role, obtain a session** using the same dev-browser handshake + short-lived `/v1/sessions/{id}/tokens` flow used in Phase 3 (align `__client_uat` ≤ JWT `iat`).
3. **Verify reads (`requireStaff`)** with same-origin `Origin` header:
   - `getAdminSession`: admin → `role:"admin"`, editor → `role:"editor", isAdmin:false`, viewer → `role:"viewer"`; anonymous → `/sign-in` redirect.
   - `adminNavCounts`, `adminDashboard`, `adminListOrders` (with valid payload), `adminListProducts`, `adminListCustomers`, `adminListCoupons`, `adminListReviews`, `adminGetSettings`, `adminListMessages`, `adminListFaqs`: admin/editor → `200` with data; viewer → `Forbidden`; anonymous → `Unauthorized`.
4. **Verify writes (`requireAdmin`)** using **non-destructive, reversible operations** or dry-run assertions only:
   - Preferred: call `adminUpdateOrderStatus` with the order's **current** status (no-op update) — admin → success; editor/viewer → `Forbidden`.
   - Alternative: assert `Forbidden` on `adminDeleteOrder`, `adminDeleteProduct`, `adminSaveSettings` for editor/viewer without invoking destructive behavior as admin.
   - Never create, cancel or delete a real customer order during the test.
5. **Cleanup:** revoke sessions (`POST /v1/sessions/{id}/revoke`) and delete the temporary Clerk users (`DELETE /v1/users/{id}`). Confirm `ADMIN_EMAILS`, existing users and production data are unchanged.

## 4. What remains NOT VERIFIED

Live `editor` and `viewer` sessions and live `requireAdmin` write acceptance/rejection were **not verified** because no throwaway Clerk users exist and creating them requires approval. Do not claim full Clerk role coverage until §3 is executed.
