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
4. **D — Wholesale and reselling:** Existing resale flows remain. The approved Stage D implementation is in progress on `feature/stage-d-connected-catalog`: new listings reuse the canonical Product ID, inventory remains per retail shop, and listing-aware browsing, bag, and checkout paths are connected. Variant-level managed stock, further adversarial cases, and Preview verification remain incomplete.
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

## Stage D diagnosis (2026-12-20)

This section supersedes the earlier status line that called Stage D complete. The initial diagnosis found that the existing wholesale/resale and connected-marketplace code did not meet the single-catalog, received-stock flow. The owner approved the additive implementation plan. Local code and PGlite changes are described below; no remote database changes were made.

### Product setup and existing shop visibility

- The merged product setup is `public.products` with `public.product_photos` and `public.product_variants`: photo ordering is constrained to slots 0–7 (`supabase/migrations/20261218132552_marketplace_tables.sql`); the product wizard collects up to eight photos and options with their own prices and stock (`components/ProductWizard.tsx`, `app/actions.ts`). This is one product row per shop listing in the current schema, not a catalog identity reusable across shops.
- Shop type is named `shops.shop_type` (not `shops.type`), with `retail` and `wholesale`; status is `draft`, `published`, or `paused` (`supabase/migrations/20261219133701_shop_foundation.sql`). The shop wizard supports either type (`components/ShopWizard.tsx`). `publish_shop` requires name, location, a contact method, and a category, but does not require products, so a product-less shop can publish.
- `/shop` and text `/search` query `shop_storefront`, order newest first, cap results at 100, and label each result Retail or Wholesale (`app/[section]/page.tsx`). Text search filters by shop name. A category search deliberately hides the shop results (`matchingShops = q.category ? [] : shops || []`), so published shops are not represented in those search results. There is no All | Retail | Wholesale filter. The wholesale marketplace is a separate link/route, shown only when `DOORSTEP_MARKETPLACE_ENABLED=true`.
- `shop_storefront` and `doorstep_shops_read` expose published shops publicly and a user's own unpublished shops (`supabase/migrations/20261219133701_shop_foundation.sql`); the shop detail route is `/shops/[id]` through `app/[section]/[id]/page.tsx`. Product discovery is a separate `product_storefront` query and requires active products, so shop visibility should not depend on having a product.
- The dedicated `/warehouse` page is not a separate database shop system: it looks up the seeded `shops` row by slug `doorstep-warehouse` and uses the ordinary product catalog (`app/warehouse/page.tsx`, `supabase/seed_doorstep_warehouse.sql`). It is nevertheless a second, special-purpose browsing path alongside the generic marketplace.
- Conditional visibility risk: the untracked `20261220010000_marketplace_settlement_and_views.sql` changes `shop_storefront` to `security_invoker=true`. The shop foundation grants callers SELECT on a restricted column list that excludes contact/toggle fields, while the view reads those fields to mask them. If this migration is applied as written, the invoker may lack the base-column privileges required by the view, breaking the directory and shop pages. Verify with anon and authenticated queries on doorstep-dev before deciding whether to retain this view change.

### Wholesale implementations and data duplication

1. `20261219203426_wholesale_reselling.sql` extends the existing `products`/`product_variants` tables with units, minimum quantities, resale permission and source links; adds `product_price_tiers`; and extends existing `orders`/`order_items` for linked supplier orders. `create_resale_listing` creates another `products` row for a reseller, copies photos and creates linked option rows. This preserves supplier data but duplicates product identity and is not the target “same Product, separate Retail listing” model. Its `product_price_tiers` read policy allows anon/authenticated reads for active products of published shops, without restricting by `shop_type`; `product_storefront` exposes the tiers as `bulk_prices` in `20261219205157_storefront_bulk_prices.sql`. Thus wholesale prices/options are not private from customers under the target visibility rule.
2. `20261219230439_connected_marketplace.sql` adds a second catalog `market_skus` and tables `market_offers`, `market_offer_tiers`, `market_listings`, `market_balances`, `market_movements`, `market_purchases`, `market_shipments`, `market_receipts`, `market_lots`, `market_sales`, `market_sale_lines`, and separate money/journal/return records. Its RPCs insert more `products` rows when creating offers and retail listings. This duplicates product identity and introduces a second offers/listings/inventory/order model alongside the Stage C/D `products`, `product_price_tiers`, `orders`, and `order_items`.
3. There are also competing UI/business paths: legacy reselling at `/resell` and supplier-linked regular orders versus the new `/marketplace`, `/marketplace/stock`, `/marketplace/purchases`, and `/marketplace/manage`; `/warehouse` is a third, special-case entry point. Keep the one `shops` table and the existing photo/option capabilities; consolidate the product identity, offer/listing, stock, and order concepts after schema review. Retire the duplicate flow only after its users/data and rollback are accounted for.

Migration/deployment evidence is limited to repository history. The earlier audit records `20261219203426_wholesale_reselling` and `20261219205157_storefront_bulk_prices` as applied to doorstep-dev, but this was not independently rechecked in this session. There is no local `.env.local`, Supabase CLI, or linked project config available here to safely query `supabase_migrations.schema_migrations`; the committed migration directory alone cannot prove what is deployed. The history does not record application of `20261219230439_connected_marketplace.sql`, and `20261220010000_marketplace_settlement_and_views.sql` is untracked. Confirm both remote migration records against doorstep-dev before any changes. Do not query or migrate the primary/production project.

