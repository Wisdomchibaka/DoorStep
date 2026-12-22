# DoorStep product audit

Snapshot date 20 December 2026. This audit records Step 1 of the final product brief. It is based on the current production branch, the separate preview/prototype branch, repository files, read-only migration history and shop inventory queries. No application, database or deployment changes were made for this audit.

## Decision gate

The owner approved Step 2. A first source-level performance pass is now on this branch. The final brief pauses wholesale and reselling. Page D work, existing warehouse listings and development data remain inventory to account for, not an approved direction to continue. Step 2 is not complete until measurable Preview results and development configuration are verified; see `PERFORMANCE.md` for the work and current limits.

## Repositories and environments

- This audit is on branch `codex/final-product-audit`, based on `origin/main` at `35dd66769002d443c20457780e6209fecc4f78ce`.
- Production's recorded migration history ends at `20261219144628_public_shop_whatsapp`, matching the eleven migration files on that baseline.
- A read-only inspection of `doorstep-dev` found fifteen recorded migrations. In addition to the eleven baseline migrations, it contains `wholesale_reselling`, `storefront_bulk_prices`, `connected_marketplace` at `20261220003149`, and `marketplace_settlement_and_views` at `20261220005541`. The last two development versions are absent from the current baseline repository. Do not reset the project or remove those records. Reconcile their exact source and history before any future migration.
- Development shop inventory currently includes three wholesale shops, `Demo Wholesale Malawi` with two products, `Dev Test Supplier A` with one product, and `Dev Test Supplier B` with no products. It also includes `Dev Test Retail Shop` with one product.
- Production currently includes the published wholesale shop `Doorstep Warehouse` with no products, plus the retail shops `Shekinah Glory Beauty Plug` and `Wisdom Computers`. Its three products belong to `Wisdom Computers`.
- GitHub PR #9 is open against `main`, is not a draft, is reported not mergeable, and is unmerged. Its reported head SHA is `327cdec0c947e17f49e9380c464d6cfa8257d8b5`. The local connected-marketplace branch is at `54295c20958a16260dc9afe792241c0735d4f537`, with additional local concurrency-test files not committed. A fetch could not resolve GitHub, so the PR and local branch need reconciliation before relying on the PR snapshot.
- PR #9's description claims that its migration and security changes were applied to `doorstep-dev`, that signed-in end-to-end and security tests passed, and that Preview has the marketplace and test-payment flags enabled. The migration history confirms additional development migrations exist. The PR description and the current connected account do not provide independent verification of those test claims or the Vercel Preview environment.
- The signed-in Vercel dashboard shows the `doorstep` project under the `Wisdomchibaka` Hobby account. Its Preview `NEXT_PUBLIC_SUPABASE_URL` is `https://agkahwnzpsspplklxicc.supabase.co`, matching the active healthy `doorstep-dev` Supabase project in `eu-north-1`. The production URL is stored in a separate Production-scoped variable. Vercel's connector API returned `Unknown tool` for project/deployment listing, so this was verified from the signed-in dashboard.
- The Preview-only `DOORSTEP_MARKETPLACE_ENABLED` variable was `true`, with a note saying it enabled the connected marketplace. It now has value `false`, matching the brief's paused state. Vercel confirmed the environment variable update and said a new deployment is needed for the change to take effect. The Preview-only test-payments flag and PayChangu secret remain unchanged; the secret value was not inspected.
- The `codex/final-product-audit` Preview deployment is READY. A read-only fetch confirmed the Warehouse link is absent from the homepage and `/shop`, `/warehouse` returns 404, and the wholesale demo products do not appear in the public catalogue. Server actions also reject wholesale shop creation, product publication and checkout while the flag is off. Existing database rows and migrations were preserved.
- `/shop` still returns `Could not load shops. Please try again.` although the page and retail catalogue response return HTTP 200. The `shop_storefront` read failure needs a database maintainer to validate the view and access behavior. No policy or database change was made. Keep PR #10 in draft until the Shop query works and is verified.
- Production was not modified.

## A. Why navigation and taps can feel slow

