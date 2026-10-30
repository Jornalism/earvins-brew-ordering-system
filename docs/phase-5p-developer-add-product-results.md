# Phase 5P — Developer Add Product: LOCAL results

Verified 20 October 2026. Website: http://127.0.0.1:3002/admin/products

## Implementation

Migration `20261020001200_developer_product_drafts.sql` was rehearsed, applied LOCAL only and retested. SHA-256: `2dee35942b6b099b325619f858b6d1fc680bd60a5bafa1bfc171eff613ecafe1`.

- New products are forced to draft, unavailable and production-price unapproved. Existing 143 products retain their previous data and versions. Publication-state transitions are blocked: this phase provides no publication operation.
- Developer/AAL2 creation validates live role, ban and deletion status. Details, category/section, server-generated IDs, options, receipt and audit event commit atomically through existing RLS-authorized creation paths. No unrestricted new table INSERT/DELETE or administrative role grants were added.
- Restrictive RLS hides draft products, options and image metadata from Owner/Admin and anonymous clients. Existing published-product Owner editing remains permitted. Creator-bound receipt recovery requires current Developer/MFA authorization; private receipt/audit tables have no browser write grants. Helpers use safe search paths and cannot manage roles or publish/register products.
- Same request ID/payload returns the original product; changed payload conflicts. Normalized identity locks reject duplicates. Failed transactions roll back receipts and rows. Checkout rejects drafts at the database order-item boundary, independently of local test-price allowances.
- The existing LOCAL catalog function was SECURITY DEFINER. A separate LOCAL-only read overlay now also checks the actual publication marker, even if an operator mistakenly allowlists a draft. It preserves the same capability and grants no manifest writer. It stays outside hosted migration files.

Developer-only `+ Add Product` opens a focused form supporting name, description, actual category and menu-section IDs, base price, optional size/full prices, active options, sweetness, WebP photo, Save Draft and Cancel. No official options/prices are invented. Existing colors, navigation and design are preserved.

New actions use the existing authenticated admin catch-all route:

- POST `/api/admin/create-product`: atomic Developer draft creation.
- GET `/api/admin/product-creation?requestId=…`: creator-bound receipt recovery.
- POST `/api/admin/product-initial-image`: authenticated upload to the receipt's exact draft image slot.

Existing Origin/custom-header CSRF checks, secure session handling, live authorization, MFA and ingress protection remain. New actions add a bounded per-user LOCAL allowance. Safe errors expose no SQL or credentials. The form retains only an opaque retry UUID in sessionStorage. Failed requests can resume; fields lock to the same retry key. Refresh recovery fetches the authorized receipt and asks for the photo again. Starting a deliberately separate request requires confirmation and never deletes the previous private draft.

## Images

Server-only Sharp processing actually decodes WebP, checks 1 MiB input/output limits, a 16-megapixel decoded limit and a single frame, with a five-second processing timeout and two-operation admission. Copies are capped at 1600×1600 without enlargement, encoded at quality 88 and stripped of metadata. Original files are untouched.

The database draft and image slot commit before upload. The server derives `products/<draft UUID>/main.webp` from the authenticated receipt, not an arbitrary browser path. It uses authenticated upload without upsert or signed URLs, then authenticated download and byte-hash verification. Identical retries are safe; different bytes conflict. Upload interruption leaves an associated private draft/slot pending retry, not an unowned public object. This is intentionally a two-phase database/Storage operation, not a distributed atomic transaction. No compensating permanent deletion is used.

The actual browser upload stored 5,624 bytes. Anonymous REST, catalog-image and private/public Storage URL checks could not read the new draft. Existing catalog ETag behavior still returns 304.

## Tests

| Evidence | Result |
|---|---|
| `phase-5p-security-results.json` | 41 applied SQL security checks passed, including Owner/anonymous denial, AAL1, banned/deleted/revoked Developer, checkout, rollback and retry protection |
| `phase-5p-privacy-tests.json` | Restricted-login LOCAL allowlist bypass regression passed |
| `phase-5p-concurrency-tests.json` | 8 independent-connection checks passed; isolated restored container removed |
| `phase-5p-image-tests.json` | 10 decoding/type/size/pixel/admission checks passed |
| `phase-5p-http-tests.json` | 17 LOCAL API/REST/Storage checks passed against the restarted final build |
| `phase-5n-security-results.json` | 86 existing catalog/section regression checks passed |
| `phase-5j-checkout-results.json` | 17 installed-menu checkout/pricing/ownership checks passed |
| Lint, typecheck, production build | Passed |

One obsolete import test expectation was corrected: Owner may no longer access a newly created product because it is a Developer-only draft. Existing published-product Owner editing remains covered by the regression suite.

