# Phase 4B.5 validation results — 2026-10-16

## Import preview

118 images visually reviewed on six contact sheets, then checked against recorded hashes. Recursive primary-folder scan found no additional nested images. 114 distinct decoded contents; four exact-copy files. Six normalized duplicate-name groups (six excess filenames); a name match alone was not treated as proof of product equivalence.

108 provisional review entries: Coffee 39, Non-coffee 22, Pastries 40, Sandwiches 7; Pasta, Meals and Add-ons retained empty. These are NOT 108 owner-confirmed distinct sellable SKUs: nine groups with uncertain recipe/presentation differences remain split. 42 entries have specific identity/presentation questions. Every product remains owner-unapproved with PHP 1.00 local-only test pricing; no unverified options enabled.

File dispositions: 108 assigned primary photos, 5 alternate photos, 4 exact duplicates, 1 unresolved photo. All 118 files accounted for. All 114 optimized WebPs and original product/logo images passed preservation checks. `cookies and cream croffle.jpg` (P024) shows a drink: identity unresolved. Red Velvet Muffin P099 is a flagged filename-supported review entry despite the mismatched-looking photo. Banana/Walnut Muffin shares identical pixels under conflicting flavor names: one explicit **name-review placeholder**, not an assertion that two recipes are identical; owner must resolve before initialization. Meaningful presentation variants are not discarded because of branding or composition.

## Checks actually run

| Check | Result |
| --- | --- |
| New test-catalog checks | 12 passed; stable IDs, deterministic retries, all source assignments, prices, disabled options, file hashes and rejected apply mode |
| Prior preparation suite | 17 passed; WebP decode/dimensions/1 MiB cap; minimum recorded thumbnail PSNR 37.88 dB |
| Prior owner-approval validation | Passed; 96-row blank owner CSV and historical proposal preserved, official logo and eight-table plan unchanged |
| Eight-demo catalog mapping validation | Passed; legacy mapping preserved, not used as complete catalog |
| SQL/PGlite validation | All five migrations and existing security/workflow tests passed; serialized-writer limitation explicitly reported |
| Actual restricted-login tests | 33 passed; 0 failed; independent PostgreSQL connections, protected-table denial and privileged-role denial |
| Actual local Supabase integration | 46 passed; 0 failed; Auth/TOTP MFA, RLS, developer-only creation, Storage replacement, revoked/disabled staff denial, signed-upload creation denial, MIME/size limits, ownership and independent queue concurrency |
| Actual local guest HTTP tests | 30 passed; 0 failed; cookies/CSRF, pricing, idempotency, limits, ownership, revocation, reconnects, TLS cookies and safe failures |
| Browser regression + new preview tests | 66 passed; 0 failed; 4 intentionally skipped repeated image sweeps |
| Responsive screenshots | 375/390/768/1024/1440px; viewed screenshots, no horizontal overflow or Add-button overlap; original logo proportions retained |
| Full preserved-image HTTP sweep | 114 WebPs returned HTTP 200, WebP MIME and byte-identical hashes; no-store; ≤1 MiB |
| Preview security | Flag-off 404; foreign Host/Origin/cross-site denial; invalid image IDs 404; mutation 405; no filesystem paths in HTML; no guest API/external requests during preview browser test |
| Lint / TypeScript / isolated production build | Passed |
| Catalog-import absence | Read-only local SQL query confirmed 0 of the 108 proposed product IDs exist in the database |

One TypeScript-only test error was corrected before the successful build. Two historical preservation suites assumed `.DS_Store` still existed. This unrelated macOS metadata file was already absent; tests now explicitly report and tolerate only its absence. Missing/changed product images still fail. No reference file was restored, deleted or modified.

All real database suites used their existing disposable local fixtures, not catalog records. Cleanup passed; test accounts, objects and records removed; quota settings restored; historical queue counters deliberately retained, never reset. No hosted SQL or hosted API calls were used. No migrations or privileges changed. Local DB port exposure remains the previously documented hardening concern; not changed or restarted by this task.

## Files created

- `docs/local-test-catalog.json`
- `docs/local-test-catalog-review.md`
- `docs/local-test-menu-integration.md`
- `docs/local-test-menu-validation-results.md`
- `scripts/prepare-local-test-catalog.mjs`
- `scripts/test-local-test-catalog.mjs`
- `scripts/start-local-menu-preview.mjs`
- `scripts/serve-local-preview-tests.mjs`
- `src/lib/local-menu-preview.ts`
- `src/components/local-menu-preview.tsx`
- `src/app/local-menu-preview/page.tsx`
- `src/app/api/local-menu-preview/images/[image]/route.ts`
- `playwright.local-preview.config.ts`
- `tests/local-menu-preview.spec.ts`

Modified: `scripts/test-real-menu-preparation.mjs` and `scripts/test-menu-approval.mjs` only for explicit absent-metadata handling/reporting. Existing tests refreshed generated comparison PNGs and screenshot/build/type artifacts. Standard Next.js type references were regenerated after isolated backend tests. No existing customer/admin source, mock product data, credentials, original references or preserved WebPs changed.

## Ready for review, not import

Preview: `http://127.0.0.1:3001/local-menu-preview` after running `node scripts/start-local-menu-preview.mjs`. Launcher uses the isolated build and binds only loopback, with checkout backend disabled. No other development server was stopped.

Review the complete grouped list and source assignments, resolve identity flags, then give separate approval for the exact local catalog/table initialization and image uploads. A future persistent price-approval rule needs separate design/migration approval before real checkout integration. Current no-import, file-only preview is safe to review without changing database permissions. Admin editing is still mock-only; authenticated live-permission Storage replacement is validated below the UI but not wired to it. No signed-upload admin implementation was added.
