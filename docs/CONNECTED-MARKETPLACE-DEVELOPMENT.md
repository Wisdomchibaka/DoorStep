# Connected marketplace development

## Status

This branch contains a functional prototype of the approved wholesale-to-retail workflow. It is disabled by default. The SQL is in `supabase/drafts/20261219230439_connected_marketplace.sql` and is intentionally outside the automatic migration directory.

The shared `doorstep-dev` project was inspected read-only. No migration was applied to it. The production database, production deployment and Page E preview were unchanged. The draft requires independent access-control review before use in a shared environment. No security or role-based access review was performed in this work.

## What is implemented

- Shared SKU identities, supplier offers, packaging conversion, minimum quantities, tier prices and delivery fees.
- Wholesale purchases with stock reservations, payment outcome records, partial dispatch and receipt, damaged quantities and cancellation of undispatched stock.
- Receipt lots, independent retail prices, stock movements and availability projections for the existing Shop catalogue.
- Retail checkout with a final price comparison, reservation, FIFO cost allocation, fulfilment, inspected returns and cancellation.
- Paired financial entries for recorded payments, refunds, receipt costs, wholesale sales, retail sales, delivery charges and cost of goods.
- Shop stock, wholesale management, order tracking and financial report screens under `/marketplace`.
- Existing Page E files remain unchanged. Existing Shop and Warehouse screens link to the new workflow when enabled.

## Known limitations

- Payment outcomes are simulated in development. A real payment provider, payout reconciliation, fee schedule and platform earnings are not integrated. Refund clearing entries require settlement reconciliation.
- The prototype has no automatic migration of existing listings or opening balances. A maintainer must confirm SKU matches and opening quantities before importing existing stock.
- Wholesale offers are one SKU per offer. Product options can be represented as separate SKUs. A richer variant editor remains future work.
- Real concurrent database sessions, signed-in journeys, shared-environment regression checks and independent access-control review remain outstanding. The local PostgreSQL test uses a minimal business-schema fixture.
- Mixed legacy and managed items from the same shop must be checked out separately until the legacy migration path is completed.

## Local checks

From the repository directory, install the existing test dependency and run the checks.

```powershell
npm ci --prefix tests/pglite
node tests/pglite/connected-marketplace.cjs
npm run typecheck
node --test tests/brand.test.mjs tests/unit-pricing.test.mjs
npm run build
```

The isolated PostgreSQL test covers the cooking-oil example, tier selection, changed quotes, two suppliers, two shops, partial receipt, damage, payment failure, refunds, cancellation, inspected returns, delivery fees, promotions and stock projections.

## Development rollout

1. Have the database maintainer and an independent qualified reviewer review the draft and the existing Page D migration history. The draft requires the historical Page D `products.unit` column.
2. Resolve review findings and establish the approved development migration before applying anything to `doorstep-dev`. Production remains outside this rollout.
3. After the approved migration is present in development, enable `DOORSTEP_MARKETPLACE_ENABLED` for the development preview. Enable `DOORSTEP_MARKETPLACE_TEST_PAYMENTS` only for a development simulation.
4. Run signed-in supplier, shop-owner and customer journeys in development. Exercise true concurrent orders from separate database sessions and reconcile stock, lots and financial entries.
5. Validate existing Shop and Warehouse functionality and the isolated Page E preview. Prepare the release pull request after the outstanding checks pass.

## Draft pull request description

**Title** — Connect wholesale purchasing, stock receipts and retail sales

**Scope** — Introduces the marketplace business lifecycle, additive draft SQL, UI routes, checkout integration and isolated PostgreSQL acceptance tests.

**Verified locally** — Cooking-oil acceptance flow, pricing, partial receipts, returns, refunds, stock invariants, typecheck and build.

**Before release** — Independent database review, approved development migration, signed-in end-to-end testing, real concurrency testing and payment integration decisions remain open. Production must remain unchanged.
