# DoorStep

DoorStep is a Malawi retail shopping and transport application built with Next.js and Supabase.

## Run locally

Use Node.js 20.9 or newer. Node.js 22 LTS is recommended.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` to your Supabase project URL and publishable key. Open http://localhost:3000. Never commit database passwords, personal access tokens or secret/service-role keys.

## Features

- Public retail shop catalog, search, product options and seller pages
- Supabase Google OAuth, persistent cookie sessions and sign out
- Profile editing, saved products, shop follows, a global bag with guest-to-account cart merge, and pay-on-delivery checkout
- Shop, product, vehicle and request publishing with optional photo uploads
- Rides, parcel/cargo requests, booking, order timeline, courier receipt upload, checker review and delivery audit trail

Wholesale purchasing, reseller listings, connected inventory/accounting, and the warehouse-specific page and seed are retired.

Google sign-in requires the Google provider in Supabase Auth and the OAuth callback URL `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback` in Google Cloud. Set the Supabase Site URL to the production domain and allow localhost, production, and preview redirect URLs. The app uses Supabase session refresh cookies to retain sign-in between visits.

## Supabase

Database migrations are in `supabase/migrations`. Historical migrations are retained for upgrade ordering; the final cleanup migration removes the retired wholesale and warehouse schema. It has been applied to production. For another project, apply prerequisite migrations first, run the read-only [preflight query](./supabase/preflight_remove_wholesale_warehouse.sql), and review all counts. If linked media objects are present, remove them through the Supabase Storage API before applying the cleanup migration; direct SQL deletion from Storage is blocked.

For a local database, use the Supabase CLI and Docker, then run `supabase start` and `supabase db reset`. Configure the app with the local URL and publishable key shown by the CLI. The reset command destroys the local database.

## Vercel

Import this GitHub repository into Vercel. Set the two public environment variables for each environment. In Supabase Auth, set the site URL and add the deployed `/auth/callback` URL to the allowed redirect URLs. Use a separate Supabase project for previews where possible.

## Verification

```sh
node tests/pglite/validate.cjs
npm run typecheck
npm run build
```

Payment-provider webhooks, paid contact unlocks and mobile-money collection are not integrated. Checkout currently offers pay on delivery. Test real authentication, storage and order flows in a non-production environment before launch.
