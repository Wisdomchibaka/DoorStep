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

- The supplied repository contains a migration set for a fresh schema, not a verified production baseline. The connected Supabase project was inspected, but its account could not create a development branch. The owner later explicitly requested a live rollout, so the additive Shops migration was applied to the primary database after local PGlite validation.
- Production data exists according to the project brief. Do not apply the historical fresh-project migrations or invent `0000_baseline.sql` from source alone.
- Auth identities are inventoried below. This branch removes email/password UI and email confirmation handling; hosted provider configuration remains unchanged because this session has no Auth settings management capability.
- Live design was not inspected from this checkout. Keep styling within the existing CSS until the deployed baseline can be compared.

## Current implementation status

This status replaces the earlier page-plan notes. The latest project brief defines the next work as stage D, Wholesale and Reselling.

1. **A — Sign-in:** Google-only UI, OAuth callback, profile completion flow, and profile metadata migration are in the repository. Hosted Supabase provider settings and live sign-in verification remain.
2. **B — Shell and bag:** `/travel` navigation, `/move` redirect, global guest/signed-in bag, and install/offline support are implemented. Exact approved icon/design comparison and final mobile checks remain.
3. **C — Shops and products:** Shop setup, storefront, basic seller controls, and the product wizard are implemented. Product creation supports up to eight photos and options with per-option price and stock. The fuller edit/duplicate/delete and seller workflow in the brief remains incomplete.
4. **D — Wholesale and reselling:** Implemented on the development branch. Products support units, minimum quantities and bulk prices. Resellers can save or publish listings, choose stock or order on request, and control supplier attribution. Linked supplier orders require acceptance before customer orders can be packed. Revoking permission pauses resale listings.
5. **E — Storefront and checkout:** Product details, photo gallery, variants, bag, and pay-on-delivery checkout exist. The three-step delivery/payment/review flow, delivery-fee breakdown, and seller enquiry action remain. PayChangu is not wired into checkout.
6. **F — Orders and courier receipts:** Order timeline, receipt upload, checker assignment/review, and shipment audit records exist. Full acceptance testing remains.
7. **G — Travel:** Vehicle listings, ride/parcel/cargo requests, parcel tab, and job-related flows exist. The brief's full nationwide filters, verification/contact rules, delivery proof/code, and acceptance checks remain to be verified or implemented.
8. **H — Courier collection and warehouses:** Not implemented.
9. **I — Messaging and enquiries:** Not implemented. Shop messaging is currently marked unavailable.
10. **J — Money:** Payment schema and trusted fulfillment groundwork exist, but there is no provider checkout or webhook, subscription/fee workflow, or ledger implementation. A test credential is stored as the sensitive Vercel variable `PAYCHANGU_SECRET_KEY` for Preview only; no application code reads it yet. It is not configured for Production.
11. **K — Admin:** Some protected database functions exist; the full admin console and staff/warehouse/finance workflows are missing.
12. **L — PWA and hardening:** Install/offline support exists. Full acceptance testing, performance checks, security checks, and `VERIFICATION.md` are still outstanding.

## Deployment and development blockers

- Page 7 product setup was merged as PR #5 (`4043d878`) and is live on `https://doorsteptech.vercel.app`. `npm run typecheck`, `npm run build`, and `git diff --check` passed for that change.
- Supabase project `doorstep-dev` (`agkahwnzpsspplklxicc`) was created in the same organization as production at a quoted cost of $0/month, in `eu-north-1` to match production. It is a separate free project; no production data was copied. The 11 repository migrations through `20261219144628_public_shop_whatsapp` have been applied to it in order.
- The D migrations `20261219203426_wholesale_reselling` and `20261219205157_storefront_bulk_prices` were applied to the development project. The local functional check covers bulk pricing, draft publication, linked order acceptance and rejection, stock restoration, and permission revocation.
- The development project contains a sample wholesale shop and two products. The Preview shop page and sample product were opened successfully. Signed-in resale flows still require Google OAuth configuration in the development project.
- Vercel Preview uses the development project's public URL and publishable key. The existing production variables remain production-only. A new Preview deployment is needed for these environment changes to take effect; previously built Preview deployments are unchanged.
- Google OAuth still needs configuration in the new development project before sign-in can be verified there. The connected Supabase tools do not expose Auth provider configuration. Do not point Preview at the production database or use production credentials for development.
- Supabase Free projects can pause after seven days with low activity; visit the project or make a few real requests periodically if Preview stops responding.
- The repository's migration history is not a verified production baseline. Do not invent a `0000_baseline.sql` or apply the historical fresh-schema migrations to production. Additive migrations for later stages need a development database and review first.
- `.env*` is ignored except `.env.example`; keep real credentials in Vercel sensitive environment variables or ignored local `.env.local` files. Do not add secrets to the repository.
- The previous page-plan and deployment notes in this file were stale; this section is the current progress record.

## Next step

Review the D preview and configure Google OAuth for the development project to verify signed-in flows. Production has not received the D migration. Stage E remains pending.

## Connected Supabase inspection (2026-12-19)

- Connected project URL: `https://zqsbbghwyuunsflirzpo.supabase.co`.
- Remote migrations matched the repository through `20261218140523_harden_public_projections`; the OAuth profile metadata migration is now applied as `20261219121030_google_profile_metadata`.
- Remote `profiles` includes `full_name`, `phone_whatsapp`, `avatar_url`, and `home_area`, with RLS enabled. The migration's column grant and trigger function were verified after application.
- Auth identity inventory: 2 confirmed accounts: one has both email and Google identities; one has Google only. No email-only account was found. This is an identity inventory, not confirmation of which providers are enabled in Auth settings.
- The connected Supabase account does not have permission to list/create development branches. The OAuth profile metadata migration was applied to the connected primary database after checking the live schema and saving the prior trigger definition for rollback reference. The Shops migration was subsequently applied to primary following the owner's live-deployment instruction.
- Live row counts observed: 2 profiles, 1 shop, 1 product. No data was modified by the migration.
