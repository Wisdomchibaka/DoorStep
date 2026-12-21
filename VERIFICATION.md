# Stage D verification checklist

## Automated cooking-oil journey

- Wholesale carton: MWK 100,000 for 20 base units.
- Purchase: 2 cartons -> 40 base units.
- Receive: 40 units on hand in the retail shop.
- Retail listing: MWK 6,000 per base unit.
- Retail sale: 2 units.
- Remaining stock: 38 units.
- Cost of received stock: MWK 200,000 for 40 units = MWK 5,000 per unit.
- Sale revenue: MWK 12,000; sale cost: MWK 10,000.
- Unit margin: MWK 1,000 per unit; two-unit sale margin: MWK 2,000.
- PGlite currently verifies the shared identity, receipt, sale, cost, and visibility cases listed below.

## Automated cases

- [x] Run `node tests/pglite/wholesale.cjs`.
- [ ] Run `node tests/pglite/connected-marketplace.cjs`.
- [ ] Run `node tests/pglite/validate.cjs`.
- [x] Run `npm run typecheck`.
- [ ] Run `npm run build`.
- [x] `git diff --check`.

Expected database cases:

- [x] Two-carton receive adds exactly 40 units.
- [x] Sale of 2 leaves exactly 38 units.
- [x] Lot FIFO/COGS is MWK 10,000 for the two-unit sale.
- [x] One canonical Product ID is reused by multiple supplier offers and retail listings.
- [x] Two retail shops can have independent listings for the same Product ID.
- [x] Retail-shop owners can read offers/availability; non-retail users cannot.
- [ ] Repeated purchase, dispatch, receive and payment keys are idempotent.
- [ ] Insufficient stock, mismatched expected price and over-receipt are rejected.
- [ ] Partial dispatch/cancel/receipt cannot exceed purchased or shipped units.
- [ ] Concurrent stock reservations cannot oversell.
- [ ] Private stock, costs, lots and journal entries are visible only to the owning shop team/admin.
- [ ] Wholesale offers and tiers are visible only to signed-in published retail-shop owners and admins.
- [ ] Anonymous users and non-retail signed-in users cannot read active wholesale offers.
- [ ] Public shop directory includes both published retail and wholesale shops with badges.
- [ ] Listing photos remain capped at eight.
- [ ] Options remain priced and stocked independently.
- [ ] Google-only sign-in behavior is unchanged.
- [ ] Mock payments only; no live payment-provider call is made.

## Manual checklist (not claimable until actually performed)

- [ ] Open `/shop` and verify All/Retail/Wholesale filters include published shops.
- [ ] Open a published wholesale shop and retail shop detail page; each shows the correct badge.
- [ ] Sign in with Google only, open `/marketplace`, and confirm it is unavailable to a user with no retail shop.
- [ ] Create a wholesale offer in a published wholesale shop.
- [ ] Purchase two cartons and receive 40 units in a published retail shop.
- [ ] Publish a retail listing at MWK 6,000 and verify the public listing uses the shared product identity.
- [ ] Add two units to bag and complete mock payment-on-delivery checkout.
- [ ] Fulfil the sale and verify stock becomes 38.
- [ ] Verify private stock/cost screens are inaccessible to another shop owner.
- [ ] Verify anonymous and non-retail signed-in users cannot see wholesale prices.
- [ ] Verify no PayChangu or external payment request occurs.

The checked automated cases above passed in the local PGlite harness on 2026-12-20. Variant-level managed inventory and the unchecked automated/manual cases remain incomplete; these checks do not establish Preview or remote-database readiness.

## Environment and rollout limitation

No `.env.local`, Supabase CLI, linked doorstep-dev project, or verified remote connection is available in this checkout. Do not connect, migrate, reset or inspect any remote database or Vercel environment. The PGlite migration and business tests are local only. No Preview journey is claimed.
