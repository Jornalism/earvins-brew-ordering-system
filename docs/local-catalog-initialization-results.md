# Phase 4B.6 — local initialization completed

Date: 2026-10-16, Asia/Manila. LOCAL Supabase only. No hosted connections, credential-file changes, Git operations, deployment or frontend changes.

## Safeguard and migration

Added and applied **20261016000600_product_price_approval.sql** to local PostgreSQL through `migration up --local`. Migrations 001–005 unchanged. See `price-approval-safeguard.md` for fields, privileges, locking, explicit MFA staff approval, invalidation, rollback precautions and trust boundaries.

All products default unapproved, independently of availability. Developer INSERT cannot preapprove a new product. Direct authenticated UPDATE cannot change approval/revision/placeholder fields. Only the explicit owner-price declaration RPC is callable by authenticated, active, non-banned staff with verified MFA. Expected revision/base price and a meaningful reason are required. Approval covers all size prices at that revision; price or effective size changes invalidate it. Approval is not automatic when availability is enabled. A genuine PHP 1 approved price is possible only through the explicit declaration; the importer never approves anything.

The order-item write trigger blocks unapproved/test-placeholder prices inside the checkout transaction, including direct protected-function calls. All 108 imported products were tested with availability temporarily true in a rollback-only transaction: every one failed with the specific owner-price-approval error. Orders, allowance events and counter increments from those attempts rolled back. Historical snapshots and successful idempotent retries retain their original prices. The HTTP API also returned **422** for an available, unapproved PHP 1 fixture. No guest database privileges were added; the restricted login still has exactly three guest workflow functions.

## Exact retained data

| Entity | Newly initialized |
| --- | ---: |
| Categories | 7 |
| Provisional products | 108 |
| Product-image mappings | 108 |
| Primary private WebP objects | 108 |
| Café tables | 8 (Table 1–8) |
| Size / sweetness options | 0 / 0 |
| Customer orders for imported products | 0 |

Categories: Coffee 39, Non-coffee 22, Pastries 40, Sandwiches 7; Pasta/Meals/Add-ons remain empty. All 108 have `base_price=1`, `price_is_test_placeholder=true`, `price_is_approved=false`, `is_available=false`, no approving staff identity/time, and explicit local manifest/review provenance. Description is blank, not invented. All **42 identity/presentation flags** are persisted. This is a provisional catalog, not 108 confirmed distinct sellable SKUs.

The 118 primary source files remain accounted for: 108 selected images, 5 alternates, 4 duplicate copies, 1 unresolved drink photo (P024). All originals and all 114 local optimized WebPs are preserved; only 108 selected primary copies were uploaded. Alternate photos are not duplicated into extra Storage slots.

Tables use PostgreSQL's existing `gen_random_uuid()` QR default; no IDs/tokens were supplied by the initializer. Eight identifiers are unique. Table numbers are configurable through `--tables=N` planning; applying a changed count requires an updated approved readiness plan. Existing tables, activity state and QR identifiers are preserved on retries. No seats/capacity or final production printable codes were added. QR possession remains table identification, never guest ownership.

## Import and image safety

Initializer refuses ID/slug/category conflicts, approved prices, changed product revisions, mismatching provenance and different existing image bytes. It performs no product UPDATE/upsert, no object replacement and no signed-upload delegation. It uses only an actual local developer AAL2 JWT for catalog/table creation and ordinary Storage upload/download. Auth admin access is limited to temporary local identity provisioning/revocation; SQL operator access is limited to preflight, migration, fixture setup/cleanup and audits, not normal checkout or image writes.

First run inserted exactly the quantities above. A real second `--apply` run inserted **zero** categories/products/tables/image mappings, uploaded **zero** images, and verified/skipped **108** byte-identical objects. No approved records or existing QR identifiers were overwritten. Both run results are preserved in `local-catalog-initialization-result.json`; the current plan correctly reports zero inserts. The initializer is resumable for exact matching partial work; it deliberately stops on conflicts. Multi-request API initialization is not one global atomic transaction; an operational failure requires reviewing the journal and rerunning, never an automatic reset/delete.

Every stored image was downloaded and hash-verified, remained WebP and ≤1 MiB. The bucket remains private. Its intended RLS-controlled anonymous download path works for these nonarchived catalog photos, but the public-bucket URL returns **HTTP 400**. This is policy-controlled readability, not public-bucket access and not ordering permission. Existing MIME/size/deletion restrictions and new-signed-upload denial passed regression tests.

