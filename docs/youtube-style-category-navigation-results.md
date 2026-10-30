# Single-row category navigation — LOCAL results

Date: 20 October 2026 (Asia/Manila).

## Delivered

Replaced the Phase 5N wrapping/expandable navigation with one shared single-row horizontal strip on Customer Menu and Admin Product Management. View all / Show fewer and the expanded grid are gone. The existing database-backed section order and stable UUID selection are unchanged: All Products, Pasta, Cakes, Croissants / Sandwiches, Belgian Waffle, Pastries / Cookies, Egg Creme Series, Seasonal Drinks, Fruit Soda, Ice Blended, Non-Coffee, Iced Coffee, Hot Coffee, Signature Coffee, Meals, Croffles, Nachos.

Previous/Next occupy separate 44px columns, never cover clickable labels, and smoothly page to calculated category boundaries. At the start Previous is disabled; in the middle both work; at the end Next is disabled and Nachos is fully visible. Both controls disappear when all options fit. Rapid clicks accumulate a bounded destination rather than repeatedly restarting from the same intermediate position. Native horizontal swipe/scroll remains available with a hidden scrollbar; no wheel/touch event is cancelled.

ResizeObserver checks the strip, its viewport and intrinsic content; font readiness and option changes also update overflow. Selection survives paging and resizing. Selection/focus visibility uses immediate local scrolling, while explicit arrows animate. This avoids moving labels during the next click. Mouse-down native focus scrolling is suppressed for primary mouse clicks only; click then focuses with preventScroll and selects the exact stable ID. Keyboard and touch scrolling are not prevented. Keyboard-focus revelation is separate from pointer focus. Native CSS snap was replaced by explicit category-boundary paging to avoid competing automatic scroll adjustments.

Original cream, dark-green and maroon styling, fonts, logos, product photographs, customer toolbar/cart, product cards and all admin management permissions are unchanged. No API request was added to category selection; it continues filtering the already-loaded catalog. No package dependency was installed.

## Customer and admin browser checks

The real LOCAL Supabase-backed site was tested through the in-app browser, including the existing Developer/MFA session. No credentials were extracted or entered by automation.

| Viewport | Customer rows / overflow | Admin rows / overflow | Selected Nachos retained and visible | Minimum category target |
| --- | --- | --- | --- | --- |
| 320px | 1 / none | 1 / none | Pass | 44px |
| 375px | 1 / none | 1 / none | Pass | 44px |
| 390px | 1 / none | 1 / none | Pass | 44px |
| 768px | 1 / none | 1 / none | Pass | 44px |
| 1024px | 1 / none | 1 / none | Pass | 44px |
| 1280px | 1 / none | 1 / none | Pass | 44px |
| 1440px | 1 / none | 1 / none | Pass | 44px |

All 16 filter counts matched on both surfaces (**32 checks**): Pasta 4; Cakes 3; Croissants / Sandwiches 6; Belgian Waffle 6; Pastries / Cookies 19; Egg Creme Series 2; Seasonal Drinks 2; Fruit Soda 7; Ice Blended 8; Non-Coffee 5; Iced Coffee 13; Hot Coffee 11; Signature Coffee 2; Meals 13; Croffles 10; Nachos 1. These total the existing 112 published products, not a new catalog import. All Products retains the existing admin pagination.

Additional results:

- Visible arrow mouse clicks work at the beginning, middle and end, including bounded rapid repeated clicks. Next disables at the exact endpoint; Previous after selecting Nachos does not change the selection.
- Home/End and Left/Right move focus; Enter selects; Tab remains native. Focus indicators remain visible inside the clipped viewport. Keyboard navigation reveals each focused category before selection.
- Final regression checks navigated to visible controls before clicking. Direct attempts to automate clicks on wholly offscreen labels were not counted as successful human interactions.
- Admin Iced Coffee + search Latte returned seven products. Clearing search restores that category. Product Edit opened and focused; switching categories retained its editor contents; Cancel closed it without saving.
- Existing availability, archive/restore, image upload, price approval, Developer controls and Owner/Admin restrictions were not changed. No product-edit/archive/upload request was submitted during this task.
- Customer Cart still showed its original two items. The unscanned menu retained Table — and its QR-required ordering restriction. No table QR or cart data was replaced for screenshots.
- Current photographs loaded in the checked customer categories. Partially offscreen *unselected* neighbors may appear at the edges, as expected in a scroll strip; selected/focused labels are revealed fully. Arrows never overlap the label viewport.

