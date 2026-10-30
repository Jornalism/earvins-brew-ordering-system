# Complete menu replacement — installed LOCALLY

## Latest: Phase 5J FINAL installed and verified

The actual authenticated Developer+AAL2 import committed 76 updates, 12 creates,
28 archives and four unavailable holds. All 88 images were uploaded privately and
hash-verified. See `phase-5j-final-installation-results.md` for current results.
The stopped/rehearsal sections below are historical, not current catalog status.

## Latest: Phase 5J option-import correction passed

The LOCAL-only import function now inserts missing pinned option rows through
existing RLS before refreshing the parent version and invoking 008. No additional
privileges were granted. The exact staged 76/12/28/4 reconciliation and all 26
new size rows passed a full rollback-only rehearsal plus idempotent retry.
See `phase-5j-option-fix-results.md` for 81 SQL checks, concurrency/integration
results and preservation evidence. No real catalog import or image upload ran;
the actual site remains at 108 products. Await separate installation approval.

## Phase 5J full-manifest rehearsal stop

The real 76/12/28/4 plan was compiled and staged after a new verified 57-table
backup/restore. The full-plan rollback rehearsal exposed a missing existing-
product option-insertion step in the LOCAL import RPC: 13 existing products need
26 new pinned 8oz/12oz option rows, which 008's existing-option save rejects.
No actual catalog changes or image uploads occurred. See
`phase-5j-installation-results.md` for the exact proposed LOCAL-only correction.
The original 108 products, images, three orders, table QR records and counters
remain intact; one protected plan is staged and zero imports completed.

## Phase 5I superseding status

Migration 009 and the separate LOCAL-only import/manifest functions are now
implemented, applied locally and tested. See `phase-5i-catalog-security-results.md`
and its machine-readable SQL, network and application evidence. The prior
security-function approval blocker below is resolved. No real catalog plan is
staged and no actual catalog import, upload or availability change has run.
The website remains at 108 products. Actual 88-entry installation still requires
separate approval, current plan compilation, a fresh backup/dry run and the
documented image staging/publication safeguards. Earlier checkpoints below are
historical and do not describe the installed Phase 5I function state.

## Latest installation-approval checkpoint

Superseding checkpoint: the user has approved all four exact ID mappings while
retaining their staff-edited display names, and retaining the other four IDs
unavailable. See `complete-menu-security-change-proposal.md` and the new
`complete-menu-approved-reconciliation.json` for the revised preparation. The
original source mapping remains unchanged. The old identity stop is resolved by
that decision; the remaining stop is the not-yet-implemented privileged LOCAL
manifest finalization mechanism, for which the latest request requires separate
approval. No database changes or migration application have occurred. A fresh
private backup and isolated restore verification have been completed to include
current Auth state rather than relying on the older snapshot.

The developer-only import proposal below has now been authorized for LOCAL
implementation. Backup/restore verification has also completed successfully:
55 restored table fingerprints and Storage byte hashes matched, with all 108
original image objects recoverable. The private backup is retained under the
Git-ignored tmp directory; no credentials are included in these documents.

The fresh read-only reconciliation found eight staff-edited identity conflicts,
including four archive candidates. In accordance with the approval's explicit
stop condition, no migration, import, archival or upload was applied. The actual
website still has 108 products, not the proposed 88-entry replacement menu.

See `complete-menu-installation-safety-report.md` and `complete-menu-dry-run.json`
for current verified results and exact decisions needed. Earlier sections below
describe the previous preparation checkpoint, not the latest backup status.

## Completed safely

- Located the new 15-page scanned menu in Downloads and visually reviewed every page.
- Transcribed 88 source entries with page-specific prices, sizes, descriptions,
  PDF groups and explicit uncertainties. These are not owner price approvals.
- Prepared reconciliation against the actual LOCAL database: 76 existing-ID
  candidates, 12 new-record candidates, 32 possible archives. Some identities
  require confirmation; these counts are not final executed changes.
- Prepared 88 conservative WebP derivatives: 76 original photos and 12 PDF crops.
  Originals remain unchanged. PDF crops remain review-only, not approved images.
- Added reproducible preparation and offline tests. No frontend design, account,
  MFA, database record, original image or local capability was changed.

See `complete-menu-source-review.md` for every source entry and owner checklist,
and `complete-menu-reconciliation.json` for stable identifiers and source hashes.

## Exact security dependency requiring approval