Supabase cannot delete a user that owns retained Storage objects ([official guidance](https://supabase.com/docs/guides/auth/managing-user-data)). The first upload identity therefore remains only as an inert local Auth ownership record: **no role, no sessions, banned, credentials discarded**. Its previously issued MFA token was tested and could not replace an image. No Storage ownership metadata was edited. The second no-upload retry identity was deleted completely. All regression fixture accounts/objects/records were cleaned up; actual catalog objects and historical queue counters remain intentionally retained.

## Validation

- Isolated SQL: all six migrations, new price-approval suite and existing workflow/security suite passed. Initial test-helper definition-order error was corrected before the successful run; no security assertion failure remained before import.
- Real local PostgreSQL approval suite: passed before import; restricted-role and all-108 rollback-only checkout tests passed after import.
- Restricted-login suite: **33 passed, 0 failed**, including actual TCP connections, role/ACL audit and independent requests.
- Real Supabase Auth/MFA/RLS/Storage/concurrency suite: **49 passed, 0 failed**, before and after initialization.
- Guest HTTP suite: **31 passed, 0 failed**, before and after initialization, including unapproved-price rejection.
- Catalog preparation: **12 passed**; initialization conflict/idempotency rules: **11 scenarios passed**.
- Historical owner-approval/source preservation checks passed. The original 96-row owner CSV remains unchanged as historical review input; use the newer 108-entry review proposal for this local catalog.
- Lint, typecheck and production build passed. No customer/admin source or mock behavior changed; existing preview remains file-based and non-orderable. Browser UI tests were not rerun for this database-only phase.
- Direct final-state verification: **108** safe placeholders, **108** matching images, **8** unique QR tables, **0** imported-product orders, **0** active upload roles/sessions.

## Files

New:

- `supabase/migrations/20261016000600_product_price_approval.sql`
- `supabase/tests/price_approval.sql`
- `scripts/apply-local-price-approval.mjs`
- `scripts/test-price-approval.mjs`
- `scripts/price-test-fixture-tools.mjs`
- `scripts/catalog-initialization-rules.mjs`
- `scripts/test-catalog-initialization-rules.mjs`
- `scripts/local-catalog-initialization.mjs`
- `scripts/verify-local-catalog-initialization.mjs`
- `docs/price-approval-safeguard.md`
- `docs/local-catalog-initialization-plan.json`
- `docs/local-catalog-initialization-readiness.json`
- `docs/local-catalog-initialization-result.json`
- `docs/local-catalog-initialization-verification.json`
- `docs/local-catalog-initialization-results.md`

Updated existing tests only: `supabase/tests/schema_security.sql`, `scripts/validate-database-schema.mjs`, `scripts/test-local-guest-login.mjs`, `scripts/test-local-guest-http.mjs`, `scripts/test-local-supabase-integration.mjs`. Changes explicitly approve synthetic fixture prices and add approval-denial/invalidation checks; no RLS or guest privilege is bypassed for requests. Standard Next.js type references were regenerated after the HTTP harness.

## Remaining decisions / blockers

1. Resolve the 42 identity/presentation flags and P024 drink identity before production; approve actual names/images/availability/prices/options. No missing selling prices were invented.
2. Customer/admin pages remain mock-based. Approved read-only catalog/table APIs and explicit price-review admin UI/auth wiring are future work. Do not enable live ordering against this test catalog.
3. Hosted migrations, first production staff/developer provisioning, production configuration and validation need separate approval. No hosted schema/rows/images were changed.
4. The local PostgreSQL port is still published on `0.0.0.0:54322` / `[::]:54322`. This pre-existing exposure must be hardened before shared/untrusted-network use; no container recreation, firewall change or reset was attempted. The preview itself binds loopback.
5. Optional vector log-forwarding container still restarts; tested Auth/Storage/PostgreSQL services are healthy. No reset was used to address this unrelated condition.
6. Privileged-role lifecycle review remains important for future staff workflows: this phase verified live revocation/ban checks for price approval and Storage, not every possible legacy staff RPC under every account-lifecycle race. Database-owner access remains a trusted maintenance boundary and must never be used by application requests.

Stopped after LOCAL initialization and testing. No production ordering enabled.
