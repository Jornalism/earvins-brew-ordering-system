# Phase 5O — Developer Add Product security preparation

20 October 2026, Asia/Manila. **Proposal only; approval required before implementation/application.**

This phase changes documentation only. No migration, permission, UI, catalog, Storage object, account or credential was changed. YouTube-style navigation stays intact. No permanent deletion is implemented or authorized.

## 1. Verified current implementation

Source review: migrations 002–011; LOCAL customer-ordering/import/section overlays; `src/lib/admin/server.ts`; Developer controls in `live-admin.tsx`; existing catalog security evidence. Prior reports describe earlier catalog states and are not treated as current counts.

A fresh, explicitly READ ONLY transaction against the guarded LOCAL Docker database confirmed:

| Check | Current result |
| --- | --- |
| Applied migrations | 001–011 |
| Products / image metadata | 143 / 143 |
| Orders / café tables / detailed menu sections | 3 / 8 / 16 |
| Product RLS | Enabled |
| `create_catalog_product(jsonb,jsonb,jsonb,jsonb)` | SECURITY INVOKER; empty search_path |
| Creation RPC EXECUTE | authenticated yes; anon, guest-server and service_role no |
| Live Developer guard | Checks AAL2, actual ban/deletion state; locks Auth/role rows |
| authenticated product DELETE | Not granted |
| authenticated LOCAL manifest schema usage / INSERT | Neither granted |
| Product-image bucket | Private; WebP only; maximum 1,048,576 bytes |

EXECUTE for authenticated is **not** permission for every authenticated user to create products. Migration 009 calls `private.lock_catalog_developer()` before/after creation, and existing INSERT RLS requires Developer. The guard reads the current Auth and role rows, rejects anonymous/banned/deleted/inactive/revoked accounts and requires AAL2. Owner/Admin (`cafe_admin`) cannot satisfy it. No browser-supplied role or actor ID is authoritative.

009 already creates a product, all options and its fixed image-metadata slot atomically, initially unavailable and price-unapproved. It validates closed payloads, active main category, bounded amounts/text/options, UUID/slug collisions and duplicate normalized option labels. It does **not** attach a detailed section, allocate retry receipts, upload bytes or register a LOCAL customer-catalog manifest.

The current UI Add Product button opens an explanation, not a working form. `/api/admin/create-product` rejects Owner/Admin with 403 and currently stops Developer with `SECURITY_APPROVAL_REQUIRED`. Existing image POST uses Storage **update**, so it is not a new-object upload operation. Migrations 003–005 already permit Developer authenticated initial upload to an existing fixed metadata slot and block signed-upload delegation; Owner/Admin may replace existing objects, not create arbitrary slots/products.

### Important visibility gap

The installed `products_public_read` policy checks non-archived product + active main category, **not availability or price approval**. Related image-read logic has the same distinction. The protected LOCAL app catalog additionally requires its manifest registration, but that does not make a new unavailable product private from direct REST/Storage requests. A secure private draft needs a persistent database visibility gate. Merely hiding a new row in React is insufficient.

## 2. Recommended scope and lifecycle

Recommended first implementation: **Create draft → Upload/verify photo → Saved draft**, with no automatic publication, availability or price approval. A completed Add Product form creates a real admin-editable product; it is deliberately not yet customer-visible/orderable.

Publishing to the LOCAL customer catalog is a separate explicit Developer step requiring the separately approved registration boundary below. Price confirmation remains an independent authorized staff action through the existing complete-price-set Save workflow. Publication, availability, image readiness and price approval must not be treated as interchangeable flags.

Proposed persistent `catalog_publication_state`: `draft` / `published`. These are product lifecycle values, **not additional order statuses**. Keep exactly the existing five order statuses.

