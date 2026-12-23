# Retail and transport verification

## Automated

Run the complete local migration, seed and security checks:

```sh
node tests/pglite/validate.cjs
npm run typecheck
npm run build
```

The local database harness validates the ordered migrations, repeat application, demo seed, RLS checks, retail checkout idempotency, product/shop publication, user privacy, ride review eligibility, and delivery receipt approval.

## Manual checks

- Browse published shops and products anonymously.
- Add a product option to a guest basket, sign in, and verify basket merge.
- Complete pay-on-delivery checkout and verify seller order status transitions.
- Verify shop owners cannot access another shop's products or orders.
- Verify rides, parcels/cargo requests, vehicle bookings, and delivery workflows.

## Database cleanup gate

The cleanup migration is applied to production project `zqsbbghwyuunsflirzpo`. Preflight found one wholesale shop and zero associated products, orders, order items, resale copies, connected-marketplace records, or linked media objects. Post-migration verification found no retired columns or marketplace tables; two shops, one order, and its order item remain. The seven prerequisite migrations and cleanup migration are recorded remotely.

Local validation passes: `node tests/pglite/validate.cjs`, `npm run typecheck`, `npm run build`, focused brand tests, and `git diff --check`. The production deployment is Ready at `https://doorsteptech.vercel.app`.

Auth cookies are configured for persistent, auto-refreshed sessions with a 400-day maximum age and `Secure` in production. The signed-in account link is in the top header beside the basket; the bottom navigation no longer includes `Me`. Sign-in persistence across device restarts still requires a real-account manual check.

## Shop contact privacy (2026-12-23)

The approved Phase 1 changes were initially implemented on `feature/shop-contact-privacy` and validated locally. During that initial phase, no remote project was queried or changed. The privacy migration has since been applied to production as part of the combined shop release. Initial validation completed:

```sh
node tests/pglite/validate.cjs
npm run typecheck
npm run build
git diff --check
```

The PGlite suite applied the migration, repeated seed data, checked sanitized public projections, verified phone/email/social-link detection and ordinary product text, and ran existing shop/RLS/security checks.

## Shop catalog and seller tools (Phase 2)

Implemented locally. Validation completed:

```sh
node tests/pglite/validate.cjs
npm run typecheck
git diff --check
```

The PGlite suite covers the shop catalog paging/filter data and seller ownership, base/variant stock reservations, archive/restore, order-history retention and unused-draft cleanup. A production build passed in an isolated project copy with webpack (`npm run build -- --webpack`) to avoid touching the `.next` directory used by the existing development server.

A mock-data preview was checked at desktop and 320, 360, 390 and 430px; no horizontal overflow was found, and grid/list switching worked. The mock API did not provide Supabase Realtime, and no signed-in seller browser session was used.

## Production release

The four pending migrations were applied to Supabase project `zqsbbghwyuunsflirzpo`. PR [#11](https://github.com/Wisdomchibaka/DoorStep/pull/11) was merged to `main` as `0fa4a72`, and Vercel production deployment `doorstep-jlkv52t84-wisdomchibaka.vercel.app` is Ready and serves `https://doorsteptech.vercel.app`. Live shop and product routes render; the public shop header no longer exposes seller phone or WhatsApp contacts. The live catalog was checked at 320, 360, 390 and 430px with no horizontal overflow. A signed-in seller workflow and live Realtime stock updates still need a real-account manual check.
