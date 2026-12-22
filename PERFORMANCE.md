# DoorStep performance verification

Snapshot: 20 December 2026  
Branch: `codex/final-product-audit`

## Measurement status

No production or Preview timings are recorded here. This workspace has no configured Lighthouse, WebPageTest or browser performance trace integration. The signed-in Vercel project confirms its Preview Supabase URL matches `doorstep-dev`. The branch Preview is ready, but its `/shop` response reports that it could not load shops, so route measurements are not representative yet. Recording numeric before/after timings without resolving that error would be misleading.

The measurements still required before declaring a performance target met are mobile cold and warm navigation timings, LCP, INP, CLS, route response timing, and Supabase query timing for `/shop`, `/search`, `/travel`, `/cart`, `/me`, `/shops/{id}` and `/products/{id}`. Capture them against the same Preview commit and `doorstep-dev` project on a mid-range Android profile with a repeatable slow 3G network profile. Record the browser, device profile, test date, build SHA, region and at least five runs per route.

## Changes in this phase

- The Shop and Search route now starts catalog and shop-storefront reads together. Previously, the shop-storefront read waited for the full catalog query chain.
- Dynamic section routes now render a lightweight, accessible loading skeleton while route content streams. Reduced-motion preferences disable its shimmer animation.
- Shared marketplace photos now include intrinsic dimensions and use lazy loading with asynchronous decoding to reduce layout movement and defer off-screen image work.

These changes remove a known sequential wait and add earlier route feedback. Their impact on measured Core Web Vitals has not yet been established.

## Remaining verification

- Add client-side image downscaling to 800 pixels for every upload path. Server upload validation already limits files to 150 KB, but that does not prove the source image was resized before upload.
- Capture and compare the Preview measurements listed above after the Preview-to-development Supabase environment is verified.
- Measure signed-in shell and bag query latency separately; this route-level loading boundary cannot show until uncached root layout work has completed.
- Add a protected health endpoint only after the database/auth maintainer approves its access behavior. It must return no credentials, connection strings, user data or internal exception details.
- The READY Preview deployment for this branch uses the verified development URL and the false-by-default marketplace flag. The homepage and `/shop` no longer show Warehouse; `/warehouse` returns 404; wholesale products and shop creation are filtered while the flag is false.
- `/shop` still shows `Could not load shops. Please try again.` Resolve that shop-storefront read error with the database maintainer, then verify all shop and product queries before capturing the measurements above.
- Verify Preview runtime region and capture the measurements above after the route error is fixed.

