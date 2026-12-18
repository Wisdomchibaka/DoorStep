# Doorstep product and database brief

Build Doorstep, a mobile-first marketplace and transport board for Malawi. Deliver a working Next.js App Router application in TypeScript and Tailwind, backed by Supabase Auth, PostgreSQL, Storage and Realtime, deployable on Vercel. Use MWK integer kwacha throughout. One account can buy, sell and drive.

## Experience

Use light mode only. Set the background to #FAFAF8, text to #0F172A, white cards with #E5E7EB borders, and primary buttons to #059669 with white text. Use frosted white top and bottom bars. Keep parcel badges amber #D97706 and cargo badges deep orange. Avoid purple and lavender UI accents. Use relevant photos for each label, with a neutral gray icon placeholder when no matching photo is available. Add a dark bottom gradient behind white category labels.

Reuse one bottom bar on every main screen with Shop, Move, +, Orders and Me. The center button opens a sheet for Add product, Open a shop, List a vehicle and Request a ride/parcel/cargo. Hide the bar only in checkout and full-screen forms. Open Search from the Shop search icon. Move contains only Vehicles and Requests. Language choices are English and Chichewa. Do not add Reports or Transport tabs. Preserve breadcrumbs, step indicators, order timelines and audit trails.

Shop shows parcel status chips such as “#4821 · In transit”, followed shops, photo categories and new arrivals. Search includes promotions, nearby shops, price comparisons and product filters. Shop pages show a cover, story, location, follow action and product grid. Product details show photos, variants, stock, seller and reviews. A bag drawer supports quantity changes and checkout. Checkout has Delivery, Payment and Review steps with separate delivery fees.

Sellers manage shops, categories, products, up to eight photos, variants and stock. Orders progress through Ordered, Packed, With courier, Arrived and Received. Sellers upload a printed courier receipt and enter courier, tracking number and fee. An authorized checker can correct, approve or reject it. Approval adds the fee and notifies the buyer. Display the audit trail and use “Checker Verification” and “Checker access only”.

Move supports kabaza motorcycles, cars including Probox, minibuses and 1-, 2- and 3-ton trucks. Listings are scheduled or standing at rank. Hide departed scheduled trips. Show driver verification, route, plate, price, rating and review count, with Call / WhatsApp and Share to WhatsApp Status actions. Requests cover kabaza rides, intercity lifts, parcels and cargo. Use visible text badges for each type. After a customer confirms a completed job, allow one rating with optional tags and comment, plus one driver reply. Separate motorbike and car/truck rating averages.

Me provides profile, shops, vehicles, requests, saved items, following, reviews and settings. Admins can verify users, moderate reviews and toggle free launch mode. Browsing is public. Contact details require authentication and an entitlement when free launch mode is off. Support contact unlocks, weekly passes and paid pins.

## Database and security

Generate ordered Supabase CLI migrations for types, tables, functions, indexes, RLS, Storage and views. Enable RLS on every application table. Grant public access only to public catalog data and safe projections. Keep phone numbers private behind an authenticated entitlement check. Protect admin, verification, payment and pass fields from client writes. Use fixed search paths and explicit grants for privileged functions. Index foreign keys, ownership checks and common filters. Use a trigram index for product search.

Use transactional RPCs for checkout, stock checks, order transitions, receipt review, booking and job completion. Snapshot order titles and prices. Lock inventory and booking capacity, and use an idempotency key for checkout. Only the customer may review a completed job. Store verified payment events and fulfill them idempotently through a server-only function. Verify payment-provider signatures and amounts before calling it.

Create public media buckets and a private receipts bucket. Restrict uploads to the caller’s folder and cap image size at 150,000 bytes. Publish only orders, shipments, listings and requests through Realtime. Supply local-only seed fixtures with two shops, twelve products, five transport listings and a sample receipt. Include authorization tests and a Vercel deployment guide.

## Delivery and acceptance

Provide the application, SQL migrations, local seed, environment variable example, API integration instructions and automated tests. Keep secrets on the server. Configure Supabase Auth redirect URLs for the deployed Vercel domain. Test cross-user isolation, privilege escalation, checkout concurrency, receipt approval, booking capacity, payment replay and review eligibility. Verify mobile navigation and offline behavior before launch. Do not deploy migrations to production without an explicit deployment decision.
