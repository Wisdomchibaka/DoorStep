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

The approved Phase 1 changes are local-only on `feature/shop-contact-privacy`. Validation completed:

```sh
node tests/pglite/validate.cjs
npm run typecheck
npm run build
git diff --check
```

The PGlite suite applies the new migration, repeats seed data, checks sanitized public projections, verifies phone/email/social-link detection and ordinary product text, and runs existing shop/RLS/security checks. No remote project was queried or changed; these changes have not been pushed or deployed.

## Shop catalog and seller tools (Phase 2)

Implemented locally. Validation completed:

```sh
node tests/pglite/validate.cjs
npm run typecheck
git diff --check
```

The PGlite suite covers the shop catalog paging/filter data and seller ownership, base/variant stock reservations, archive/restore, order-history retention and unused-draft cleanup. A production build passed in an isolated project copy with webpack (`npm run build -- --webpack`) to avoid touching the `.next` directory used by the existing development server.

A mock-data production preview was checked at desktop and 320, 360, 390 and 430px; no horizontal overflow was found, and grid/list switching worked. The mock API does not provide Supabase Realtime, and no signed-in seller browser session was used. No remote Supabase database was accessed or changed; the migration has not been applied remotely, and changes have not been pushed or deployed.
