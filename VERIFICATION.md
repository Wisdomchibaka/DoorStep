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

Local validation passes: `node tests/pglite/validate.cjs`, `npm run typecheck`, `npm run build`, focused brand tests, and `git diff --check`. Production deployment `6XBV8MjnvcHRUXvthZ3UrrsTwT1B` is Ready at `https://doorsteptech.vercel.app`. Live checks confirmed `/`, `/shop`, and `/travel` render without wholesale UI and `/warehouse` and `/marketplace` no longer render their retired content.

Auth cookies are configured for persistent, auto-refreshed sessions with a 400-day maximum age and `Secure` in production. The signed-in account link is in the top header beside the basket; the bottom navigation no longer includes `Me`. Sign-in persistence across device restarts still requires a real-account manual check.
