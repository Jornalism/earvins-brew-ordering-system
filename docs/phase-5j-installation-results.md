# Phase 5J — historical rehearsal safety stop

SUPERSEDED: The separately approved FINAL installation has now committed locally
and all 88 image uploads verified. Read `phase-5j-final-installation-results.md`
for current counts, preservation and tests. Everything below records the earlier
pre-installation stop and must not be read as the current database state.

Superseding correction result: the LOCAL-only option-insertion gap described
below is now fixed and tested. The exact pending full-menu plan succeeds inside
ROLLBACK, including all 26 missing size rows and an idempotent retry. See
`phase-5j-option-fix-results.md`. This historical installation report is retained;
no actual catalog import or image upload has occurred. Separate installation
approval is still required.

## Completed prerequisites

- Fresh private LOCAL database, role and Storage backup, restored in a disposable
  network-isolated PostgreSQL 17 container. All 57 table fingerprints and Storage
  file hashes matched. All 108 original image objects remain recoverable. The
  disposable restore container was removed; the protected backup is retained.
- Verified the existing catalog against the approved four ID/name mappings and
  four separate unresolved records. Expected versions matched; no material
  product/account/MFA/order/counter/table discrepancy was found.
- Recalculated 76 existing updates, 12 creations, 28 archives, four unavailable
  holds. Prepared 88 target image hashes and all stable product/option IDs.
- Staged ONE immutable protected manifest using the approved LOCAL operator
  staging mechanism. This does not execute product changes or approve prices.
  Its exact payload is in phase-5j-installation-plan.json.

## Full-plan rehearsal failure — safe rollback

The complete real manifest was executed ONLY in a rollback-only SQL authorization
fixture. This is not represented as a real authenticated browser import. The
existing Developer identity/AAL2 claims were used as a database test fixture;
no real JWT, password or TOTP secret was extracted and no account was created.

It failed with SQLSTATE 40001:

    Option changed or belongs to another product

Origin: public.save_existing_product, called by public.apply_local_catalog_import.
Thirteen existing products need 26 NEW size-option IDs (8oz/12oz). The LOCAL
import function passes the pinned IDs to migration 008's save RPC, which treats
every non-null ID as an already existing option. It therefore rejects correctly
planned new IDs. Migration 009's creation RPC handles new product options, but
the LOCAL existing-product import path lacks that insertion step. This is an
implementation gap, not evidence that the staff edited the approved catalog.
The earlier 60 security fixtures did not cover this exact existing-product plus
new pinned-option-ID case; they are not evidence that the full menu can import.

Affected entries: Peach Mango Soda; iced Caramel Macchiato; and the 11 Hot Coffee
page entries (Americano, Cappuccino, Latte, Dark Mocha, White Mocha, Vietnamese
Latte, Spanish Latte, Hazelnut Latte, Sea Salt Latte, hot Caramel Macchiato and
Matcha Latte). Unusual printed sizes remain unavailable holds regardless of fix.

The SQL transaction aborted and its connection closed, rolling back all product,
option, image-slot, archival, provenance and registration changes. There is no
successful real import receipt. No image uploads or replacements were attempted.

## Exact proposed correction — NOT APPLIED

Correct only public.apply_local_catalog_import(text), retaining SECURITY INVOKER,
empty search_path, existing Developer+AAL2/live account locks, advisory lock,
full-preimage/version checks and independent final-state verification:

1. After all entry preflights pass, inside the SAME import transaction, insert
   genuinely new size/sweetness rows from each pinned target with their exact
   reviewed IDs and parent product ID. Use existing authenticated INSERT grants
   and existing RLS; no SECURITY DEFINER catalog-write helper or new grant.
2. Reject IDs belonging to another parent, duplicate labels, invalid payloads or
   conflicting existing rows. Do not blind-upsert, relabel old IDs to mean a
   different size, generate unpredictable replacement IDs, or weaken finalizer
   comparisons to ignore option IDs.
3. Re-read the locked parent updated_at AFTER insertion, since option triggers
   invalidate approval and update the parent version. Then invoke the existing
   008 save RPC with the complete pinned option set and confirmation=false.
