# Alyara Perfumes — project notes for agents

TanStack Start (React 19 + TanStack Router/Query) shop and admin panel on Supabase
(Postgres, Auth, Storage) deployed to Vercel through Nitro.

## Commands

- `npm run dev` — dev server on http://localhost:3000
- `npm run build` — production build (Nitro output for Vercel)
- `npm test` — Vitest suite
- `npm run lint` — ESLint

## Project rules

- Orders are created only by the public `placeOrder` server function, which prices items from the database, never from browser input. Why: prices sent by the browser can be forged.
- Admin pages live under `src/routes/_authenticated/admin*` and read/write through the browser client under row-level security (`has_role(..., 'admin')`); roles are kept in `user_roles` and granted automatically to the owner emails by the `grant_owner_admin_on_user` trigger.
- Customer pages (`/account/*`) use the same browser client under RLS: customers see only their own profile, orders, order history and reviews (`customer_id = auth.uid()`).
- Product pictures uploaded by admins go to the private `product-images` bucket via a server function and are served by `/api/public/product-image/$name`.
- Server-only code lives in `*.server.ts` files and uses the service-role client (`supabaseAdmin`); never import it from browser code.
- Database schema is tracked in `drizzle/migrations/*.sql`; `src/integrations/supabase/types.ts` is generated with `npx supabase gen types typescript --project-id <ref>`.
- Shop-wide constants (name, WhatsApp number, categories, price format) live in `src/lib/site.ts`.
- Owner emails are sent with Resend from `src/lib/email.server.ts` (`RESEND_API_KEY`, `OWNER_EMAIL`, `EMAIL_FROM`).
- Do not put secret values in the repo. `.env` is gitignored; Vercel uses Project Settings → Environment Variables.
