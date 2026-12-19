# Doorstep

Doorstep is a Malawi marketplace and transport application built with Next.js and Supabase.

## Run locally

Use Node.js 20.9 or newer. Node.js 22 LTS is recommended.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` to your Supabase project URL and publishable key. Open http://localhost:3000. Never commit database passwords, personal access tokens or secret/service-role keys.

## Features

- Public shop catalog, search, vehicle listings and transport requests under `/travel` (`/move` redirects)
- Supabase Google OAuth, persistent cookie sessions and sign out
- Profile editing, saved products, shop follows, a global bag with guest-to-account cart merge, and pay-on-delivery checkout
- Shop, product, vehicle and request publishing with optional photo uploads
- Wholesale units, minimum quantities and bulk prices, with opt-in resale listings and linked supplier orders
- Booking, order timeline, courier receipt upload, checker review and shipment audit trail
- Doorstep Warehouse at `/warehouse`, with a separate catalog for Doorstep-managed wholesale products

The warehouse uses the usual shop dashboard. Its owner can add products from the warehouse shop page and manage orders there. Products appear in the warehouse catalog once published. The initial warehouse setup is in `supabase/seed_doorstep_warehouse.sql` and requires a single existing shop owner. It creates the shop and a general category without adding inventory.

## Wholesale and reselling

Create a wholesale shop and add a product with its unit, minimum order quantity and optional bulk prices. Enable reselling and set an optional minimum retail price. A retailer can open the product and choose **Resell this product**, set a price and quantity, and choose to hold stock or order from the supplier on request. Listings can be saved as drafts and published from the shop dashboard.

For an order on request, the supplier receives a linked wholesale order. The customer order cannot be packed until the supplier accepts. Rejection cancels the customer order and restores reserved quantities. Revoking resale permission pauses existing listings. Supplier names appear on resale pages only when the reseller selects that option.

Run the local functional check from the repository root after installing `tests/pglite` dependencies with `npm ci --prefix tests/pglite`.

```sh
node tests/pglite/wholesale.cjs
```

`supabase/seed_wholesale_dev.sql` adds an example wholesale shop and products to a development project. Keep this seed out of production.

Google sign-in requires the Google provider in Supabase Auth and the OAuth callback URL `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback` in Google Cloud. Set the Supabase Site URL to the production domain and allow localhost, production, and preview redirect URLs. The app uses Supabase session refresh cookies to retain sign-in across visits. Sessions can expire or be revoked by security settings. Clearing browser site data also removes the session.

## Supabase

The database migrations are in `supabase/migrations`. The configured hosted project must have these migrations applied. See [database notes](docs/database.md) for the schema and security contracts. Local seed data is synthetic and must not be pushed to production.

For a local database, use the Supabase CLI and Docker, then run `supabase start` and `supabase db reset`. Configure the app with the local URL and publishable key shown by the CLI. The reset command destroys the local database.

## Vercel

Import this GitHub repository into Vercel. Set the two public environment variables for each environment. In Supabase Auth, set the site URL and add the deployed `/auth/callback` URL to the allowed redirect URLs. Use a separate Supabase project for previews where possible.

## Verification

```sh
npm run typecheck
npm run build
```

Payment-provider webhooks, paid contact unlocks and mobile-money collection are not integrated. Checkout currently offers pay on delivery. Review the database policies and test real authentication, storage and order flows in staging before launch.