- Every future product INSERT, including direct 009/direct REST insertion by a Developer, is forced to draft by a database trigger. New rows remain unavailable and unapproved.
- Anonymous and ordinary nonstaff reads of draft product metadata, options and image bytes are denied. Verified active staff can view/edit drafts through existing staff policies.
- A draft cannot be ordered even if someone separately sets availability or explicitly approves its prices. Enforce this at the protected order-item/database write boundary, including LOCAL order paths.
- Only the reviewed Developer publication operation may transition draft to published. Browser UPDATE/INSERT payloads cannot forge this field.
- Existing installed products must not be republished, repriced, archived or registered by this migration. Capture a fresh snapshot and explicitly backfill their lifecycle marker to preserve the exact pre-change visibility set; verify before/after API results and all held/archive states. This is a schema-marker backfill, not price approval or a catalog import. Do not default all existing products to draft or infer publication from availability.
- Existing public-read exposure of retained unavailable products is a separate known issue. Do not silently change their identities or publication registrations as part of this backfill; list any proposed visibility tightening for explicit review.

This draft/publication policy is a proposed business/security default, not an already approved change. If drafts are intended to be publicly readable instead, obtain that explicit decision before removing this safeguard from the design.

## 3. Exact proposed database work — migration 012

Suggested future filename: `supabase/migrations/20261020001200_developer_product_drafts.sql`. **Do not create/apply it as executable SQL until approved.** Do not edit migrations 001–011.

1. Add the protected product lifecycle marker and an INSERT guard forcing both `catalog_publication_state='draft'` and `is_available=false`, regardless of caller-supplied values. Existing 006 also forces approval false. Maintain existing staff edit rights; no authenticated column UPDATE grant for lifecycle/approval/provenance fields.
2. Amend product/option/image public-read predicates and `private.image_readable` so draft visibility is enforced consistently. Preserve live staff/AAL2 checks, private bucket, MIME/size, signed-upload blocking and deletion denial. Use role-specific/minimal predicates; do not grant anonymous access to staff authorization helpers as a shortcut.
3. Add an independent draft rejection check at order-item insertion, retaining the existing price-approval trigger unchanged in meaning. LOCAL checkout must also reject drafts before its existing manifest-scoped test-price exception. Published existing test products retain their established LOCAL behavior; production still requires approved, non-placeholder prices.
4. Add private RLS-enabled creation-request and immutable creation-event tables. Proposed request fields: actor UUID, request UUID, canonical payload digest, database-generated product/option IDs, initial normalized snapshot, image-slot expectation and timestamps. Unique `(actor_id, request_id)` and unique product identity; bounded requests. Audit contains no passwords, JWTs, TOTP secrets or image bytes. No browser, guest or service-role table writes, schema usage or general receipt enumeration.
5. Add `public.create_product_draft(p_request_id uuid, p_payload jsonb) RETURNS jsonb`, SECURITY INVOKER with empty search_path. Require `private.lock_catalog_developer()` first/last; validate the entire closed payload, active main category and active detailed section, then call existing 009 and assign the section in the **same** transaction. Return ID, current version and safe draft status, never privileged credentials.
6. A narrowly scoped private SECURITY DEFINER receipt helper may reserve/read the caller's request and generate IDs. It must independently enforce live Developer/AAL2, derive actor from `auth.uid()`, validate its entire input, compute canonical digest in the database, use fixed object names and mutate only its own request/audit rows. No arbitrary SQL, role selection, product IDs to overwrite or general manifest writer. Its effects roll back with the invoker RPC on any failure. This is an explicit privileged helper requiring review, not an RLS bypass concealed in application code.
7. Same actor/key + same canonical request returns the existing draft/ID after live authorization and integrity checks. Do not recreate or overwrite later staff edits. Same key + different request returns 409; mismatched identity/slug returns conflict. After a lost response, retrieve the recorded outcome instead of issuing a new key. New product/option IDs are database-generated once and retained across retries. No blind upsert/slug suffixing/merge based on a similar name.
8. Lock authorization rows, the request key, relevant existing product (on retry), main category and section in a documented consistent order compatible with 008–011. Use transaction-local bounded statement/lock timeouts. Test races with section removal, deactivation, edits, ban/revocation and concurrent same-key requests. Row-lock rechecks, not cached JWT role claims alone, define authorization. An already authorized transaction may finish before a waiting revocation commits; do not promise retroactive cancellation.
9. Revoke default PUBLIC function EXECUTE before any explicit grant. Public wrapper EXECUTE only to authenticated; every path still checks Developer/AAL2. Minimal private helper execution only where required, with its own identical guard. No new product INSERT/DELETE grants, service-role access, role memberships or guest-login capabilities.