The current `private.local_catalog()` joins `local_ordering.products` and requires
its manifest hash to equal `products.catalog_review->>'manifestSha256'`.
The same registration bounds LOCAL unapproved-price checkout. Authenticated users
cannot INSERT into that allowlist or UPDATE catalog provenance. Direct LOCAL
catalog queries confirmed both privileges are false. New PDF products would not
appear or be eligible for local checkout through normal developer REST creation.

Developer-only INSERT on public products already exists and remains correct.
The missing piece is an authorized, atomic reconciliation/registration operation,
not a reason to give cafe admins product creation or weaken the guest role.
The existing `save_existing_product` RPC edits existing records/options only;
it does not create a product with its options/image slot in one transaction.
The old initializer creates a disposable Auth account and cannot be reused under
the explicit prohibition on account creation in this request.

No postgres/service-role write, forged JWT/GUC, direct allowlist edit or blanket
grant was used to get around this. No new security migration has been applied.

## Narrow proposal — not implemented or authorized yet

Approve a reviewed developer-only transactional import entry point and a separate
LOCAL-only manifest-registration operation. Requirements for the review:

1. Use the existing authenticated developer account, current Auth user state,
   active developer role and verified MFA. No new account, password or MFA reset.
2. Keep ordinary catalogue writes subject to existing RLS; reject cafe-admin,
   revoked, banned, deleted, anonymous and AAL1 callers.
3. Validate a complete immutable manifest/hash, expected row versions and exact
   price/option sets; lock affected products in deterministic order; reject
   concurrent or approved-price conflicts and duplicate UUIDs/slugs.
4. Create/update catalogue/options/image metadata atomically. Retain old option
   IDs and deactivate obsolete choices instead of deleting referenced history.
   Repeated identical runs are no-ops; differing partial state fails closed.
5. Register only reviewed LOCAL IDs/provenance without granting broad table
   permissions. This local overlay must never enter production migrations or
   Workers deployment. Preserve the production approval predicate unchanged.
6. PDF price import does not approve selling prices. Owner approval remains an
   explicit complete-price-set confirmation. No automatic PHP 1 approvals.
7. Storage is a separate service transaction: stage authenticated uploads with
   exact old/new hashes and a compensation journal; preserve recoverable old
   bytes and do not claim a SQL rollback alone undoes object replacement.

If a new production-compatible RPC migration is approved, keep the local
allowlist companion separate; do not make production SQL depend on local schemas.

## Decisions needed

- Cold Brew: one PDF entry documents Hazelnut, Vanilla and Almond. The database
  currently has only size and sweetness dimensions. Do not misuse sweetness as
  a flavor selector. Approve a proper flavor model or explicit separate variants.
- Earvin's Brew signature lists Hot/Ice, but temperature-option persistence is
  not implemented. Approve the representation rather than silently dropping it.
- Confirm the printed 8oz/12oz Peach Mango Soda and iced Caramel Macchiato sizes.
- Confirm Banana Bread/chocolate-chip identity, the two banana muffin photos,
  Tiramisu Matcha versus old Matcha Cake, and copied drink descriptions.
- Approve coffee-content category mapping for coffee Frost/Egg/Ube drinks and
  Non-coffee placement for hot Matcha Latte, without changing navigation.
- Review 12 low-resolution PDF crops; originals for the weakest images would
  improve quality. They are not substituted with lookalike/fake photographs.

## Backup/rollback prerequisite — not yet executed

No catalogue writes have occurred, so no restore was needed or claimed. Before
authorized writes, capture a private LOCAL database/roles backup plus Storage
object bytes and hashes, with owner/SYSTEM-only access and no secrets in reports.
Restore into a separate disposable PG17 environment and compare catalog, options,
all original order/item/customization/history fingerprints, table QR values,
accounts/MFA and historical counters. Never reset or restore over the working DB.
Only then permit the version-checked transaction; retain a preimage manifest and
Storage compensation journal. Do not delete financial history as rollback.

## Validation scope

Five new source/reconciliation/image checks passed; the existing initializer's
11 conflict scenarios and six offline connection-lifecycle tests passed. Lint,
typecheck and production build passed. The unchanged customer menu and admin
Product Management return HTTP 200; current customer API still returns 108 items.
All three original complete order fingerprints match, with 108 products, 108
Storage images and eight tables preserved.

No new-catalog checkout, authenticated image replacement, updated-menu browser
test or live Supabase security suite is claimed. The existing integration suites
create disposable Auth accounts, which this request prohibits. Those tests need
an approved no-new-account fixture approach before execution. The 88-entry menu
is NOT installed, and the current website remains the previous 108-item catalog.
