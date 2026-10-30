# Phase 5J fix: atomic missing-option import

## Outcome

Applied the approved replacement of public.apply_local_catalog_import(text)
to LOCAL Supabase only. No production migration or previously applied SQL file
was edited. The replacement is in supabase/local-only/atomic-option-import-fix.sql,
outside hosted migrations and normal application startup/build scripts.

The actual 88-entry menu was NOT installed. Every product/option import execution
in this phase occurred inside an explicit ROLLBACK transaction. The only
persistent database change is the authorized LOCAL function definition.

## Cause and correction

The old LOCAL import passed new pinned option UUIDs straight into migration
008's existing-product editor. That editor requires every non-null ID to exist
under the product, so the 26 missing 8oz/12oz rows were rejected with 40001.

The corrected SECURITY INVOKER function:

1. Requires the existing active Developer/AAL2 authorization and account/role
   locks, then the existing import advisory lock and deterministic product locks.
2. Preflights all entries and every option before writing: full preimages,
   expected product versions, existing price approvals, categories, option ID
   ownership, valid prices, bounded fields, normalized unique labels and unique
   identifiers within/across the pinned batch.
3. Inserts only missing pinned size/sweetness rows using existing authenticated
   INSERT permissions and RLS. No blind upserts or reassignment of old option IDs.
4. Re-reads the parent after option triggers update its version, then calls the
   unchanged existing-product editor with the full option set and confirmation
   false. Obsolete options remain as inactive historical IDs in the pinned plan.
5. Preserves the independent complete-state manifest finalizer, immutable receipt
   and exact-state idempotency checks. A failure rolls back every insertion and
   save, not just the last product.

The owner, ACL, SECURITY INVOKER flag and empty search_path were compared before
and after replacement and are identical. No grants, roles, policies, credentials,
MFA settings or production approval predicates were changed. CSRF/application
routes and all approved UI code remain untouched.

## Test results

### SQL authorization and transaction fixtures: 81 passed

Includes the prior 60 checks and 21 option-path checks. Developer+AAL2 can create
and import; cafe admin, anonymous, AAL1, banned/deleted/revoked identities cannot
create/import/finalize. Cafe-admin existing editing remains available. Direct
provenance/manifest writes and new image metadata creation for cafe admins remain
denied. Unapproved prices remain blocked at the production order-item boundary.

New coverage includes missing pinned size insertion, trigger-updated parent
versions, updating existing size prices, correct size/quantity calculations,
preserved inactive old IDs, exact retry behavior, duplicate IDs with distinct
labels, normalized duplicate labels with distinct IDs, foreign-parent options,
invalid IDs/prices, the sweetness branch, and late finalizer failure AFTER new
option insertion followed by exact parent/child rollback and no receipt.

Auth checks use the existing identity with rollback-only SQL authorization
fixtures; no new real login JWT or MFA enrollment was issued. This is database
authorization testing, not a claim of new real-user browser MFA testing.

### Exact staged full-menu rehearsal: passed, non-persistent

The already staged immutable hash/payload was reused byte-for-data-equivalently;
no silent recompilation or replacement plan was staged. The candidate SQL first
passed inside rollback; the function was then applied alone and the same tests
passed against the installed definition.

Observed ONLY inside the rehearsal transaction:

| Check | Result |
| --- | ---: |
| Existing product updates | 76 |
| Product creations | 12 |
| Archives | 28 |
| Retained unavailable holds | 4 |
| Required new sizes on 13 existing products | 26 |
| Registered PDF source entries | 88 |
| Total persistent identities within rehearsal | 120 |
| Non-archived identities within rehearsal | 92 |
| Original orders within rehearsal | 3 |

An immediate second call returned applied=false, idempotent=true. The first call
returned applied=true, idempotent=false. All target IDs/slugs remain constrained
by primary/unique keys and the complete pinned-state finalizer. The entire
transaction then rolled back, including its receipt, registrations and options.

### Concurrency, integration and isolation

- Three independent-connection checks passed: an in-flight rollback-only full
  import blocks a competing editor; an editor's product lock blocks a competing
  import (55P03 with bounded lock_timeout); rollback restores all 56 table hashes.
- Eight existing bounded local API/application checks passed, including account
  and role authorization locking and anonymous public RPC rejection with 401.
  /menu, /admin/products and the 108-product catalog continue to respond 200.
- Four deployment-isolation checks passed. The correction remains outside hosted
  migrations, adds no permissions, and matches its recorded applied source hash.
- Lint (application/scripts, excluding tmp/generated assets), typecheck and
  production build passed. Targeted lint passed again after final script edits.
- Three original complete order fingerprints match their protected baseline.

No broad historical test suite that creates Auth accounts was run. No real
customer checkout/order was submitted, so original queue counters do not advance.

## Preservation

All 56 existing application/private/Auth/Storage/local data-table fingerprints
matched before and after rollback tests and function-only application. Storage
file hashes also matched before/after. This covers order items/customizations/
status/refund history, original counters, table QR identifiers, user roles,
Auth accounts, MFA factors and the existing staged plan.

Final ACTUAL database, not rehearsal state:

- 108 products, all 108 still non-archived; 108 image objects.
- Three original orders and eight table records.
- One existing staged plan, zero completed real imports.
- Zero fixture products and zero orphaned product-image objects.
- No image uploads/replacements, account creation/reset, MFA reset, hosted
  operations, deployments, database resets, permanent deletion or Git writes.

## Files

New SQL: supabase/local-only/atomic-option-import-fix.sql and
supabase/tests/atomic_option_import.sql.

New guarded runners: scripts/test-atomic-option-import.mjs and
scripts/test-option-import-concurrency.mjs. The former has separate rehearsal,
function-only application and installed-test modes; imports always roll back.

Updated scripts/test-local-import-isolation.mjs and installation status docs.

Evidence: phase-5j-option-fix-rehearsal.json,
phase-5j-option-fix-application.json, phase-5j-option-fix-installed-tests.json and
phase-5j-option-concurrency.json. Existing phase-5i-network-results.json was
refreshed by the unchanged network regression suite. No tokens or secrets are
included in these reports.

## Readiness and stop point

The missing-option blocker is resolved and the exact pending import now passes.
Phase 5J is ready for a separately approved actual installation, subject to fresh
backup/version checks and an existing authenticated Developer+AAL2 session.

The 30 review holds, four retained alternate identities, 12 low-resolution crops,
unapproved PDF prices and controlled authenticated Storage publication safeguards
remain as documented in the unchanged plan. The full SQL rehearsal does not
prove Storage upload/caching or installed-menu browser behavior; those are for
the separately approved installation. Production checkout stays protected.

Stopped here. No real installation approval is inferred from this correction.