The receipt helper must not let a caller assign themselves Developer or modify `user_roles`/Auth. If implementation needs such access, stop; it is outside this proposal.

**Compatibility condition:** forcing new inserts to draft affects future batch-import publication too. Before applying 012, prove that existing read/edit/order workflows remain unchanged and that old import/finalizer paths cannot evade the new marker. Do not add an implicit legacy-import bypass. A future actual import may require a separately reviewed publication update; no import is authorized now.

## 4. Backend endpoints and image sequence

Proposed actions inside the existing LOCAL-only `/api/admin/[...path]` boundary:

| Action | Purpose | Authorization / constraints |
| --- | --- | --- |
| POST create-product | Invoke atomic draft RPC | Current Developer + AAL2; existing Origin, same-site, custom-header and JSON-size guards |
| GET product-creation?requestId=… | Resolve the caller's request after interruption | Same live authorization; UUID is not ownership proof; no-store |
| POST product-initial-image | Upload to that draft's derived fixed slot | Developer + AAL2; valid creation receipt; bounded body; no arbitrary path/upsert |
| POST finish-product-setup | Verify upload and show completion | Developer + AAL2; expected product/object version; no automatic publication/approval |

No action accepts trusted role, actor, approval flags, lifecycle state, manifest hash, bucket name or arbitrary Storage URL from the browser. Enforce allowed method per action and reject unsupported verbs. Keep the current limits and add bounded per-Developer creation/upload limits without removing the shared 240/minute admin guard. Production-distributed limiting remains separately scoped; do not trust forwarded client-IP headers or invent a per-process distributed guarantee.

Upload happens **after** the draft and fixed metadata slot exist, using the authenticated staff session and `storage.upload(..., {upsert:false})`. Path is always `products/<receipt product UUID>/main.webp`, derived from database state. Existing image replacement remains the existing authenticated update path for staff. Owner/Admin cannot perform initial creation/upload simply by calling these endpoints directly; Storage RLS provides an additional check.

Validate actual WebP content, decoded dimensions/resource bounds, MIME and <=1 MiB, not merely extension or a RIFF header. Reject remote image URLs, SVG and arbitrary files. Reuse a suitable free local validator after checking future Workers compatibility; do not silently introduce a native-only production dependency. Server computes content hash and verifies the authenticated download; a browser's “upload succeeded” boolean is not evidence. No secrets, signed-upload URLs, user-supplied original filesystem paths or file contents enter logs.

PostgreSQL and Storage are **not one transaction**. SQL rollback does not undo a successful object upload. On upload failure retain an unavailable private draft with a retry message. If an object already exists, verify its version/hash and recorded request; identical bytes are a safe retry, different bytes require the existing explicit replacement path, never an accidental overwrite. Revalidate session/MFA/account status on every step. Object metadata alone is not proof of byte integrity; authenticated readback/decode/hash is an application check, and publication must fail if it cannot complete. Concurrent authorized replacement invalidates the verification/version and requires re-verification.

No automatic DELETE cleanup or account creation. Abandoned drafts remain identifiable and can be archived. Retained objects stay private; cleanup requires a separately approved exact-object plan. Use private/no-store responses, and preserve existing image ETag/version invalidation behavior when a later verified replacement occurs.

## 5. LOCAL catalog registration — separate optional approval

Creating an admin draft does not register it in `local_ordering.products`. The existing immutable bulk-manifest machinery is intentionally not a browser staging API. Do not call a database owner/service role from Next.js or grant authenticated direct LOCAL manifest writes to make a new product appear.

Recommended initial default: **leave registration operator-reviewed**. After draft/image review, the developer can prepare an exact single-product pinned publication plan through the existing LOCAL operator workflow, subject to the new lifecycle gate. This phase does not approve executing that plan.