## Isolated dynamic-component checks

A separate loopback-only fixture imports the actual shared React component and current CSS. It has no environment credentials, API calls, Auth or database access. Tested:

1. Three fitting categories hide both arrows and remain one row.
2. Changing to many options displays arrows.
3. Appending a new category produces 20 options without changing component code.
4. End/Enter selects the new category, reveals it fully and disables Next at the end.
5. Renaming the selected category preserves its stable identifier.
6. Shrinking back to three options removes unnecessary arrows.
7. A 200% CSS layout-zoom rehearsal retains one row, no page overflow, correct arrow endpoints and full selected-label visibility. Alignment accounts for scaled DOM coordinates.

The fixture service was stopped after testing. Replay locally with `node scripts/start-section-navigation-fixture.mjs` and open http://127.0.0.1:3014/. Generated code stays under Git-ignored tmp/ and is not a Next.js application route.

## Accessibility and testing limitations

Arrow names/tooltips, aria-controls, aria-pressed, native buttons and inset focus outlines are present. Reduced-motion preference is checked when paging, selecting instant rather than smooth scrolling; this branch was reviewed in source, not forced through an OS setting change. Vertical page scrolling is not captured by category key handling or pointer/wheel prevention.

Physical-device touch and browser-native zoom were not exposed by the available browser controls. Ctrl-plus did not change the in-app browser's zoom metrics. The 200% CSS layout test is therefore a reflow rehearsal, **not** a claim that native browser zoom or physical touch has been certified. Manual phone/tablet swipe and tap, plus a normal browser at 125–200% zoom, remain recommended.

The legacy Playwright files assume the original eight-product mock menu and old category names; those are not the current live-catalog fixture. Relevant browser validation here used the actual LOCAL customer/admin pages and the isolated dynamic fixture; no old mock tests were misreported as live-ordering coverage. No new checkout order was submitted because this task prohibits data changes.

## Build and preservation

Final `npm.cmd run lint`, `npm.cmd run typecheck` and `npm.cmd run build`: **passed**. An initial fixture-build lint issue was corrected: generated bundles use a non-source extension in tmp/, and the fixture loader uses dynamic import. Final checks are clean.

Reused the existing read-only preservation verifier: **18 protected tables match the verified backup**, including 143 products, 143 image records, original three orders, eight tables, sizes/options, historical order snapshots, queue counters, roles, MFA factors, local manifests and Storage metadata. Original photos/logos were not touched. Migration 011 remains applied but was not reapplied. No database migration, catalog import, product mutation, account/MFA change, hosted access, deployment, credential edit or Git write occurred.

The existing customer API derives section metadata from its authorized published catalog. The new strip supports any returned section automatically. Brand-new empty sections remain admin-visible only until the separately documented customer metadata-read policy is approved; this UI task did not change that permission boundary or invent a second category source.

## Exact source/report files changed

1. `src/components/section-navigation.tsx` — shared single-row arrows, measurements, stable selection, keyboard/focus behavior and reduced motion.
2. `src/app/globals.css` — single-row viewport, hidden scrollbar, separate 44px arrows, non-wrapping labels and focus styling.
3. `tests-local/section-navigation-fixture.tsx` — isolated few/many/dynamic/rename/zoom UI fixture.
4. `tests-local/navigation-ts-loader.cjs` — fixture-only TypeScript loader.
5. `scripts/start-section-navigation-fixture.mjs` — local fixture compiler/server using the already-installed Next.js webpack tooling.
6. `docs/youtube-style-category-navigation-results.md` — this report.

No admin server, menu filtering, database security, credentials, package manifest or reference file was changed.

## Working URLs and next action

- Customer: http://127.0.0.1:3002/menu
- Admin: http://127.0.0.1:3002/admin/products

The final built application remains running on loopback port 3002 using the existing LOCAL launcher. Refresh an old tab to load the new assets. Review arrow navigation on a physical phone and a regular browser with zoom; no deployment is authorized.
