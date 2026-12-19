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
- Existing email/password accounts cannot be inventoried here. This branch removes email/password UI and email confirmation handling, but hosted Supabase providers must remain unchanged until the account impact is reviewed with the owner.
- Live design was not inspected from this checkout. Keep styling within the existing CSS until the deployed baseline can be compared.

## Current page plan

1. Auth cleanup (this branch): Google-only sign-in screen, callback return path, profile completion form, and metadata trigger migration. Hosted provider changes and live OAuth verification remain pending access.
2. Shell, Travel label/route, and global bag.
3. Shops, then wholesale/reselling, storefront/checkout, orders, Travel, courier collection, messaging, money, admin, and PWA hardening.