If a fully self-service Developer “Publish to LOCAL test menu” step is desired, approve an additional **explicitly LOCAL-only overlay**, not a hosted migration. Proposed file `supabase/local-only/individual-product-publication.sql`:

- Add private immutable publication-review receipts, created from the actual current draft/options/image state, bound to a live Developer, creation request and expected versions. Never accept an arbitrary final-state document as already approved.
- A narrowly scoped guarded helper accepts a review/request identifier only, locks/recompares the pinned complete state, validates the existing object metadata and requires application readback verification. It registers **only that one new product**, sets its lifecycle marker, updates only its pinned provenance and writes an audit event atomically. Any concurrent edit/version mismatch rolls back. Byte-level verification remains the server/Storage boundary described above, not a claimed SQL capability.
- A later staff edit must not be overwritten on retry. Require a renewed review of that product; do not issue another product creation request. No older import receipts/manifests, other product IDs or held products can be changed.
- Publication still leaves availability false and production-price approval false. Enabling sale is separate. Price approval requires the existing full-price-set confirmation; it is never inferred from PHP1, a publish click, an image upload or Developer role.
- Local-test allowance remains confined to the existing dedicated LOCAL login/channel; no hosted deployment bundle or migration contains these helpers/grants. Add checks rejecting accidental inclusion. No extra guest/direct table grants.

This is a new security boundary and needs separate approval in addition to migration 012. The image/SQL separation and any trusted verification-record mechanism must be reviewed in executable form before applying it; if a safe verification mechanism needs another server privilege, stop and propose the exact grant rather than using an administrator.

## 6. Proposed Add Product form

Developer-only form using existing admin editor typography, spacing, rounded controls and responsive layout; keep the current category navigation component untouched. Owner/Admin continues to see the contact-administrator message, not a creation route. The server and direct RPC/RLS remain authoritative even if controls are revealed manually.

- Name (required, 1–160 trimmed characters), description (optional, <=2000).
- Existing active main category and detailed menu section selected by UUID. No new category/section creation through this form. The seven main categories and 16 detailed sections are different fields; do not infer the main category from a photo or ambiguous section name.
- Base PHP price (required, no implicit PHP1), precision two decimals and current supported range 0–1,000,000. If free items should be forbidden, obtain that business decision rather than changing the existing zero-price rule silently.
- Optional ordered size rows: label, full unit PHP price, active flag. Optional ordered sweetness rows: label, active flag; the current schema has no sweetness surcharge. Maximum 50 of each; reject duplicate normalized labels and invalid/colliding IDs. No invented required drink options or new option types.
- WebP image chooser/preview with visible 1 MiB limit; no original-file mutation. Require a valid image before “setup complete,” while permitting a retryable private draft after an interrupted upload. Alt text may default to the entered product name for accessibility, editable within 200 characters.
- Save draft, progress/retry, field-level validation, explicit success (“Saved as unavailable draft”), recoverable session-expiry/409 messages and focus to the first invalid field. Disable duplicate submission while busy; preserve the same request UUID across retries. A retained request ID is not a bearer credential.
- No availability or price-approval toggle in Create. Later existing Edit → Save provides explicit complete-price confirmation; Archive/Restore remains the normal removal mechanism. No permanent Delete button in this implementation.

## 7. Required tests before any local application

Prepare tests after approval; **none of the proposed new-function tests are claimed to have passed yet**.

