# DoorStep audit

## Repository

- Next.js 16.5.3 App Router, React 19.3.1, TypeScript 7.1.2, Supabase JS 2.120.1 and `@supabase/ssr` 0.12.7.
- Routes: `/`, `/auth`, `/auth/callback`, `/auth/confirm` (removed in this branch), `/privacy`, `/[section]`, and `/[section]/[id]`.
- Shared UI: `AuthForm`, `Frame`, `Navigation`, `JobDetail`, `OrderDetail`, `PhotoInput`, `Share`, and `UI`.
- Styling is in `app/globals.css`; the project has no Tailwind config, token file, or configured custom font.
- Supabase clients: `lib/supabase/{browser,server,config}.ts`; session refresh: `proxy.ts`; server actions: `app/actions.ts`.
- App queries use profiles, shops, shop_staff, categories, products, product_photos, product_variants, promotions, follows, saved_items, cart_items, orders, order_items, shipments, shipment_events, jobs, reviews, vehicles, listings, and requests. Storage references include receipts and public media buckets.
- Migrations define those tables plus product_reviews, payments, notifications, app_settings, public_profile_cards, and driver_rating_stats, along with enums, RPCs, triggers, RLS, views, storage policies, and realtime settings. No generated database types or ORM schema are present.
- Environment examples reference `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; optional `DATABASE_URL` is documented.

## Audit limits and safety

- The supplied repository contains a migration set for a fresh schema, not a verified production baseline. No Supabase project connection, live schema, Auth provider configuration, account inventory, Vercel configuration, or production backup is available in this workspace.
- Production data exists according to the project brief. Do not apply the historical fresh-project migrations or invent `0000_baseline.sql` from source alone.
- Auth identities are inventoried below. This branch removes email/password UI and email confirmation handling; hosted provider configuration remains unchanged because this session has no Auth settings management capability.
- Live design was not inspected from this checkout. Keep styling within the existing CSS until the deployed baseline can be compared.

## Current page plan

1. Auth cleanup (PR #1): Google-only sign-in screen, callback return path, profile completion form, and metadata trigger migration. Hosted provider changes and live OAuth verification remain pending access.
2. Shell, Travel label/route, and global bag (implemented on the same branch after PR #1). `/travel` is canonical, `/move` redirects, Travel has Vehicles/Requests/Parcels filters, and the shared bag supports authenticated cart rows plus guest local storage merged after sign-in. Typecheck and production build pass. Preview deployment is pending GitHub/Vercel integration status.
3. Next, Shops (per page-by-page workflow; wait for owner review before beginning).

### Page B implementation notes

- The shared header shows a bag count and opens a responsive drawer on regular screens; the drawer provides quantity changes, remove/undo, subtotal, and checkout link. Full-screen forms and the cart checkout route hide the bag control.
- Guest bag rows are stored in browser local storage. The merge action accepts at most 50 entries, validates product IDs and quantities, and merges only active products into the signed-in user's cart.
- The source brief requires colorful icon image assets and an exact live-design comparison. No icon asset set or reference screenshot exists in this checkout; those visual checks remain pending access to the live baseline. The existing shell CSS and structure were retained.
- Verification: `npm run typecheck` and `npm run build` pass. The PGlite validator could not run because its test-only `@electric-sql/pglite` dependency is missing; installing it stalled under restricted network access. The security test module exports a harness function and was not executed standalone.

## Connected Supabase inspection (2026-12-19)

- Connected project URL: `https://zqsbbghwyuunsflirzpo.supabase.co`.
- Remote migrations matched the repository through `20261218140523_harden_public_projections`; the OAuth profile metadata migration is now applied as `20261219121030_google_profile_metadata`.
- Remote `profiles` includes `full_name`, `phone_whatsapp`, `avatar_url`, and `home_area`, with RLS enabled. The migration's column grant and trigger function were verified after application.
- Auth identity inventory: 2 confirmed accounts: one has both email and Google identities; one has Google only. No email-only account was found. This is an identity inventory, not confirmation of which providers are enabled in Auth settings.
- The connected Supabase account does not have permission to list/create development branches. The migration was applied to the connected primary database after checking the live schema and saving the prior trigger definition for rollback reference.
- Live row counts observed: 2 profiles, 1 shop, 1 product. No data was modified by the migration.
