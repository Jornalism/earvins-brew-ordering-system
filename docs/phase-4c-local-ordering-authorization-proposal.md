# Phase 4C — Stage 1 authorization proposal

Status: **Stages 1–2 implemented after approval in the subsequent “Continue Phase 4C” request.** See `phase-4c-customer-ordering.md` for actual design, tests and limitations. The original proposal below is retained as the approval record, not current implementation status.

## Why work stops here

The Phase 4C request explicitly requires stopping if local test ordering needs a database security or privilege change. Inspection confirms that it does:

- Migration 006's `approved_order_item_price` trigger rejects every unapproved/test-placeholder product, independently of price amount or availability.
- The existing server login can assume only `earvins_guest_server` and execute exactly guest-session creation, protected order placement and owned-order retrieval. Runtime audits deliberately reject additional roles/functions.
- The 108 catalog products were initialized unapproved, explicitly marked as test placeholders, and unavailable. Merely enabling their availability cannot make checkout succeed.

Do not mark these prices owner-approved just to run tests; do not disable triggers, use service-role requests, forge MFA claims, set a caller-controlled session variable or add an environment-only bypass. None of these is an acceptable integration shortcut.

No database changes, role grants, credentials, frontend routes/components or banners were modified for this proposal. No Stage 2–5 work has begun.

## Proposed architecture: a separately installed local test overlay

Keep migrations 001–006 unchanged. Put the local test installation SQL/provisioning in a clearly separate directory such as `supabase/local-only/`, **outside** the production migration discovery path. No automatically applied, general-purpose production migration should enable test-price ordering. If shared metadata later requires migration 007, prepare a separate inert-by-default migration for approval; it must not grant or enable the test exception.

The overlay would provide:

1. **Persistent internal order classification.** New orders default to production classification. Local orders carry an immutable `local_test` classification and catalog provenance. Classification is assigned only by the protected local entry point, never accepted from the browser. Existing orders/history are preserved. Staff/developer reports identify/filter local orders; customer DTOs omit internal test annotations. Exactly five existing statuses remain unchanged.
2. **An explicit local product allowlist.** Eligibility is distinct from owner price approval. Initially it may reference the approved development manifest's 108 IDs, with the 42 review flags retained and P024 excluded. Stock/archival/category checks still apply; test eligibility never overrides Sold Out, archive state or an inactive table. A deliberate local setup operation may enable local catalog availability without approving prices. Eligibility must bind to current local provenance and remain configurable as prices/options are edited during testing; it must not simply assume every PHP 1 product is eligible.
3. **A separate least-privilege local test login/NOLOGIN capability role.** It gets no table CRUD, admin privileges, BYPASSRLS, staff-role assumption or approval permission. Its narrowly scoped workflow functions enforce sessions/ownership and authorize the local order channel. The existing production-mode guest login and its three-function whitelist remain unchanged. Credentials would be generated outside SQL and stored only in a separately approved, server-only, ignored local configuration, never `.env.local` or `NEXT_PUBLIC_*`.
4. **A protected local order entry point.** It keeps database-authoritative product/option prices, QR validation, atomic Manila queue allocation, guest limits, challenge policy, idempotency and immutable snapshots. Channel cannot be changed through retries; a retry cannot return an order created under the wrong channel. Common workflow logic must remain private and inaccessible to browser roles. Exact function signatures and grants will be reviewed/tested before installation.
5. **A narrow local write-guard exception.** A test order is permitted only when all of its immutable local classification, verified restricted login/capability and live product eligibility checks agree. Every other order retains migration 006's approval requirement. Security-definer context alone is not evidence of the original caller: the implementation must check the original authenticated database login/capability, not trust `current_user` inside a definer function. No custom GUC, request header, JWT user metadata, QR ID, product ID, PHP 1 price or caller-provided boolean can activate the exception.

The existing 006 trigger means adding a separate local function alone is insufficient: the local installation would also need an explicitly reviewed, narrowly scoped extension of the **local** order-item guard. The production guard definition in migration 006 remains unchanged. This is the precise security-boundary change requiring approval; it must not be described as already implemented.

## Preventing activation in hosted environments