| Evidence | Likely effect | Step 2 follow-up |
| --- | --- | --- |
| `proxy.ts` matches nearly every application route and calls `auth.getClaims()` before returning. | Navigation pays a session-validation request on routes that do not all need user data. The actual time cost has not been measured. | Profile requests by route. Keep session refresh behavior correct, then reduce unnecessary work using evidence. |
| `components/Frame.tsx` calls `auth.getUser()` on every rendered page. For signed-in users it then fetches bag rows and product, photo and variant data before rendering. | Shared shell work can delay every page transition for signed-in users. | Measure each query and move optional bag detail behind a fast shell or parallel query path. |
| `app/[section]/page.tsx` awaits product catalog loading before awaiting the shop query. | Shop Home contains a sequential data waterfall. | Fetch independent shop and product data together and add query limits or pagination. |
| Product and shop pages issue several Supabase queries while building the server response. Some are grouped with `Promise.all`, while earlier lookup queries still need to complete first. | Time to first rendered content can be dominated by network round trips. | Profile query timing and return a shell or skeleton before secondary data arrives. |
| Most actions in `app/actions.ts` await a server call and redirect. The source search found no `useActionState`, `useOptimistic` or `useTransition` usage and no route `loading.tsx` files. | Forms and actions can appear idle while a request is pending. | Add immediate pressed, pending and rollback feedback. Add route loading UI and prefetch checks. |
| `components/UI.tsx`, the gallery and bag use regular `img` elements. `PhotoInput` defaults to 1600 pixels. | Images can consume extra bandwidth and cause layout movement, especially over slow 3G. Product uploads exceed the new 800-pixel target by default. | Compress all uploads client-side to the required 800-pixel maximum and under 150 KB. Add intrinsic image sizes, lazy loading and a preloaded lightbox. |
| No INP, tap-feedback, Lighthouse, query latency, cold-start or before/after results are recorded in `PERFORMANCE.md`. | No performance target can currently be confirmed. | Capture a repeatable mid-range Android / slow 3G baseline before changing behavior. |
| Vercel project and Supabase project regions were not visible through the current connected Vercel account. | Runtime-to-database distance and region mismatch remain unknown. | Verify Preview region and database region from the project settings. Do not move production. |

The source provides likely causes, not measured attribution. Step 2 should record a real baseline before claiming a speed fix.

## B. Roles and visibility

The final brief defines public, buyer, shop-owner, driver/rider, agent and admin visibility requirements, plus special receipt access and phone reveal rules. The repository includes role-sensitive tables, views, RPCs, storage and earlier RLS migrations. This audit does not independently validate those controls or the access claims in PR #9.

The feature gap is clear from the application workflow. In-app conversations do not exist, so private phone reveal tied to an active conversation cannot be completed. The existing order, job, receipt, review and staff interfaces need the exact role matrix from the brief verified by the database maintainer before they can be treated as compliant. The receipt-specific access log and 30-day cleanup behavior have not been demonstrated in the current app source.

Record all role and storage tests in `VERIFICATION.md` after an independent maintainer review. Required outcomes include the exact tests listed in section 17 of the final brief. Do not infer pass status from the PR #9 description.

## C. Feature-by-feature status

| Final brief area | Evidence in the current app | Remaining work after approval |
| --- | --- | --- |
| Sign-in and shell | Google OAuth UI, guest browsing, PWA support and the five-tab Shop, Travel, plus, Orders and Me navigation exist. | Verify the hosted Google configuration. Keep the current shell and style system. |
| Me modes and staff | Profile and shop screens exist. | Show only modes the account has. Staff capability must be granted through the reviewed admin flow. No self-grant path may be introduced. |
| Shop setup | `ShopWizard` has six steps and saves progress in local browser storage. It requires location, WhatsApp and categories for publication. | Make name plus one contact method sufficient. Add optional shop kinds, physical details, server-backed draft autosave, guidance, optional sections and seller workflow actions. |
| Categories | Shops store their own category records, but setup collects them as a comma-separated field. Shop Home also has a fixed global category list in `app/[section]/page.tsx`. Seller UI supports adding and deleting categories. | Replace the fixed list, support rename/reorder and safe delete/move behavior, show only populated shop chips, and derive optional cross-shop discover tags. |
| Products and photos | Product setup supports up to eight photos and options with independent prices and stock. The product form requires a numeric price. | Add optional price / Ask for price and active, hidden and sold-out behavior. Make product editing, duplication, reordering and quick post available. Set every upload to at most 800 pixels and under 150 KB. |
| Stock | Product and option stock exist. | Add in-stock, low-stock and sold-out labels, a shop-level exact-count visibility setting, and verify atomic reservation/deduction. |
| Reviews | Product review storage and display reads exist. Job reviews have a submit/reply flow. | Add verified-purchase product review submission, review photos, one reply per item, reports, admin moderation, aggregates and card summaries. |
| Sharing and install | Shop/product UUID routes have metadata and a share button. `Share` uses the device share sheet or copies a link. The install banner exists. | Add stable `/p/{slug}` and `/s/{slug}` links, WhatsApp-prefilled price and shop links, tested OG previews, and iOS install guidance. |
| Checkout | Global guest/signed-in bag, shop-grouped orders, basic pay-on-delivery checkout and existing order tracking exist. | Add delivery or pickup selection, campus pickup points, server-calculated per-checkout 7% fee, fee snapshots, three checkout steps, test-mode PayChangu and the new order states. |
| Travel listings | Vehicle and request flows, vehicle/parcel/cargo listings, and basic booking/job screens exist. | Replace fixed vehicle details and prices with flexible listings and billing class. Requests must contain no price and expire after seven days. Add the stated filters, availability and contact controls. |
| Negotiation and jobs | Requests can be accepted and jobs can be completed and reviewed. | Add responders, conversations, structured offers, accepted-price locking, chat history, unread counts, block/report and delivered job lifecycle. |
| Notifications and campus tools | A notifications table exists in the schema. | Add in-app notification UI, delivery rules, rider areas, approximate consent-based discovery, admin-editable campuses/pickup points and reminders. |
| Vehicle billing and admin | Existing app settings and payment records provide partial database groundwork. | Add plans, a shared 60-day trial, manual monthly payments, grace/expiry/restoration, admin configuration, reporting and onboarding tools. |
| Courier receipt service | Receipt upload, checker review and shipment event history are present. | Implement the approved-agent task flow and delivery proof. Receipt access logging, short-lived viewing and 30-day cleanup need maintainer verification and approved implementation. |
| Health and reliability | No protected health endpoint or deployment verification report was found in the current branch. | Add a non-secret health result, verify Preview environment variables, callback URLs, storage, migration state and logs. |
| Optional discovery | No approved wanted board or trending-search workflow is present. | Keep this last and apply the brief's three-user-per-campus privacy threshold if approved later. |

