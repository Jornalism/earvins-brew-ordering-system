# Phase 5N — operations requiring separate approval

Status update: the user separately approved LOCAL migration 011 for guarded empty-section removal. It is now applied and tested locally; the disposable empty section `sheshh` was removed through the authenticated Developer interface, with an audit event. Product creation expansion, permanent product deletion and empty-section customer metadata access below remain proposals only. No hosted changes were made.

## Why Add Product is paused

Existing migration 009 `create_catalog_product` is Developer/AAL2 only, validates atomic product/options/image metadata, and defaults unavailable/unapproved. It does not accept a detailed section, register the protected local publication manifest, upload bytes, or persist a UI idempotency receipt. The LOCAL manifest finalizer accepts only operator-staged immutable exact plans. Granting a browser permission to stage arbitrary plans would defeat this boundary. A client-side create → assign → register chain could leave partial state and cannot be described as atomic.

Propose a future separately numbered migration plus a separate explicitly LOCAL overlay (not auto-applied); migration 011 is now reserved for the approved section-removal operation:

- An existing authenticated Developer/AAL2 wrapper, safe empty search_path, current Auth/role locks from 009, RLS-preserving invoker path, validates complete closed input including active main category/section, all prices/options and fixed image slot.
- Calls 009 and assigns the section within one transaction. Stable request UUID + payload digest and Developer-scoped receipt make retries safe; changed payload with same key conflicts. Exact duplicate identity/slug rejects rather than merges; name similarity is a review warning, not proof of identity.
- New product always unavailable/unapproved. A separate explicit full-price-set confirmation is required before enabling sale. Image object is uploaded through ordinary authenticated Developer Storage rights after metadata creation, with resumable failure feedback; never signed uploads. Pending/missing bytes cannot enable ordering.
- No production local-test manifest grants. A LOCAL-only operator-controlled registration bridge must pin the exact newly created product state and audited receipt, not accept arbitrary manifest edits. Alternatively approve a durable production publication model separately and do not use local allowlist registration for normal creation.
- Test transactional rollback, stale/concurrent references, live ban/deletion/revocation, Owner/Admin and anonymous denial, exact retries, malformed options/prices, upload failure and no unexpected publication.

Until approved, the Developer Add Product button explains this blocker and creates nothing. It is not reported as a working product-creation form. Owner/Admin never sees it. The server explicitly refuses unimplemented create/delete actions; direct existing RPC security remains unchanged.

## Exceptional product deletion

No existing DELETE privilege/policy is granted. Propose a distinct audited RPC, not direct table DELETE or a broad RLS policy:

- Current Developer/AAL2 plus current Auth/role locking; typed exact product name, ID, expected version and one-use short-lived confirmation bound to actor and dependency digest; CSRF/origin checks at HTTP boundary.
- Require archived accidental/test draft, lock parent and dependent option/image/manifest rows in a deterministic order; serialize with creation/import/assignment/edit paths. Check *all* FKs and explicit protected references, including order items/customizations, audits, imports/plans/receipts (including JSON product IDs), financial records, protected manifests and configuration.
- Any retained dependency, incomplete inventory or uncertain identity rejects and recommends Archive. Do not cascade historical data. Today's installed 143 products are not deletion fixtures or candidates by default.
- Durable audit tombstone retains product identity/name hash, actor, reason, operation key and dependency proof, without permitting removal of retained audit history.
- Image deletion is not part of ordinary SQL. Deny whenever any product/reference remains; use an independently reviewed exact-object cleanup with version/hash checks and race protection. Do not expose Storage deletion broadly.
- A dependency-free disposable rollback fixture may test the new operation only after approval. Existing products must never be permanently deleted for verification.

## Exceptional section deletion / disabling

Migration 010 supports create/rename/order/active state. Approved migration 011 adds Developer/AAL2 exact-name/version-confirmed removal, live account authorization, locking, dependency checks and a protected audit tombstone. The UI exposes this as a secondary More action; any product (including archived or missing-image products) blocks deletion. No disabling UI or main-category structural changes were introduced.

The existing anon section SELECT policy evaluates private.is_staff(), but anon has no EXECUTE on that function (actual local REST response: 401 / PostgreSQL 42501). Do not grant broad staff-helper execution as a UI workaround. Customer sections are derived from the already-authorized local catalog, with no extra query or new privilege. All 16 populated sections work; brand-new empty sections are visible in admin only. Propose an independently reviewed active-section metadata read path, either a dedicated narrowly scoped function with fixed search_path and minimal columns, or separate role-specific SELECT policies that never evaluate staff authorization for anon. Production publication rules and inactive/empty behavior need review before applying such a migration.

Propose a separate Developer/AAL2 operation with live authorization, exact typed name/UUID/version, section lock coordinated with product-assignment locks, checks for active **and archived** products plus retained import/audit/configuration references, durable audit event, no reassignment/cascade. Prefer disabling unused sections with the same locked dependency check. Delete rejects uncertainty. Changing the seven main-category structure is outside this UI.

If atomic display-order swaps or case-insensitive database uniqueness are desired, review those constraints and locking in the same future proposal. Current database enforces exact unique names and unique integer sort positions; API/UI additionally reject existing case-insensitive names, but this is not a database guarantee against two differently cased concurrent direct RPC calls. UI reports name/order collisions rather than silently moving other sections.

Approval requested: design and rollback-test these narrowly scoped LOCAL operations before any application or hosted changes. No hosted authorization is inferred.
