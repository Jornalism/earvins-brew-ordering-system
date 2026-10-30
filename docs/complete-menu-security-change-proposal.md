# Final reconciliation: approved identities, security application still blocked

Superseding Phase 5I status: this proposal was approved for LOCAL implementation.
Migration 009 and the separate LOCAL-only helpers have been applied and tested;
see `phase-5i-catalog-security-results.md`. The original proposal below is retained
for review history, not as a statement that those functions are still missing.
No real catalog import or image upload has occurred. The 88-entry installation
remains separately gated.

Status: proposal only. No migration, database record or Storage object has been changed.

## Approved data decisions

The four confirmed IDs keep their exact current staff-edited display names:

| Existing ID | Display name retained | PDF identity |
| --- | --- | --- |
| ef637cc2-d7d0-5467-ab81-53d7efe72384 | Biscoff Milk Grab | Biscoff Milk |
| 92f2c077-b2a0-58c1-aacb-24c9c90a0479 | Iced Biscoff Latte with Caramel Drizzle | Biscoff Latte |
| 9141d87f-4def-51ab-9168-2c58e5c2ffb1 | Iced Dark Mocha with Whipped Cream | Iced Dark Mocha |
| f09a166c-650b-5f5a-9f0a-56257a67f35f | Iced White Mocha with Whipped Cream | Iced White Mocha |

The four alternate records are retained, not merged or archived. The future
transaction sets is_available=false, preserving names, photos, IDs and history:
be3e0d03-8381-5e6a-9d8b-5abe6d97bae5 (Iced Latte),
a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001 (Iced Nutella Latte),
f49106e3-72b7-50bd-b7a0-92d6499a8c45 (Iced Biscoff Latte),
e887c173-01c8-5d37-8ee8-83770c8fec24 (nameless).

The machine-readable proposed final names, versions, source prices, images,
archives and holds are in complete-menu-approved-reconciliation.json. This is
separate from the original source transcription; PDF names are not overwritten.
Its generation performs SELECTs in a READ ONLY transaction. It has no apply mode.

Recalculated operations: 76 updates, 12 creations, 28 archives, four retained.
Result if later applied: 120 persistent product records, 28 archived, 92
non-archived (88 source entries plus four retained unavailable records). This is
not a claim of 88 approved/orderable products. No record has been imported yet.

## Verified remaining permission gap

Existing migrations 001-008 permit developer-only product INSERT through RLS,
but contain no atomic catalog-import or protected LOCAL manifest-registration
operation. Authenticated sessions cannot write local_ordering.products or update
products.catalog_review. The existing save_existing_product RPC updates existing
products only. Using an operator/admin write to bypass this gap is not proposed.

The user requires separate approval if a privileged security change remains.
The following is the exact proposed object/permission boundary for that review;
it is not an executable migration and is not represented as applied or tested SQL.

## Proposed migration 009: atomic developer creation/import helpers

Production-compatible file proposed:
supabase/migrations/20261018000900_developer_catalog_import.sql.
It must NOT reference local_ordering or contain local login credentials.

1. Add public.create_catalog_product(p_product jsonb, p_sizes jsonb,
   p_sweetness jsonb, p_image jsonb) RETURNS uuid, SECURITY INVOKER,
   SET search_path=''. Require private.is_developer() before and after writes.
   Delegate account/MFA checks to the existing 007 helper. Existing RLS and grants
   apply to every product, option and image-slot write. Deny creation for cafe
   admins even though they may edit existing options. Keep the function atomic.
2. Closed payload validation: fixed UUID/slug/category, nonblank bounded names,
   bounded description, PHP values with at most two decimals, unique option IDs
   and normalized labels, full parent ownership, fixed image path
   products/<product UUID>/main.webp. No browser-supplied approval/provenance or
   arbitrary Storage paths. Insert products initially unavailable and unapproved;
   only a validated import finalization may activate an unambiguous local entry.
3. Revoke EXECUTE from PUBLIC, anon, authenticated, service_role and application
   server/maintenance roles first; grant EXECUTE only to authenticated. The live
   developer+MFA check, not membership in authenticated alone, authorizes use.
   No new table grants, RLS policy changes, BYPASSRLS or ownership grants.
4. Existing UUID/slug collisions must abort unless the entire previously applied
   immutable manifest is verified as an idempotent no-op. Never use a blind
   ON CONFLICT DO UPDATE or approve imported PDF prices. Use the existing 008
   save RPC with confirmation=false for edits, retaining all historical options.

## Separate LOCAL-only protected manifest mechanism

Proposed file: supabase/local-only/complete-menu-import.sql. Never include it in
hosted migrations, application startup or deployment bundles.

1. Add local_ordering.catalog_import_plans and local_ordering.catalog_import_runs.
   Enable RLS, with no browser/service-role/guest policies or direct privileges.
   An explicitly LOCAL operator stages one reviewed immutable JSON plan and its
   SHA-256 after backup verification. No Auth user or password is created.