Actual browser checks passed: existing Developer/MFA session, Add Product, focused form, required-field validation, actual category/section choices, duplicate-size rejection, sizes/prices/sweetness, file chooser/upload, Save Draft success, private card, refresh persistence, draft and existing published-product editor opening/focus, recoverable QA archival and customer-menu isolation. Owner denial uses rollback SQL role/JWT fixtures; no permanent second account or human Owner login was created.

Responsive checks at 320, 375, 390, 768, 1024, 1280 and 1440 px found one category row, no page/form horizontal overflow and no form buttons smaller than 44 px. The YouTube-style navigation component was not changed. Screenshots in the task visualization folder: `phase5p-draft-form-mobile.png`, `phase5p-draft-result.png`.

## Preservation and cleanup

A fresh pre-migration backup was restored and compared separately: 59 tables and 143 Storage files verified. Final preservation compares original product IDs/options/images, 19 protected table sets and original Storage byte hashes. Accounts/MFA credential fields are preserved; only routine login/challenge timestamps are excluded from Auth comparisons.

- Original 143 products/images preserved; customer catalog remains 112 installed entries, 139 registrations including archives, and four identity holds excluded.
- Original 27 archives unchanged. One added QA product/image is retained and archived: `LOCAL QA Draft — Phase 5P (not for sale)`. It remains unpublished, unavailable and unapproved, recoverable only to Developer. Totals: 144 products/images, 28 archives. No permanent deletion.
- Three historical orders, queue counters, eight QR tables, roles, accounts and MFA preserved. No new successful order was created in this phase.
- `phase-5p-preservation.json` and `phase-5p-final-state.json` record the final facts. Database security fixtures roll back; concurrency fixtures used a separate removed clone.

## Remaining risks / next approvals

1. **Existing hold metadata exposure:** read-only checks confirm anonymous direct REST can still retrieve product metadata for all four old identity holds. They remain absent from the customer catalog. Unlike new drafts, they retain the previous publication marker. See `phase-5p-held-exposure.json`. This was reported separately rather than silently reclassifying existing records. Correct before production if held metadata must be private.
2. **Publication deliberately disabled.** A later approved operation must verify identity/options/photos, explicitly approve the complete selling-price set and atomically publish/register with cache invalidation. Do not work around this with LOCAL manifest helpers. Permanent deletion also needs separate approval.
3. **Workers blocker:** native Sharp processing here is explicitly LOCAL Node-only, not certified in workerd. A reviewed Workers-compatible image-processing/upload design is required before deployment. Local per-process image/request admission is not a new distributed limiter.
4. This workflow issues no signed-upload tokens. Earlier tokens may remain valid until expiry; no immediate delegated-token revocation is claimed. Authenticated operations recheck authorization at request/database boundaries, but an already executing cross-service operation is not retroactively cancellable.
5. No hosted migrations, pooler accounts, public checkout activation, owner-price certification or deployment performed. No hosted access, accounts/MFA resets, credentials changes, paid services, catalog re-import or Git operations.

## Exact changed files

Application:

- `src/components/admin/create-product-draft.tsx` (new)
- `src/components/admin/live-admin.tsx`
- `src/app/admin/admin.css`
- `src/lib/admin/server.ts`
- `src/lib/admin/product-draft-routes.ts` (new)
- `src/lib/admin/local-draft-image.ts` (new)
- `package.json`, `package-lock.json` (declare existing Sharp directly)

SQL:

- `supabase/migrations/20261020001200_developer_product_drafts.sql` (new, applied LOCAL)
- `supabase/local-only/product-draft-catalog-privacy.sql` (new, applied LOCAL read overlay)
- `supabase/tests/product_drafts.sql`, `supabase/tests/draft_catalog_privacy.sql` (new)
- `supabase/tests/catalog_import_security.sql` (updated draft-privacy expectation)

New scripts:

- `scripts/test-product-drafts.mjs`
- `scripts/test-draft-catalog-privacy.mjs`
- `scripts/test-draft-concurrency.mjs`
- `scripts/test-draft-image.mjs`
- `scripts/test-product-draft-http.mjs`
- `scripts/verify-phase5p-preservation.mjs`
- `scripts/check-held-product-exposure.mjs`
- `scripts/check-phase5p-final-state.mjs`

New documentation/evidence: this report; `docs/phase-5p-rehearsal.json`, `phase-5p-security-results.json`, `phase-5p-privacy-rehearsal.json`, `phase-5p-privacy-tests.json`, `phase-5p-concurrency-tests.json`, `phase-5p-image-tests.json`, `phase-5p-browser-fixture.json`, `phase-5p-http-tests.json`, `phase-5p-preservation.json`, `phase-5p-held-exposure.json`, `phase-5p-final-state.json`. Existing `docs/phase-5n-security-results.json` and `docs/phase-5j-checkout-results.json` regenerated by regressions. Ignored backups/baselines and generated test artifacts stay local, not deployment inputs.

Stop after LOCAL implementation. Publication, permanent deletion and deployment await separate approval.