- Installer verifies the local Docker named-pipe context, exact running project database container and local migration history, and refuses a hosted project link or caller-supplied remote target. It installs only through the verified local container/loopback environment, never `db push`.
- The application selects test mode only through server-only configuration that strictly validates loopback database/API/origin endpoints, the intended restricted login and the installed capability fingerprint. Missing/mismatched configuration fails closed. Browser inputs cannot select mode or target.
- Local-only SQL and login provisioning are excluded from the production migration/deployment process; production builds/configuration must reject local test configuration. CI/release checks must assert this, rather than rely only on a comment or `NODE_ENV` (local Next.js production builds are also used for tests).
- A clean production installation has no local test capability, no local login grants and no reachable local test entry point. Normal protected checkout continues to reject unapproved products even if a copied product happens to cost PHP 1 or is available.
- These guarantees cover supported deployment and application credentials. No database design can make a test mechanism impossible to recreate by a deliberately privileged database owner copying and applying arbitrary SQL. Do not claim protection against a trusted owner who intentionally overrides the installation boundary. Require an explicit production deployment audit and never promote a full local database dump containing test overlays/data.

## Required validation before connecting the customer UI

- Production-mode guest login rejects all unapproved products before and after overlay installation.
- Dedicated local login can order allowlisted, available local products at PHP 1 without altering their approval/placeholder flags.
- Anonymous/authenticated browser RPC, forged request fields/headers/GUCs, the normal guest login, non-allowlisted products and revoked local capability cannot activate test mode.
- Local HTTP mode rejects hosted/missing/mismatched configuration; a production artifact/configuration cannot select it. Local-only SQL is absent from the production migration/release bundle.
- Unavailable/archived products, invalid/inactive/rotated QR identifiers and unauthorized guest access are rejected.
- Retries, reconnects, channel-conflicting idempotency keys, rate limits and independent concurrent/midnight queue submissions remain safe.
- Local order classification is immutable, preserved with historical prices and not returned as a customer-facing test banner.
- Existing SQL, restricted-login, Auth/MFA/Storage and HTTP suites still pass. Include both production rejection and local acceptance in automated tests; retain disposable-fixture cleanup without rewinding queue counters.

Existing migration 006 and real local orders must not be modified until the proposed design and privileges are approved. Any failed security test stops integration.

## Subsequent bounded stages — not started

2. **Customer integration:** local catalog/table APIs, original photos/design, image-free customization/cart/order pages, durable cart/idempotency state, cookie/CSRF guest submission and owned-order polling/recovery. Remove mock/demo/review banners from normal customer pages only when the functional path is ready. Keep unverified options disabled. Internal review annotations must not become invented customer product names; preserve source-supported names and retain annotations internally.
3. **Admin authentication/product editing:** real local Auth login/TOTP, server-side live role checks, existing-product editing, authenticated image replacement without signed uploads, archive/restore and availability. Café staff cannot insert/permanently delete products. Implement explicit owner-price review/approval using the existing revision-safe RPC; editing a price alone does not approve it. Expose launch readiness only to authorized staff/developers.
4. **Admin order processing:** read actual local orders; use authorized transition/cancellation/refund functions with optimistic expected status, exactly five statuses and counter payment/pickup. Segregate internal test reporting from production reporting.
5. **End-to-end validation:** real QR-to-order-to-MFA-admin-to-customer-status flow; price edits versus historical snapshots; invalid checkout/cancellation; reconnects/idempotency/concurrency; existing regression suites, responsive browser checks, lint, typecheck and build. Report results after each stage.

## Other known readiness concerns

The previously verified local PostgreSQL port is published on all interfaces; loopback hardening remains a prerequisite for shared/untrusted-network use. Do not expose the test server through a tunnel or deploy it. The old upload identity remains banned, role-less and session-less solely for Storage ownership; no usable admin account/UI was provisioned by catalog initialization. Real local administrator setup needs a separate safe interactive handoff during Stage 3, without printing passwords or MFA secrets.

## Approval requested

Approve implementation and LOCAL testing of the separate test capability, immutable internal test classification, product eligibility allowlist, narrowly scoped local guard extension, and dedicated restricted local login/provisioning. Preserve the production path and migration 006 unchanged. No hosted operation or deployment is included.
