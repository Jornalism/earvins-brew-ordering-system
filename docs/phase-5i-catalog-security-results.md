# Phase 5I: LOCAL catalog creation and protected registration

## Scope and installation

Applied ONLY to supabase_db_Earvins-Brew-Website through guarded Docker/psql:

- Migration 20261018000900_developer_catalog_import.sql, recorded in LOCAL
  migration history. No change to migrations 001-008.
- Separate supabase/local-only/complete-menu-import.sql overlay. It is NOT in
  the hosted migration directory, build/start scripts or deployment bundles.
- No account creation, password/MFA reset, real product import, archival, image
  upload or change to frontend/backend routes. No hosted operation or Git write.

The installer requires passing rollback test evidence tied to the exact SQL
SHA-256 hashes. It accepts only --apply-local-security, checks the local Windows
Docker context/container/port and refuses a hosted project link. It cannot stage
or execute the real menu. Existing migration/overlay detection prevents replay.

## Database authorization

public.create_catalog_product(jsonb,jsonb,jsonb,jsonb) is SECURITY INVOKER with
empty search_path. It uses existing RLS and grants for products, sizes,
sweetness and fixed-path image metadata. New records start unavailable and
unapproved. Product UUID/slug and child collisions abort, never blind-upsert.
Closed payload validation rejects approval/provenance/path injection, unknown
categories, malformed prices and duplicate/invalid options.

private.lock_catalog_developer() is the narrowly scoped privileged authorization
helper. It accepts no user ID: only auth.uid() from the trusted API session is
used. It requires AAL2 and locks the current Auth and role rows FOR SHARE,
checking actual locked ban/deletion/anonymous/role-active values. No role
membership, administrative flags, passwords or arbitrary SQL are granted.

The serialization rule is explicit: a transaction already holding authorization
row locks finishes before a concurrent ban/revocation can commit. A ban/revocation
that commits first is checked before the operation can proceed. This does not
claim retroactive cancellation of an already authorized in-flight transaction.
Supabase/PostgREST remains responsible for JWT signature/expiry validation;
SQL fixture claims are not represented as real freshly issued login sessions.

## LOCAL manifest boundary

local_ordering.catalog_import_plans and catalog_import_runs have RLS and no
browser/service-role/guest table grants. Plans and successful receipts cannot
be rewritten/deleted through the installed mutation triggers. A database CHECK
binds the plan SHA-256 to PostgreSQL's canonical JSONB serialization.

private.get_local_catalog_import_plan(text) returns only a staged immutable plan
to an active MFA developer. It is not an arbitrary table reader.

public.apply_local_catalog_import(text) is SECURITY INVOKER. It accepts only the
staged hash, obtains a transaction advisory lock, locks target products in UUID
order, checks versions/full preimages/approved prices and applies RLS-constrained
creation or existing-product saves. Existing option IDs are retained; omitted
options fail instead of deleting historical references. Hold/archive targets
may not alter product identity/options/image assignments.

private.finalize_local_catalog_import(text) is the reviewed SECURITY DEFINER
boundary. It independently compares the ENTIRE canonical final product/option/
image-slot set to the pinned plan, rejects approved prices/partial state, then
updates only its product provenance, LOCAL registrations, held publication
registrations and immutable audit receipt. It has no caller-supplied product
IDs, SQL or Storage paths. No direct manifest/provenance write grants were added.
An identical applied-plan retry is a no-op only if the recorded full final state
still matches; intervening staff edits cause a conflict.

Only authenticated receives explicit function execution; every entry point still
requires Developer+AAL2/live account state. Cafe admins may continue editing
existing products through 008 but cannot use creation/import/finalization.
Anonymous, guest and service-role execution is not granted. All new functions
have fixed empty search paths. Private schema API exposure is unchanged.

## Tests and preservation

Machine-readable evidence:

- phase-5i-sql-results.json: **60 installed-function SQL checks passed**, in a
  rollback-only transaction. One existing identity was temporarily exercised as
  developer, cafe admin, revoked, banned and deleted inside that transaction.
  No new Auth account or MFA enrollment was created. All 56 table fingerprints
  compared before/after the installed suite match, including Auth/MFA, products,
  options, order items/customizations/history, counters, tables and Storage.
- phase-5i-network-results.json: **8 bounded LOCAL integration checks passed**.
  Independent connections timed out on role revocation and ban writes while
  authorization locks were held; their transactions rolled back. Anonymous HTTP
  requests to both public RPCs returned **401**. Customer catalog remains 108
  products; /menu and /admin/products return 200.
- phase-5i-application-results.json: all 54 pre-existing data-table fingerprints
  and Storage file-byte hashes matched immediately before/after schema install.
  The additional migration-history entry is intentional. Products 108, images
  108, original orders 3, QR tables 8. No source data or counters were reset.
- SQL tests cover whole-batch failure rollback, late child collision, duplicate
  UUID/slug, malformed prices/options, arbitrary image paths, metadata creation
  denial for cafe admins, stale saves, direct-finalizer failure, idempotent retry,
  manifest tampering, production price-gate rejection and existing editing.

Existing no-record-mutation regression checks: six real restricted-connection
lifecycle checks and six offline connection/deadline/admission tests passed.
Six offline Workers experiment checks passed using the real local experiment
directory. The first sandboxed Workers attempt could not find its redirected
TEMP fixture; rerunning with the existing actual directory passed. These are
compatibility evidence checks, NOT a fresh workerd/TLS benchmark or hosted test.

Lint, typecheck and production build passed. No UI/runtime source changes were
needed. Targeted lint is rerun after final test/documentation changes.

## Limitations and next stage

- Developer/cafe-admin/MFA success/failure checks use database authorization
  fixtures, not new real password logins or newly issued AAL2 JWTs. Anonymous
  network RPC denials are real HTTP tests. No existing user's token was read.
- Full historical integration suites that create Auth accounts were deliberately
  not run; new SQL/HTTP checks avoid that prohibited side effect.
- No real catalog manifest is staged, no real import receipt exists, and no
  product's availability/archival flag has changed. Retained alternatives remain
  at their original current availability until a separately approved import.
- The LOCAL overlay must never be promoted to hosted Supabase. The isolation
  tests reject its schema/functions in the production migration directory.
- The executable import contract is a complete pinned entries[] plan, not the
  source-review JSON directly. The next approved installation must compile full
  current preimages, stable option IDs, desired final targets and reviewed image
  slots; recheck all 76/12/28/4 counts and expected versions before staging.
- Thirty source-review entries still require decisions or unavailable holds,
  including Cold Brew flavors, signature temperature, unusual sizes, identities,
  descriptions and 12 low-resolution crops. PDF prices remain unapproved.
- Storage is not transactionally coupled to SQL. Existing IDs can use authorized
  authenticated image replacement. New product objects require an explicit
  unavailable metadata-staging/upload/final-publication sequence and compensation
  journal; do not claim a SQL rollback restores uploaded bytes. No uploads were
  performed or signed-upload URLs issued here.
- Revalidate/refresh the private backup immediately before real installation.
  Never restore over current accounts or rewind queue counters as a shortcut.

The security foundation is installed and locally validated. Stop here for
separate menu-installation approval, with the above publication/review safeguards.