4. Retain/deactivate obsolete option IDs so historical foreign keys/snapshots
   remain intact. All subsequent validation/finalization failures must roll back
   these new rows along with the rest of the batch.
5. Extend regression tests with existing-product/new-pinned-option success,
   cross-product collision denial, duplicate labels, malformed options, late
   multi-product failure, complete rollback and idempotency; then rehearse the
   FULL real plan twice inside ROLLBACK before any authenticated execution.

This is a separate LOCAL-only import-function correction, not a change to the
production migration 009 and not a new hosted migration. Keep it outside
supabase/migrations and preserve migration 009 and its existing grants. Prepare
the exact CREATE OR REPLACE SQL for review before applying it. No such function
replacement or permission change was applied in this phase.

## Actual state and preservation

- Product records created/updated/archived by actual installation: 0 / 0 / 0.
- Existing products: 108, all still non-archived; image objects: 108.
- Original orders: 3; table QR records: 8; queue counters unchanged.
- All 13 public application tables plus Auth users and MFA-factor fingerprints
  matched the fresh backup after the failed full-plan rehearsal.
- Protected staged plans: 1; completed imports: 0. The staged plan is retained
  for audit/retry, not forcibly deleted through its immutable-record trigger.
- Four unresolved products have NOT yet been set unavailable: their original
  current state is preserved until the approved transaction can execute safely.
- No new menu, price, image, cart or checkout browser result is claimed. The
  existing 108-product menu remains the actual website catalog.

## Planned counts only — not executed

If later installed: 120 persistent products, 28 archived, 92 non-archived. Customer
publication would contain 88 PDF entries (58 available, 30 review holds), with
the four unresolved alternate records retained unavailable and unpublished.

Source-entry categories: Coffee 29, Non-coffee 21, Pastries 28, Sandwiches 6,
Pasta 4, Meals 0, Add-ons 0. These are proposed PDF counts, not current DB counts.
Review holds include Cold Brew flavors, signature temperature, unusual sizes,
identity/category/copy questions and all 12 low-resolution PDF crops. PDF prices
remain unapproved; no production checkout activation has occurred.

The plan disables unverified blanket sweetness defaults while retaining their
IDs/history; it does not claim the PDF specifies sweetness. This configuration
must be visible in the final installation review rather than silently represented
as official owner-approved customization data.

## Recovery instructions

No catalog or image recovery is necessary: the failing rehearsal rolled back.
Do not restore the working database, delete historical counters or delete the
staged manifest. Keep the verified protected backup. Before a later actual run,
recheck its hashes, original order/counter/account/table fingerprints and expected
product versions. If concurrent edits occurred, compile and review a new plan.

For subsequent Storage publication, maintain exact old/new object hashes and
recoverable old bytes. New product slots must remain unavailable until their
authenticated image uploads verify. A database rollback does not restore Storage
bytes; use a reviewed per-object compensation journal, never a whole DB reset.

## Validation at the safety stop

The installed SQL security suite passed 60 checks with all 56 compared table
fingerprints unchanged after rollback. This does NOT override the failed full
real-manifest rehearsal or certify the missing new-option insertion case.
Typecheck, targeted lint for the new preparation script and production build
passed. Existing /menu and /admin/products respond 200; /api/catalog responds
200 with the original 108 products. All Storage file hashes still match the
fresh backup; zero orphaned product-image objects were found. New-menu browser,
image-publication and checkout checks could not be completed because no new
catalog was installed. There was no authenticated real import attempt.

## Files created or updated in Phase 5J

- scripts/prepare-menu-installation.mjs — guarded compile/stage only; no apply.
- docs/phase-5j-installation-plan.json — exact staged plan and image assignments.
- docs/phase-5j-installation-results.md — this report and correction proposal.
- docs/complete-menu-integration-status.md — latest safety-stop checkpoint.
- Private Git-ignored backup/verification and installation-journal files under tmp.

No application UI, reference, source image, logo, credential, account or previous
SQL migration file changed. No hosted operations, deployment or Git writes.

Current local URLs: http://127.0.0.1:3002/menu and
http://127.0.0.1:3002/admin/products. Neither is claimed to show the new menu yet.
