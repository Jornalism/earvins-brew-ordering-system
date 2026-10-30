# Phase 4B.5 local preview — no import performed

## Scope and launch

Run `node scripts/start-local-menu-preview.mjs` from the website project, then visit `http://127.0.0.1:3001/local-menu-preview`. The launcher uses the validated isolated production build, binds loopback and disables the guest backend. To regenerate that build in PowerShell, run `$env:EARVINS_GUEST_TEST_DIST='1'; npm.cmd run build; Remove-Item Env:EARVINS_GUEST_TEST_DIST` (no environment file edits). Do not expose this development server through a tunnel or reverse proxy. Existing `/menu`, cart, checkout and admin remain mock-based and unchanged. The header logo links to the existing mock menu, not a real checkout.

The new page reuses the original header, original logo, fonts, seven-category navigation and compact menu rows. It reads a local JSON manifest, not Supabase. Buttons are disabled; there is no Add-to-Cart or submission handler. Images are served through a flag-gated, allowlisted, read-only local route; absolute source paths are not serialized to the browser. Original images and branding are untouched. Image-fit is `contain` to avoid cropping composition or branding.

Preview routes return 404 unless the server-only `EARVINS_MENU_PREVIEW=1` opt-in and a loopback Host are present. Requests with foreign Origin or cross-site metadata are denied. This is a local-development guard, NOT internet-facing authentication. Do not enable it on a deployment. No production deployment was performed.

## Import preview and idempotency

See `local-test-catalog.json` and `local-test-catalog-review.md`: 108 explicitly provisional entries, 7 categories, PHP 1.00 per entry. Four clearly equivalent alternate-photo groups are merged; uncertain presentation/recipe groups stay separately flagged. Counts may fall after owner identity confirmation. There is no claim that all 108 are distinct official sellable SKUs.

The original 96-record owner proposal and blank owner-approval CSV remain intact as historical review inputs. The new manifest is a separate development proposal. Source filenames and visual evidence support proposed names; sizes, sweetness, descriptions and availability are not invented. Every unverified option is disabled. Source price observations remain historical evidence, not approved current prices.

`node scripts/prepare-local-test-catalog.mjs` is an idempotent **file generator**, not a database importer. Existing 96 product IDs remain stable, new IDs are deterministic. It refuses command arguments including `--apply`. It checks all 118 source hashes and preserved WebPs first; new/changed source files require fresh review. Do not run old candidate generators over the new manifest.

A future separately authorized local initializer must preflight local target and schema; load manifest; reject duplicate IDs/slugs/image assignments; compare complete existing records and hash/owner-approval metadata; no-op exact matches; refuse conflicting records rather than overwrite; use transactions and a recorded manifest digest for retries. Image uploads need independent exact-path/hash checks and live MFA authorization. No image upload/import script is enabled here. Eight tables remain configurable in `local-test-table-plan.json`; only database defaults may generate QR identifiers, preserving existing identifiers on retries. No table records or final printable QRs created.

## Production checkout guard — decision required

Today placeholder entries cannot enter real checkout: they exist only in a file-only non-orderable preview and have NOT been inserted into the database. Existing frontend mock flow is untouched. Manifest `ownerApproved=false` / `productionCheckoutAllowed=false` are explicit preparation metadata, **not a substitute for database/server authorization**.

The current database product schema does not persist owner-price approval. Before connecting any catalog (especially these test-price rows) to real checkout, approve a schema/server change that stores approval state, rejects unapproved products in protected order creation, invalidates approval when a price changes, and separately enforces local/test provenance. Do not infer approval from price not equaling PHP 1; a legitimate approved product might also cost PHP 1. No new migration or privilege was applied here. Do not import this JSON into hosted Supabase or enable real ordering.

## Admin readiness

Existing admin view/search, edit name/description/category/base price/options, Available/Sold Out, archive/restore and image preview work through browser localStorage only. No Add Product or permanent-delete controls exist. Current image replacement uses FileReader/data URLs in mock storage; **it does not perform authenticated Storage uploads yet**. This distinction must not be described as a completed backend integration.

Existing local database policies enforce developer-only product creation, prohibit café-admin insert/permanent-delete, and require live staff-role plus verified MFA checks for image writes. Migration 005 blocks new signed-upload delegation. Future database-backed admin must use ordinary authenticated uploads/replacements with these live checks, never signed-upload URLs or browser service-role keys. Previously issued signed URLs may persist until documented expiry; do not claim immediate revocation. The existing integration suite must pass again before backend integration approval. No admin backend wiring was added.

## Review / approval checklist

- Review 108 proposed entries and 42 specific identity/presentation flags in the duplicate report.
- Identify the drink pictured in P024 (misnamed Cookies and Cream Croffle). It is not discarded or assigned to an invented product.
- Confirm banana/walnut muffin naming conflict and P099 Red Velvet Muffin/photo mismatch.
- Decide separate SKUs versus alternate photos/options for the nine preserved presentation-review groups.
- Approve the exact **local-only** records, images and eight-table initialization separately before any insert/upload.
- Approve a persistent price-approval gate before any real checkout integration. Current preview needs no new database permissions.
- Owner approval of official names, recipes/options, prices, availability and image assignments remains required for production.

No hosted connections, credential changes, Git writes, migrations, catalog initialization, eight-table initialization, catalog-image uploads or UI redesign were performed. Existing regression suites used disposable LOCAL database/Storage fixtures and removed them afterward; historical queue counters were retained.