2. Add a private.get_local_catalog_import_plan(p_sha256 text) SECURITY DEFINER
   helper with search_path='', developer+MFA/live-account checks and exact
   reviewed-plan lookup. It returns only that catalog plan, never credentials or
   Auth rows. No arbitrary table access or dynamic SQL. Browser access is only
   through narrowly granted function execution, not schema/table grants.
3. Add public.apply_local_catalog_import(p_sha256 text) SECURITY INVOKER,
   search_path=''. Authenticate the existing developer session; read the pinned
   plan through the helper; acquire a transaction-scoped import advisory lock;
   lock all affected product rows in deterministic UUID order. Reject expected
   version, option, slug, identity, price-approval and category conflicts before
   writing. Create/update/archive/hold using RLS-constrained operations and the
   existing/new invoker RPCs. Preserve the four exact staff names and four holds.
4. Add private.finalize_local_catalog_import(p_sha256 text) SECURITY DEFINER,
   search_path='', granted EXECUTE only to authenticated and guarded by
   private.is_developer(). This is the NEW security-sensitive capability requiring
   approval. It accepts no product IDs, payloads, SQL, paths or credentials.
   It must lock the pinned plan/run and independently compare every final product,
   option and image-slot field against that immutable plan before modifying ONLY:
   - the 88 pinned products' catalog_review provenance;
   - their local_ordering.products registrations;
   - the four held IDs' local registrations (remove those allowlist entries to
     avoid duplicate customer-facing listings; do not delete product records);
   - the exact import run receipt.
   It must refuse partial state, approved-price conflicts or unexpected row sets.
   The invoker operation and finalization run in the SAME database transaction;
   any validation/authorization failure rolls everything back. A direct call to
   finalization cannot skip those independent final-state checks.
5. Revoke all default EXECUTE rights before the explicit authenticated grants.
   Do not grant USAGE on local_ordering or any manifest-table write to browsers.
   Do not grant these functions to guest logins, service_role or maintenance.
   No RLS policy is widened. SECURITY DEFINER helpers are reviewed privileged
   operations, not a claim that their internal writes are constrained by ordinary
   browser RLS; the helper checks and fixed write set form their security boundary.
6. Repeated calls with the same immutable applied plan are no-ops ONLY after
   verifying the recorded final state. Any later staff edit causes a conflict, not
   an overwrite. Concurrent imports serialize; ordinary editor changes are caught
   by row/version locks. Auth revocation races must be explicitly tested and a
   documented authorization serialization boundary established before application.

The helpers preserve production checkout approval. PDF prices stay unapproved;
neither their value nor import membership confers owner approval. The existing
LOCAL unapproved-price channel remains limited to its scoped login and manifest.

## Image integration and duplicate visibility

Storage uploads remain separate authenticated developer+MFA operations: WebP,
maximum 1 MiB, private bucket, fixed reviewed paths, no signed-upload delegation.
Keep preimage bytes/hashes and a compensation journal. Upload and verify objects
before the final database publication transaction; never claim SQL rollback
reverses Storage writes. Use unavailable new records for safe staging if the
Storage metadata prerequisite needs a separate documented staging transaction;
do not silently split an allegedly atomic full import. That staging/publication
sequence must be reviewed in the executable implementation before application.

All 12 low-resolution PDF crops and products with unresolved sizes, flavor,
temperature, identity or copy issues remain unavailable. The four retained
alternate records must not appear as extra sellable duplicates: remove only
their LOCAL publication registrations in the reviewed finalization, while keeping
their unavailable product records accessible to authorized staff.

## Required checks before application/import

- Fresh private backup: full database/roles and Storage; isolated restore with
  matching table/file hashes. Auth activity can invalidate snapshot equality;
  refresh rather than overwrite current accounts or MFA.
- No new Auth accounts: use the existing developer session for actual import;
  design rollback-only permission fixtures or an isolated restored-copy fixture
  strategy without changing persistent user accounts.
- Prove cafe-admin, AAL1, banned/deleted/revoked, anonymous and guest rejection;
  prove direct helper calls cannot register arbitrary or partial records.
- Concurrent imports, editor conflicts, idempotent retry, failure rollback,
  source/hash tampering, approved-price conflicts and exact four-hold behavior.
- Production checkout rejects unapproved prices; LOCAL checkout remains scoped;
  existing orders, options, history, accounts/MFA, tables and counters unchanged.
- Authenticated image upload/read/replacement, no signed delegation, cache
  invalidation, customer/admin browser checks and authoritative cart/checkout
  totals after publication. Do not claim these passed before implementation.

## Approval requested

Approve preparing and testing migration 009 plus the separate LOCAL-only pinned
manifest helpers above. Application/import follows only after executable SQL,
security tests, Storage publication staging and a fresh clean dry run pass.
No hosted operation, deployment, account creation, reset or Git write is included.
