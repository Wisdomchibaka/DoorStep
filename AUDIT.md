# Shop catalog and seller-tools audit

**Reviewed:** 2026-12-22

**Checkout:** `merge/retail-cleanup-main` at `8cafb9c`

**Review mode:** Repository and local PGlite inspection only. No Supabase project was linked or queried; `doorstep-dev` records and migration history were not inspected. No production or remote database was touched.

**Phase 1 implementation update (2026-12-23):** The approved privacy changes are implemented locally on `feature/shop-contact-privacy`. Public shop views no longer expose contact columns; public catalog text is sanitized and validated; owner-only contact storage remains intact; shop contact links and visibility promises are removed. PGlite migration, privacy and security checks, typecheck and production build pass. Nothing has been applied to a remote database, pushed or deployed.

**Phase 2 release update (2026-12-23):** The approved catalog and seller-product controls are deployed to `https://doorsteptech.vercel.app` from main commit `0fa4a72`. The four catalog/privacy/product migrations are applied to production project `zqsbbghwyuunsflirzpo`. Catalogs use server-side 24-item paging, rating summaries, sale prices, available stock, grid/list layouts and filters. Owners can edit products, adjust base or variant stock subject to cart reservations, and archive/restore products without losing order history. PGlite tests, typecheck, production build and live route checks pass. The live storefront retains DoorStep's white surfaces and green accents; production browser checks at 320, 360, 390 and 430px found no horizontal overflow. Live Realtime and signed-in seller workflows were not manually exercised.

**Storefront navigation refinement (2026-12-23):** Removed the redundant green category strip from the shop header; category selection remains in the catalog filters and quick-filter chips.

## Summary

The shop directory links to `/shops/{uuid}`, where a shop-specific header, catalog filters and product grid are available. The redundant header category strip was removed; category filters and quick-filter chips remain. The supplied images are a layout reference, not a match for the current page. The earlier audit found no seller edit or stock controls; Phase 2 has since added product editing, stock management and safe archival.

**Phases 1 and 2 are deployed.** Keep existing private seller fields and historical data; product removal is archival, not a destructive delete.

The checkout is currently pay-on-delivery, without escrow or seller earnings. There is no buyer-to-shop chat implementation; those remain separate phases.

## 1. Contact exposure baseline and implementation

The findings below describe the state observed during the 2026-12-22 audit; Phase 1 follow-up is summarized above.

| Surface | Audit baseline | Follow-up |
| --- | --- | --- |
| Shop directory and search (`app/[section]/page.tsx`) | Queries `whatsapp` from `shop_storefront` and renders a `wa.me` link with the number on each shop card. | Remove contact columns from the query and contact link; retain shop name, location and approved public catalog fields. |
| Shop page header (`components/StorefrontHeader.tsx`) | Receives phone, WhatsApp and email; can render a `tel:` link, `mailto:` link, WhatsApp number/link and a Contact Store action. | Remove customer-facing contact controls and use in-app messaging after that phase exists. |
| Shop product cards/catalog (`components/StorefrontCatalog.tsx`) | Product cards and the “Need Help?” panel render WhatsApp contact links and numbers. | Remove these controls and avoid reintroducing contact details into cards or filters. |
| Public shop data | `shop_storefront` selects `phone`, `whatsapp` and `email` from `doorstep_private.shop_public_directory` in the later catalog migrations. The view is granted to `anon` and `authenticated`; therefore these fields are returned by the public Supabase view whenever populated. The directory table itself also has `SELECT` grants and an allow-all read policy, although the repository's `supabase/config.jsonc` exposes only `public` and `graphql_public` through the local Supabase API configuration. | Replace the public projection with a safe, explicit field list. Revoke unnecessary directory access while preserving the shop-listing view's safe public fields. Keep owner/admin access to private seller contacts. |
| Owner setup and shop writes (`components/ShopWizard.tsx`, `app/actions.ts`) | Sellers enter phone, WhatsApp and email; the form says WhatsApp is shown publicly. WhatsApp is required, the save action sets `show_whatsapp`, and `publish_shop` requires at least one contact method. | After approval, make contacts private-only, remove customer-visibility promises/toggles from use, and remove contact as a publication prerequisite. Preserve existing stored values and owner editing. |
| Product page/query (`app/[section]/[id]/page.tsx`) | Product metadata selects only shop name and first photo, but the page query also fetches the shop WhatsApp number even though the rendered product page does not use it. | Remove the unused contact field from the query. |
| User-provided text and previews | Product description, shop tagline/story and reviews are displayed or can feed Open Graph descriptions without contact-content checks. A seller can therefore enter a phone number, email or social/contact link in free text. The Open Graph queries do not select contact columns, but this content path is not tested or filtered. | Add server-side validation/moderation and output checks for free text before claiming previews/pages contain no contact details. No live records were scanned. |
| Transport contact reveal | Vehicle details call `contact_for` for signed-in users and render Call/WhatsApp when it returns a number. The function allows self/admin, free-launch mode, an unexpired pass, or a paid contact unlock; it is not tied to mutual agreement on a job and does not record a reveal event. | Keep this separate from shop chat. Align its authorization with the stated job/agreement rule and add an auditable reveal record before changing travel behavior. |
| Private owner views | `shop_owner_details` includes contact fields but is scoped to the owner/admin. Profile setup stores the user's WhatsApp number. These are seller/account paths, not public shop listings. | Retain private owner access; test that buyers and other shop owners cannot read those fields. |

