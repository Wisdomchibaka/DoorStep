# Design notes

- The Google-only auth screen reuses the current auth page structure, CSS classes, colours, and typography. A Terms page is not present in this repository; the consent line currently links to Privacy only. Add the approved Terms destination before claiming full consent-link parity.
- The finish-profile screen uses the existing auth layout and form controls. Compare against the deployed auth screen when a preview is available before proceeding to another page.
- Page B reuses the existing shell, card and overlay styles. `/travel` replaces the visible Move label and `/move` redirects while retaining its selected tab. The bag uses the established overlay and button styles. A live screenshot comparison is still pending; do not treat this note as visual approval.
- The approved colorful tab/category image assets are not present in the repository. The navigation still uses the existing text symbols until the live/reference icon style can be matched with a licensed image set.
