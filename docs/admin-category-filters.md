# Admin Product Management category filters

## Behavior

Tabs appear directly below Search products, in this order: All, Coffee, Non-coffee, Pastries, Sandwiches, Pasta, Meals, Add-ons. The fixed display order comes from the existing seven-category UI vocabulary; each selection resolves to the actual database category ID returned by the authenticated Admin catalog API. Products are never classified from names, photos or filenames. All includes every category, including any future uncategorized-in-tabs category.

Search is case-insensitive, trims surrounding whitespace and operates within the selected category. Clearing it restores that category's list. Category, search and archived-view changes reset the existing 24-row pagination; Show more products still exposes the remaining applicable products. Refresh products retains the selected category and current search. The existing Show archived products behavior remains an archived-only view when enabled, filtered by the same category and search.

An empty category displays exactly `No products in this category.` No matches within a nonempty category display `No products match your search.` Empty tabs do not invent products or expose product creation controls.

The editor is mounted independently of the filtered card list. Category/search/Refresh products changes do not unmount, re-key or replace the draft, so unsaved edits are retained without a discard prompt. Edit still uses the existing focus/scroll behavior and atomic save RPC. A product can remain open in the editor while its card is outside the selected filter; filters never change its saved category.

## Responsive design and permissions

The new component uses existing admin button typography and sizing on a cream strip, with dark-green selected buttons. Buttons expose `aria-pressed` and native keyboard operation. On mobile the buttons remain on one horizontally scrollable row with hidden scrollbar; selecting a category brings it fully into the strip without scrolling the whole page. At 768px and above the row can wrap. Styles are scoped to the new admin class and do not affect customer navigation.

No API, database migration, RLS policy, credential, Auth account provisioning mechanism, price-approval behavior, photo or logo is changed by the feature. The existing authenticated catalog already provides the required category IDs. Staff permissions, MFA, signed-upload restrictions and atomic product saving remain unchanged.

## Verification

`playwright.local-admin-categories.config.ts` runs `tests-local/category-filters.admin.ts` at 375px, 768px and 1440px. The test uses disposable LOCAL Auth/MFA staff, compares each displayed product ID with database category assignments, checks scoped Latte search and empty states, preserves an unsaved editor through category changes/refresh, saves a temporary description, verifies customer catalog reflection, and tests availability/archive/restore inside filters. Exact original description/availability/archive values are restored; prices and images are never changed by the filter test. Baseline attachments contain only product data, not credentials. Fixture accounts are removed.

Use fresh local server instances per viewport when running the exhaustive filter walks: automated image/catalog requests can accumulate against existing ingress protections. No rate limit is relaxed for testing. The existing comprehensive editor regression covers price/option editing, full-set confirmation, image replacement, concurrency and revocation. Customer-ordering regressions cover the unchanged customer flow.

An initial test cleanup statement had a missing space; the exact baseline was recovered from that failed statement and restored without guessing data. Cleanup now retains a baseline attachment and removes the disposable account even if product restoration fails. A combined viewport run also had a save failure; isolated viewport results are recorded separately rather than treating that aggregate run as passing.

### Final results, 2026-10-17

- Category/filter management tests passed independently at 375px, 768px and 1440px (3/3). Screenshots inspected at all three widths. Mobile keyboard navigation, hidden scrollbar, single-row buttons and fully visible selected Add-ons were verified; tablet wrapping and page overflow checks passed.
- Existing comprehensive atomic editor regression passed (1/1), including prices/options, explicit price confirmation, image replacement, archive/restore, conflicts, MFA/revocation, historical prices and customer/Admin order details.
- Existing real customer-ordering regressions passed: 8 mobile, 8 tablet, 9 desktop (25 passed). Two intentional skips avoid repeating the exhaustive 61-drink page walk on smaller screens.
- Lint, typecheck, production build and built-artifact credential/local-capability boundary audit passed.
- Final local audit: 108 catalog products, zero temporary category descriptions, zero disposable filter/editor accounts. Historical queue counters retained. No migration, credential change, hosted operation, deployment or Git write occurred.
- Updated LOCAL site is running at `http://127.0.0.1:3002/admin/products`.

## Files

- `src/components/admin/category-filters.tsx` — reusable controlled category navigation.
- `src/components/admin/live-admin.tsx` — database-ID category filtering composed with search/archive/pagination; empty states.
- `src/app/admin/admin.css` — scoped responsive category strip styles.
- `tests-local/category-filters.admin.ts` — real LOCAL Auth/MFA category and product-management browser checks.
- `playwright.local-admin-categories.config.ts` — three responsive viewports, no authentication screenshots/traces/video.
- This report; generated screenshots/test reports remain local artifacts.