`supabase/tests/rls_checks.sql` checks profile phone protection and `contact_for` behavior, but it does not assert that shop phone/WhatsApp/email are absent from `shop_storefront`, public HTML, JSON responses or Open Graph output.

## 2. Shop/catalog UI and seller controls

### Existing flow

- `/shop` shows four fixed category tiles, shop cards and new-arrival product tiles. A shop card opens `/shops/{uuid}`.
- The original shop page used a distinct storefront header with search, bag and category navigation, plus a category sidebar, category select, quick filters and a product grid.
- The original `components/StorefrontCatalog.tsx` supported query-string search, category/brand, availability and price filters, and newest/price/name sorts, but loaded up to 1,000 products without server paging or a total-result count.
- The grid uses custom CSS in `app/globals.css`, not Tailwind. A mock-data preview at desktop and 320, 360, 390 and 430px showed no horizontal overflow.
- The current product cards show photo, title, category, price and available-stock state; they also display actual rating summaries and compare-at prices when available. They do not fabricate purchased counts. Grid/list controls and server-paged results are implemented; the reference's Top Picks carousel and sold-count claim are not.
- Product pages have a photo gallery, title, price, shop link, description, add-to-bag/save/share controls and reviews. They do not have shop Follow/Message actions, a sticky buy bar, escrow explanation or a displayed rating summary.
- Shop rating and followed-state queries are made in `app/[section]/[id]/page.tsx`, but those values are not currently rendered or used there.

### Owner capabilities and inventory

- The owner can create a product, add/edit shop details, add/delete categories, pause/resume a shop and view recent shop orders.
- The original seller dashboard listed product title/status only and had no edit or stock adjustment control.
- The product table intentionally does not grant owners direct stock/status writes or hard deletes. `20261223040000_shop_product_management.sql` adds owner-checked RPCs and views instead; base and variant stock changes respect reserved cart inventory.
- `app/actions.ts` does attempt to delete a just-created product after a later create step fails, but ignores the returned delete error. With the latest grants, this cleanup path needs review; it may leave a draft row. Image cleanup is also best-effort.
- Product archival/restoration preserves order references and snapshots; archival is blocked while stock is reserved. Draft cleanup is limited to unused draft products.

## 3. Existing reusable backend and major gaps

### Reusable

- `place_order` creates an idempotent one-shop order from the buyer's cart, locks inventory and snapshots order-item details.
- `advance_order`, shipment receipt submission/review, and order audit events support the current ordered → packed → courier → arrived → received workflow.
- `payments` and service-role-only `fulfill_payment` exist for generic payment records and entitlements. Their existence is not an implemented shop escrow flow.
- Product photos, variants, reviews, shop ratings, follows, URL query filters and Realtime stock refresh remain available to the storefront.
- `Share` uses the native share sheet where available and a clipboard fallback.

