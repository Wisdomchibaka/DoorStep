# DoorStep implementation status

## Current app scope

DoorStep currently retains retail shop discovery, product listings and options, customer baskets and orders, reviews, rides, parcel/cargo requests, and delivery fulfilment. Wholesale purchasing, reseller listings, connected inventory/accounting, and the warehouse-specific route and seed have been removed from the application code.

## Database cleanup status

Historical migrations remain in the repository so existing environments can upgrade in order. The cleanup migration removes the retired schema, wholesale shop records, resale-copy products, supplier orders, connected-marketplace tables, and their payment/inventory history. It checks for linked media objects and stops if any remain; Supabase Storage objects must be removed through the Storage API, not direct SQL.

The cleanup migration has been applied to production project `zqsbbghwyuunsflirzpo`. Preflight found one wholesale shop and zero associated products, orders, order items, resale copies, connected-marketplace records, or linked media objects. Post-migration checks confirmed the retired tables and columns are gone; two shops, one order, and its order item remain. Retail orders, profiles, rides, and fulfilment data are retained. For any future project, apply prerequisite migrations, run `supabase/preflight_remove_wholesale_warehouse.sql`, and remove any linked Storage objects through the Storage API before applying the cleanup migration.

## Validation and deployment

`node tests/pglite/validate.cjs`, `npm run typecheck`, `npm run build`, focused brand tests, and `git diff --check` pass. Production deployment `6XBV8MjnvcHRUXvthZ3UrrsTwT1B` is Ready and aliased to `https://doorsteptech.vercel.app`. Live checks confirmed the homepage, shop, and travel pages render without wholesale UI; the retired warehouse and marketplace pages no longer render that content.

## Local configuration

Use `.env.example` for the public Supabase URL and publishable key. Keep real credentials in ignored local configuration or the appropriate Vercel environment; never commit secrets.