1. Developer AAL2 success; anonymous, guest, unprivileged authenticated, Owner/Admin and Developer AAL1 denial through HTTP, direct RPC and direct table requests. Existing JWTs after ban, deletion and role revocation must fail. No spoofed actor/role/payload claims.
2. Exact same-key retry and lost-response recovery; changed-payload conflict; two independent simultaneous connections return one product/one option set/one receipt. A later staff edit is preserved, not silently reverted.
3. Missing/inactive category/section; section removal/deactivation race; UUID/slug collisions; normalized option duplicates, foreign option IDs, malformed decimals and payload overflow. Full SQL rollback, including receipts and audit staging, on late failures.
4. Creation through every permitted path starts unavailable/unapproved/draft. Direct approval/state/manifest injection fails. Anonymous REST, option reads, image GETs, conditional-cache requests and direct Storage requests cannot read new drafts.
5. Setting availability or approving prices alone cannot order a draft. Production rejects unapproved/placeholder prices; the established published LOCAL test catalog still works with authoritative totals, ownership, idempotency and queue allocation.
6. New Developer upload succeeds only at its exact valid slot. Owner/Admin initial upload, arbitrary path, signed-upload issuance/reuse expectations, unauthorized deletion, revoked uploads, invalid WebP/MIME, oversized/decompression-bomb input, stale image version and differing-byte retries are rejected. Document existing signed-token expiry limitations; do not claim retroactive revocation.
7. SQL success + upload failure, upload success + interrupted response and expired session between steps leave a recoverable private draft, not a duplicate or a publicly visible partial product. Cleanup does not delete existing objects.
8. Existing staff name/price/options/image editing, archive/restore, historical snapshots, MFA, table QR operations and single-row navigation still work. Browser checks at 320/375/390/768/1024/1280/1440; search and category selection unchanged.
9. Compare all protected table fingerprints and Storage hashes before/after rollback fixtures; preserve 143 installed products/images, original three orders, eight tables, counters and Auth/MFA. Use disposable rollback fixtures or an isolated restored copy; no permanent new Auth account or database reset.
10. Lint, typecheck, production build and relevant LOCAL HTTP/SQL/browser suites. Supabase-specific initial Storage API checks need a separately approved disposable-data run; SQL-only fixtures do not certify Storage bytes or real MFA login.

This preparation used source inspection and read-only live catalog/grant queries only. No feature or destructive tests were run. Lint/build were not repeated for this documentation-only change; the previous navigation build evidence remains separate, not evidence that the proposed feature works.

## 8. Permanent product deletion — separate proposal, not implementation

Archive is primary. Product/child-table `no_delete` triggers, RESTRICT foreign keys and Storage delete guards are currently deliberate barriers. Adding a Developer DELETE policy alone would be both insufficient and unsafe.

Future approval would need a separate migration and threat review: Developer/AAL2/live account locking; archived accidental/test draft only; expected version; typed exact name; short-lived one-use confirmation bound to actor/product/dependency digest; transaction/advisory locks coordinated with order creation, editors, import and publication. Recheck every SQL FK and retained JSON reference, including order items/customizations, price/history/refund records, manifests, imports, receipts, audit and configuration. Unknown dependency or uncertain identity blocks deletion. Never cascade historical records or globally disable triggers.

Retained audits/creation receipts must not be deleted to make a product eligible. Under this conservative rule many new or imported products will be permanently ineligible; show Archive rather than promise deletion will work. Any alternate policy allowing a retained tombstone to reference a removed accidental draft requires an explicit additional retention decision, never an automatic audit exemption.

If a dependency-free case is eventually authorized, define an unforgeable one-operation context checked by the existing deletion guards; a browser-set GUC alone is not authorization. Remove only reviewed disposable child rows in the same transaction, retain a durable independent audit tombstone and prevent identity reuse. No broad authenticated DELETE grants. Storage byte cleanup is separate exact-object/version/hash work, not a SQL cascade or a widened Storage policy. No current product is a deletion candidate in this phase.

## 9. Approval requested / next step

Approve separately:

**A.** Prepare, rehearse and (only after tests pass) apply LOCAL migration **012** for atomic Developer draft creation, private idempotency/audit receipts, database-enforced draft visibility and draft checkout rejection, plus the corresponding form and authenticated initial-image routes. Approve the stated lifecycle/backfill policy explicitly; existing catalog behavior must remain verified.

**B. Optional later.** The narrowly scoped LOCAL one-product publication/manifest overlay. Without B, Add Product saves a private admin draft and publication remains operator-reviewed. No automatic local test-price registration is inferred from A.

**C. Not included.** Permanent product deletion, Storage cleanup, hosted permissions/migrations, deployment or new accounts. These remain disabled and require their own approval.

Stop here. No executable migration 012, new grant or implementation was applied during preparation.