### Not present or not connected

- Shop order action in `app/actions.ts` sets `pay_on_delivery`. No current PayChangu webhook/API route or verified shop-payment flow was found. `docs/database.md` also says provider webhooks are not included. Historical PayChangu tracking for the removed connected-marketplace feature was dropped by the wholesale cleanup migration.
- There is no escrow hold/release, commission snapshot, append-only commerce ledger, dispute, refund, payout-account or seller-earnings workflow for shop orders.
- No shop chat/conversation/message UI or corresponding shop-chat schema was found. `ride_messages` exists in a migration, but no app UI uses it; the seller dashboard explicitly says in-app messaging is not enabled.
- Shareable routes are UUID-based (`/shops/{id}`, `/products/{id}`), not `/s/{slug}` and `/p/{slug}`. Metadata uses shop/product text and the first image; no referral visit/attribution mechanism was found.
- Wholesale/connected-marketplace paths are retired and must remain hidden. Do not revive their former payment or stock code as a shortcut without approval.

## 4. Duplication, data and test observations

- Product presentation remains implemented separately by `ProductTile` in `components/UI.tsx` and `ProductCard` inside `components/StorefrontCatalog.tsx`.
- Category navigation remains available in the storefront sidebar; the duplicate quick-filter row and toolbar category selector have been removed.
- Public and owner shop projections are intentionally distinct, but the public directory currently duplicates contact fields. The public/private type overlay in `lib/supabase/database.ts` and transformed catalog types in `lib/storefront-types.ts` must be kept consistent with future schema changes.
- `money` is already centralized in `components/UI.tsx`. Keep using it rather than adding another MWK formatter.
- The local seed is synthetic and repeat-safe, with five test users, two shops, two categories and twelve products assigned fixed IDs. `node tests/pglite/validate.cjs` passed in this session, including migration application, seed repeat, storefront projection and RLS/security checks. This does not establish whether `doorstep-dev` has duplicate records.
- A persistent browser-device test suite was not identified. This session checked the mock-data storefront visually at desktop and 320, 360, 390 and 430px and verified grid/list switching and no horizontal overflow. Local SQL tests cover seller controls and paging, but not live Realtime, chat moderation, PayChangu, escrow or end-to-end seller account behavior.
- Live data de-duplication, duplicate media checks and the currently linked Supabase project remain **unverified**. No live query, data cleanup, reset or migration push was performed.

## 5. Phased plan

1. **Privacy and de-duplication:** local privacy implementation and PGlite coverage are complete. Remote migration history and live data remain uninspected. Inspect `doorstep-dev` read-only before proposing any data cleanup; do not clean records until a written list is approved.
2. **Catalog and seller tools:** deployed to production after approval. The production database migrations and Vercel release are complete. Server-paged catalog, responsive grid/list and filters, rating/price/stock display, owner product editing, reservation-aware stock changes and safe archive/restore have PGlite coverage.
3. **Shop chat and share:** add shop-scoped conversations, message authorization/moderation and approved share links/referrals. Reuse existing native-share behavior where suitable; do not expose contact details in generated text or metadata.
4. **Escrow, commission and earnings:** implement verified provider callbacks, idempotent held funds, order state transitions and ledger-backed fee/release logic; test in `doorstep-dev` only.
5. **Disputes and admin operations:** add freeze/review/refund/release actions, payout workflow, audit events and authorization tests.

For each approved phase, use an additive/reversible migration, regenerate types, validate against local tests and `doorstep-dev`, and provide a rollback note and 360px Preview screenshot. Do not push or reset any remote database without explicit approval and confirmed project identity.

## Historical repository notes (not revalidated in this audit)

Earlier versions of this file and `VERIFICATION.md` record a wholesale-cleanup migration applied to production and a production deployment. Those statements are repository history only; this read-only audit did not verify current production or development state. The tracked `20261223000000_remove_wholesale_warehouse.sql` contains destructive cleanup operations. Do not replay, reset or use it as a template for deleting dev data; inspect the target project's recorded migration history and obtain written approval before any cleanup.
