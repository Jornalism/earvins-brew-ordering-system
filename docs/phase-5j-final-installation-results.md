# Phase 5J FINAL — complete menu installed LOCALLY

Completed 2026-10-18. This supersedes the earlier stopped/rehearsal reports.
Hosted Supabase remains untouched; nothing was deployed or written through Git.

## Actual committed installation

The exact staged plan was executed through the existing authenticated Developer
session with verified AAL2. The import remained SECURITY INVOKER with existing
RLS and grants. No account, password, MFA or permission changes were made.

| Operation | Actual count |
| --- | ---: |
| Existing products updated | 76 |
| New products created | 12 |
| Obsolete products archived (not deleted) | 28 |
| Unresolved products retained, unavailable and unpublished | 4 |
| New size rows on 13 existing products | 26 |
| Size rows on newly created products | 6 |
| Total new size rows | 32 |
| Published source-menu entries | 88 |
| Available for LOCAL test checkout | 58 |
| Published entries unavailable pending source/owner review | 30 |
| All persistent products / non-archived / archived | 120 / 92 / 28 |

Source-menu categories: Coffee 29, Non-coffee 21, Pastries 28, Sandwiches 6,
Pasta 4, Meals 0, Add-ons 0. All seven navigation categories remain. Hot and
iced source entries can share a display name; their reviewed identities and
stable IDs remain distinct. No duplicate product IDs or pinned options appeared.

The four retained alternatives are Iced Latte, Iced Nutella Latte, Iced Biscoff
Latte and nameless. Their IDs, images and historical references remain intact.
The four approved staff-edited display names were preserved, not duplicated.

## Backup, image publication and recovery

Immediately before import, a fresh protected database/roles/Storage backup was
restored into a disposable PostgreSQL 17 container with no network or published
ports. All 57 compared table fingerprints and original Storage file hashes
matched. The restore container was removed, not the original database.

All 88 prepared WebPs were uploaded using ordinary authenticated Developer+MFA
Storage requests, without signed-upload delegation or service-role access.
All 88 download-back SHA-256 hashes matched; total served bytes: 4,434,534.
Each WebP meets the 1 MiB limit. The private bucket remains private. Original
reference photos/logos and existing generated source copies were not edited.
All 108 pre-install Storage objects are recoverable from the protected backup.

There are now 120 image metadata records and 120 Storage objects, with zero
unreferenced objects. Existing slots were replaced intentionally; they are not
claimed to retain their old bytes in the live bucket. The private per-object
installation journal records old backup recovery and new verified hashes.

The actual SQL receipt and authenticated repeat call reported an idempotent
retry after image publication. No second catalog or option set was created.
Do not blindly replay an old plan after subsequent staff edits: version/final
state checks must reject conflicting state.

## Validation actually performed

- 60 installed SQL import/security checks passed using rollback-only fixtures:
  Developer/AAL2 permission, Owner/Admin/anonymous denial, live account status,
  protected manifest and image metadata, invalid input, duplicate prevention,
  stale edits, complete rollback and price safeguards. Fixture comparisons
  preserved all 56 compared existing table fingerprints.
- 17 new checkout checks passed against the actual restricted login and real
  installed products. A 22oz Biscoff Milk Grab at PHP120, quantity 2, produced
  PHP240, Pending Payment and a retrievable size/note snapshot. Identical retry
  returned the same order and queue. Foreign ownership, invalid/missing sizes,
  forged price, invalid QR, archived/unpublished/unavailable products and direct
  status writes were rejected. All successful test transactions ROLLED BACK;
  no permanent test order or counter increment was left behind.
- The production guest login rejected the unapproved installed selling price
  with SQLSTATE 22023. No PDF price was approved automatically. Existing local
  test capability remains local-only; no production ordering was activated.
- HTTP negative checks: forged item price 400, cross-origin POST 403, foreign or
  nonexistent order retrieval 404. A successful fresh HTTP order and full staff
  payment lifecycle were NOT rerun during this installation; the successful
  checkout/retrieval checks above were database transactions, not HTTP claims.