## D. Wholesale and other paused work

The production branch currently exposes the fixed `/warehouse` route and a Warehouse link on Shop Home. It can display wholesale shop type. Main does not contain the Page D reselling flow from PR #6, which was reverted in PR #8.

The development database does contain the two earlier Page D migrations and the two connected-marketplace migrations listed above. PR #9 is a separate, unmerged connected marketplace change. Its description says Preview has wholesale enabled. That is inconsistent with the final brief's default-off requirement and must be resolved before another Preview is considered representative.

Pause behind a false-by-default feature flag and hide from navigation, search, filters and shop creation:

- Wholesale shop type and shop filters.
- Doorstep Warehouse page and Shop Home link.
- Reselling, supplier acceptance and supplier order flows.
- Bulk price tiers and minimum order controls.
- Connected marketplace, stock receipt and wholesale purchase screens.
- Any Ask Doorstep inquiry or shop subscription affordance.
- Rider payouts, recurring vehicle billing and live GPS.

Preserve all existing data and migration history. Do not delete or reset development or production data. Confirm the fate of each existing wholesale shop and its listings before a later release. Current wholesale inventory is listed below.

| Environment | Wholesale shop | Status | Product count |
| --- | --- | --- | ---: |
| Production | Doorstep Warehouse | Published | 0 |
| doorstep-dev | Demo Wholesale Malawi | Published | 2 |
| doorstep-dev | Dev Test Supplier A | Published | 1 |
| doorstep-dev | Dev Test Supplier B | Published | 0 |

## E. Proposed phases

1. **Audit and profile** — Completed in this document.
2. **Speed and health** — In progress. The shop query waterfall, loading feedback and image layout stability received source-level improvements. Preview-to-development configuration is verified and the Preview marketplace flag is off. The actual Preview build is ready and wholesale is hidden with the feature flag off, but Shop loading still fails, so this phase is not ready. Baseline and post-change field/lab measurements and a protected health endpoint also remain outstanding.
3. **Shops** — Flexible setup, owner-defined categories, seller tools, product price and stock, reviews, sharing and installs.
4. **Checkout** — Delivery or pickup, 7% fee, PayChangu test mode and order status flow.
5. **Travel** — Flexible vehicle listings, no-price requests, chat, structured negotiation, job completion and ratings.
6. **Notifications and campus** — Rider alerts, nearby riders and campus/pickup-point administration.
7. **Vehicle billing and admin** — Plans, trials, manual renewal, reporting and onboarding.
8. **Courier receipt service** — Approved-worker tasks, private receipt access and retention lifecycle.
9. **Optional discovery** — Wanted board, rule-based recommendations and privacy-filtered trends.

Every approved phase gets its own small commit, Preview deployment connected to `doorstep-dev`, verification report and stop point. Production remains untouched until the owner approves.

## Audit limitations

- No production writes were made.
- `doorstep-dev` was queried read-only for migration history and shop names, types and product counts.
- Vercel Preview configuration could not be confirmed through the current connected account.
- PR #9 test statements are claims in its description, not results independently reproduced in this audit.
- RLS, permissions, storage isolation and auth enforcement require the database maintainer's independent review before implementation and release.
- No performance measurements were taken. The causes above are code-path findings to test in Step 2.

