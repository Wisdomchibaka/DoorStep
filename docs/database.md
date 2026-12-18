# Doorstep database

This package contains a Supabase PostgreSQL schema, local fixtures, security checks and a Vercel integration guide. It is a database starter for the Doorstep application. The Next.js application is in the repository root. Payment-provider webhooks are not included.

## Schema

| Tables | Purpose |
| --- | --- |
| profiles | Private account details and protected verification, admin and pass state. |
| shops, shop_staff, categories | Seller storefronts, delegated staff and ordered product categories. |
| products, product_photos, product_variants, promotions, product_reviews | Catalog, photos, separately priced stock, timed discounts and verified-purchase reviews. |
| follows, saved_items, cart_items | Private buyer preferences and shopping carts. |
| orders, order_items | One-shop checkout and immutable price/title snapshots. |
| shipments, shipment_events | Receipt review, approved fees and append-only audit history. |
| vehicles, listings, requests | Transport inventory, scheduled or standing offers and customer requests. |
| jobs, reviews | Bookings, customer-confirmed completion and one review per job. |
| payments, notifications, app_settings | Trusted payment ledger, user alerts and launch-mode settings. |
| public_profile_cards, driver_rating_stats | Read-only public projections maintained by triggers, used by security-invoker views. |

Accounts own shops and vehicles. Shops own products and orders. Orders have items and at most one shipment. Listings or requests create jobs, and completed jobs may have one review. Prices are integer MWK. Join tables use composite keys and the settings table has a singleton key.

## Local setup

Use the Supabase CLI and Docker for a full integration test. The migration files target a fresh Supabase project with PostgreSQL 15 or newer.

```sh
supabase start
supabase db reset
psql "$LOCAL_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_checks.sql
```

The reset command destroys the **local** database. The seed creates synthetic users with no usable passwords. It must never be included in a production push. The receipt image is a clearly marked synthetic fixture, not a real courier document. To upload it to local Storage, set `SUPABASE_URL` to the local HTTP URL and `SUPABASE_SERVICE_ROLE_KEY` to the local service-role key, then run `node scripts/seed-receipt.mjs`. The uploader rejects non-local hosts.

The pinned PGlite test harness offers a lightweight SQL check without Docker.

```sh
npm ci --prefix tests/pglite
node tests/pglite/validate.cjs
```

It simulates Auth and Storage schemas. It does not test the actual Supabase Auth service, Storage API, Realtime delivery or provider webhooks. Run the full local Supabase stack before launch.

## Vercel integration

1. The Next.js app uses pinned Supabase SSR clients for authenticated server actions and cookie refresh.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel for each environment. Keep any Supabase secret/service-role key and payment webhook secret in server-only environment variables. Never prefix them with `NEXT_PUBLIC_`.
3. Configure Supabase Auth site and redirect URLs for your production and preview domains. Use separate Supabase projects for staging and production.
4. Review migrations against staging first. Link the intended project with `supabase link --project-ref YOUR_PROJECT_REF`, inspect `supabase db push --dry-run`, then deploy with `supabase db push` only after approval. Do not use `--include-seed` in production.
5. Create payment rows on the trusted server using server-calculated prices. Verify provider webhook signatures, reference, amount, currency and payment ownership before invoking `fulfill_payment` with a server-only client. Never expose the service role to browsers. Payment provider integration remains to be implemented.
6. Test authentication, RLS, private receipt signed URLs, Realtime subscriptions and payment replay in staging. Run Supabase security/performance advisors and verify backups before production rollout.

## Application contracts

- Use `place_order(p_shop, p_address, p_method, p_key)` with a stable UUID per checkout attempt. Address JSON must include an `address` string. The function orders one shop at a time and clears only that shop’s cart items.
- Call `advance_order` for packing, arrival and buyer receipt. Upload a receipt under `USER_ID/file.png` in the private bucket before `submit_shipment`. Assign a checker with `assign_checker` and use `review_shipment` to approve or reject.
- Use `book_listing` or `accept_request` to create a job. The driver can call `start_job`; the customer calls `complete_job`, then `submit_review`. The driver may call `reply_review` once.
- Read `public_profiles`, `active_listings`, `product_catalog_prices` and `driver_rating_summary` for public views. Use `contact_for` for gated contact information. Treat a null result as unavailable or locked.
- Promotions apply the best active percentage discount without stacking. Checkout snapshots the discounted price. Buyers can call `submit_product_review` after receiving an item.
- A listing’s capacity is in seats for passenger vehicles and load units for cargo. A standing-rank booking frees capacity after completion. Scheduled bookings retain capacity for the trip.
- Read `pinned_until` when displaying a shop pin. The active listings view already filters expired pins. A trusted payment fulfillment grants weekly passes and time-limited pins.
- Grant initial admin status through a trusted database administration session. Users cannot promote themselves. Admin RPCs manage verification, launch mode and review moderation.

## Security and deployment boundaries

RLS protects application rows. Column grants prevent clients changing protected fields. Privileged functions validate caller identity and use a fixed empty search path. The public profile and rating views intentionally expose a limited projection; no phone is included. Storage policies restrict media writes to the user’s folder. Receipt reads are limited to the uploader, order parties, assigned checker and admins. Use short-lived signed URLs for private receipts.

The schema assumes a fresh application namespace. Review any pre-existing grants, Storage policies or publication settings before deployment because permissive policies combine with OR. Supabase advisors may flag intentionally exposed authenticated security-definer RPCs and multiple permissive policies. Review the RPC authorization checks and monitor policy performance with real workloads. Review real provider pricing, refunds, dispute handling, cancellation and retention rules before launch. Payment refunds and order cancellation/restocking are not automated in this starter. Do not mark payments paid from client input.