### RLS, money, environment, and risks

- The connected-marketplace migration enables RLS and grants authenticated SELECT on its tables. Its policies permit any authenticated user to read active offers and their tiers (`market_offers_read`, `market_offer_tiers_read`) and available offer balances (`market_balances_read`); `marketplace/page.tsx` only requires sign-in via `marketContext`, not ownership of a retail shop. This is broader than the required retail-shop-owner/admin access. Conversely, movement, lot, purchase, and journal policies are shop-team/admin scoped. Review the complete policy list before deployment.
- The base `payments` table (`20261218132555_transport_tables.sql`) coexists with `market_money_events` and `market_journal_entries` in the connected-marketplace migration; the untracked settlement migration adds `market_paychangu_txs`. Do not add a further payment/settlement model without mapping and reusing the existing records. No production payment flow was exercised.
- Required Preview/local public settings are `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; both must point to doorstep-dev. `.env.example` lists these names. The supplied brief says Preview is missing them; the older audit says Preview had dev values but needed a redeployment, so the current Vercel configuration remains unverified. Local `.env.local` is absent, which also prevents this checkout from serving Supabase-backed pages. Do not use production values. Keep `PAYCHANGU_SECRET_KEY` server-only; Stage D should use the mock provider and keep any PayChangu test adapter disabled unless explicitly configured for test mode.
- The worktree already contains unrelated/uncommitted marketplace payment changes and the untracked settlement migration (`app/marketplace/actions.ts`, `app/marketplace/purchases/[id]/page.tsx`, `components/MarketSaleDetail.tsx`, `app/api/`, `lib/marketplace/paychangu.ts`, `lib/supabase/service.ts`, and `supabase/migrations/20261220010000_marketplace_settlement_and_views.sql`). They were left untouched and need separate review before merging or enabling the marketplace. Specifically, the action can call the live `https://api.paychangu.com` endpoint when the marketplace feature is enabled and `PAYCHANGU_SECRET_KEY` exists; `DOORSTEP_MARKETPLACE_TEST_PAYMENTS` gates only simulated payment actions, not this PayChangu path. This conflicts with the Stage D no-live-payments rule. Do not configure that secret or enable this path for Stage D; replace/gate it behind an explicit test-only provider after approval. The webhook also allows a missing HMAC signature if `PAYCHANGU_WEBHOOK_SECRET` is unset, although it subsequently verifies the transaction with PayChangu's API; require explicit signature configuration before any production use.
- The existing audit's connected-project notes describe primary-database work. Those are historical records, not authorization to repeat it. For this stage, inspect and validate only doorstep-dev; do not run `db push`, `db reset`, or apply any migration until the target is confirmed.

### Approved architecture and phased plan

- **Keep:** the single `shops` table, `shop_type` and publication lifecycle, public shop directory/detail, merged eight-photo and priced/stocked-option product setup, existing checkout/order/payment foundations, and the Warehouse shop as a normal seeded shop.
- **Refactor:** make Product identity independent of where it is sold; represent wholesale offers and retail listings as shop-specific records associated with that identity; model each shop's owned stock and append-only movements, receiving, and sale traceability; map wholesale orders to the existing order/payment contracts where suitable. Restrict wholesale prices/costs and private inventory to authorized shop owners/admins.
- **Retire after a data/rollback plan:** duplicate product rows used as resale copies and by market offers/listings; `market_skus` as a parallel product catalog; competing `/resell` and market stock/order flows; and any duplicate financial state that can be represented by the existing payments plus approved append-only ledger design. Do not drop tables in the initial additive migration.
- **Phases:** (1) maintainer verifies doorstep-dev schema/migration history and RLS with role-specific queries; (2) the owner approved the canonical schema, data mapping, and additive migration; (3) implement stock/order RPCs, authorization, idempotency, and shared UI; (4) automated cooking-oil and adversarial/concurrency tests plus `VERIFICATION.md`; (5) deploy Preview against doorstep-dev and pass the full end-to-end journey before considering completion. Document migration and policies for database-maintainer review; no production rollout is in scope.
- **Risks:** migration status drift; permission failures if invoker views lack base-column grants; product/stock/payment duplication; wholesale-price leakage; mismatched shop publication/offer-active state; and a false sense of completion from SQL-only tests without the Preview journey. Keep remote rollout blocked until the remaining review and Preview gates pass.

### Implementation progress (2026-12-20)

- Added the append-only Stage D migration and a PGlite scenario for a shared Product ID, two supplier offers, retail receipt and sale, independent shop listings, and retail-shop versus non-retail offer visibility.
- Connected retail-listing rows to catalog tiles and listing-specific product detail, guest/signed-in bag entries, bag pricing, cart grouping, and the managed retail sale RPC.
- Added All/Retail/Wholesale filters that preserve category and text-search filters, and include shops matching a category.
- Local checks passed: `node tests/pglite/wholesale.cjs`, `npm run typecheck`, and `git diff --check`.
- Still incomplete: variant-level managed stock/selection, broader adversarial and concurrency tests, full manual/Preview journey, remote migration-history verification, and build validation. No remote database or payment provider was accessed.
- Existing PayChangu changes and the separate settlement migration in the worktree predate or are outside this Stage D scope; they were not enabled or deployed.