- Read-only served catalog matched all 88 target names, prices, active sizes,
  sweetness states and availability. Each of the 88 image endpoints returned
  the correct hash. Three image conditional requests returned 304; stale
  validators returned 200 with current bytes. Catalog conditional request 304.
  Image caching remains private with CDN no-store, not public caching.
- Real browser: all seven categories, Table 5 QR validation, new prices/images,
  Sold Out states, empty Meals/Add-ons, image-free details, size selection,
  quantity, cart, note and refresh persistence verified. PHP120 x2 displayed
  PHP240. Customer DOM had no horizontal overflow at 375/768/1440 widths and
  no broken loaded images. Desktop proof screenshot was saved separately.
- Real authenticated Admin Product Management opened with the new catalog.
  Search found Biscoff Milk Grab; Edit opened/focused its correct editor with
  PHP110/PHP120 size fields and unchanged approval-confirmation workflow.
  Cancel closed without altering the product. SQL fixtures cover actual saves;
  no source-product save was performed merely to test a button.
- Existing user cart had two old entries. They were preserved, not erased.
  An archived/unavailable entry correctly disabled checkout. Only the uniquely
  marked disposable cart line added by this verification was removed.
- Lint, typecheck and production build passed. Lint excluded private backup
  `tmp/**` and generated assets. Targeted lint passed for all new scripts.
- Local-only boundary scan passed: no local credential in build output, server
  configuration absent from browser chunks, local provisioning absent from
  production migrations/traces. Temporary installation server was stopped.

## Final preservation

All three original orders and associated item/customization/history fingerprints
match their original baseline. Eleven protected table fingerprints also match
the fresh backup: orders/items/customizations/history/refunds, queue counters,
eight café QR tables, roles, categories, Auth users and MFA factors. No queue
counter reset, account creation, MFA change, permanent product deletion, security
grant change or database reset occurred. Application connections returned to 0.

## Still requiring owner review

The 30 source-review holds remain Sold Out. They include all 12 low-resolution
PDF crops, unclear identities/category/copy, Cold Brew flavor choices, signature
temperature and unusual printed sizes. See the exact per-entry review flags in
`complete-menu-approved-reconciliation.json` and the pinned installation plan.
The four separate alternate records require explicit identity decisions before
they can be made available. Unverified blanket sweetness choices were retained
as inactive records, not represented as verified PDF options. Owner confirmation
of complete selling-price sets is still required before production ordering.

## Local access and next approval boundary

- Customer: http://127.0.0.1:3002/menu (scan/use the existing Table 5 QR to order).
- Admin: http://127.0.0.1:3002/admin/products.

The complete 88-entry menu is installed and visible LOCALLY. Before hosted use:
resolve review holds and actual prices/options, approve complete price sets,
obtain separate hosted migration/provisioning/catalog-transfer authorization,
verify hosted backup/restore, restricted TLS pooler access, Auth/MFA/Storage,
distributed ingress protection and private Workers runtime behavior. Exclude
local-ordering/import helpers and all test bypasses. Use new hosted QR IDs and
the eventual HTTPS domain; do not reuse local test accounts or passwords.
Public checkout stays disabled until separate launch approval.

## Files added/refreshed in this installation

- scripts/serve-approved-menu-installation.mjs
- scripts/verify-installed-complete-menu.mjs
- scripts/test-installed-menu-checkout.mjs
- docs/phase-5j-actual-installation.json
- docs/phase-5j-installed-verification.json
- docs/phase-5j-checkout-results.json
- docs/phase-5j-final-installation-results.md
- docs/phase-5i-sql-results.json (regenerated security evidence)
- Historical report/status headings updated to point at this completed result.
- Private Git-ignored backup, restore evidence and installation journal in tmp.

No customer/admin source, environment credentials, original assets or existing
SQL migration files were changed in this installation phase.
