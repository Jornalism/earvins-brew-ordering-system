# Phase 5R — LOCAL security and Workers Images results

Final verification: 21 October 2026, Asia/Manila. LOCAL only; no hosted access, deployment, paid activation, Git writes, account creation or credential changes.

## Outcome

Migration 013 and the main-application image adapters are implemented and locally validated. **Network hardening remains blocked; private deployment is not approved by these results.**

The user-confirmed Phase 5R QA archive was verified in the database after Docker Desktop restarted. The retained test product is a private draft, unavailable, archived and production-price unapproved. Totals are now 145 products and 145 associated images: the original 144 plus this one recoverable QA fixture. The customer catalog remains 112 published products in 16 sections.

## Backup, migration and preservation

A fresh private SQL/roles/Storage backup was restored into an isolated disposable database before migration. All 61 captured tables and 144 original Storage files were compared; the restore resource was removed without changing the working volumes. The backup pointer is in Git-ignored `tmp/phase5r-backup-current.json`; do not publish its private dumps.

Applied LOCAL migration `20261020001300_customer_catalog_visibility.sql`, with the reviewed LOCAL-only four-hold registration and restricted catalog-function overlay. Previously applied migrations were not edited. The hold registry has RLS and no browser modification grants. Restrictive product/option/image SELECT policies and Storage readability checks use shared publication/hold visibility. Checkout rejects held, unpublished, archived, unavailable and inactive-category products. Current staff/MFA checks continue to govern authorized management. Hold writes lock the parent product, coordinating with order creation. No broader role grants were introduced.

Final fingerprint verification preserved all 144 original product records and image bytes, 20 protected table fingerprints, three original orders and histories, eight QR tables, historical queue counters, existing Auth accounts/MFA and three credential files. Four identity holds remain. No orphan Storage objects were found. `qaPrivate=true` was verified after the user's archive confirmation. Credentials and raw Auth records are not included in reports.

## Network experiment: NOT resolved

The controlled CLI stop/start preserved the two named mounts, database fingerprints and Storage bytes. No reset, `--no-backup`, global firewall/DNS change or manual destructive recreation occurred.

The dedicated bridge has `com.docker.network.bridge.host_binding_ipv4=127.0.0.1`, and Supabase was started with that network. Nevertheless, this Windows Docker Desktop/CLI combination retained wildcard published bindings (`0.0.0.0` and `::`) for PostgreSQL 54322 and API/Studio/mail/analytics ports. Two self-addressed non-loopback probes were accepted. This is not an independent external-device LAN test. A subsequent ordinary Docker restart did not establish loopback-only bindings. Do not infer isolation from the bridge option alone.

Stopped this component before Docker-wide settings or unrelated services were changed. Separate approval is needed for either a reviewed explicit per-container host-binding procedure preserving existing named volumes, or Docker Desktop's global default-localhost setting with its effects on unrelated workloads assessed. Repeated speculative restarts are not recommended. Existing local services are healthy apart from the previously observed optional vector log-forwarder restart loop, which is not repaired by this phase.

Evidence: `phase-5r-network.json`. Reference: [Docker Desktop networking](https://docs.docker.com/desktop/features/networking/), [Docker published ports](https://docs.docker.com/engine/network/port-publishing/), [Supabase local development](https://supabase.com/docs/guides/local-development).

## Image processing integrated into the main application

Both new draft upload and existing-image replacement use a shared bounded preprocessing contract. The ordinary Next.js runtime retains Sharp. The isolated vinext configuration aliases only the image runtime module to the official Workers Images binding adapter; the Workers bundle does not contain native Sharp/libvips. No main UI components, package dependencies, photos or logos were replaced.

Controls: WebP only, strict RIFF/chunk validation, actual decoder validation, one nonanimated frame, 16-megapixel input ceiling, 1 MiB input/output limit, proportional fit up to 1600 pixels without enlargement, fixed preset `webp-fit-1600-q88-v1`, two processing jobs and a five-second deadline. A timed-out binding operation cannot be forcibly cancelled; its admission slot remains occupied until it settles. Failure produces a safe retryable error, not source disclosure or an unvalidated upload.

The five-minute byte cache holds at most eight entries/4 MiB, keyed by input SHA and preset, with same-input single-flight and defensive output copies. It caches neither authorization nor publication decisions. Staff/MFA and target checks occur before processing; authenticated Storage operations enforce live RLS again. No signed-upload delegation is used. Image delivery remains authorization-gated with ETag revalidation, rather than publicly caching private/unpublished bytes.

The real Developer/MFA browser session created the named QA draft and uploaded an existing authentic derivative through the complete LOCAL Workers application. Success feedback, refresh persistence and private visibility were observed. The user subsequently confirmed Archive; database and anonymous HTTP checks now confirm the archived private state. No permanent deletion was performed.

The official offline Images binding is low fidelity. Successful local decoding/resizing does not certify hosted quality, animation parity, availability, quotas, billing or Workers CPU/isolate-memory consumption. Transformations occur on upload/replacement, not on each customer image view; fixed presets and cached retries reduce repeated work. No paid plan was activated. Check the current [Images binding documentation](https://developers.cloudflare.com/images/optimization/binding/) and [Images pricing](https://developers.cloudflare.com/images/pricing/) before any separately approved hosted experiment.

## Validation

| Check | Result and scope |
| --- | --- |
| Migration rehearsal | 16 passed before application |
| Migration 013 SQL security | 24 passed; rerun after Docker restart |
| Anonymous HTTP privacy | 28 passed, including archived Phase 5R QA metadata/photo/catalog denial |
| Independent hold/checkout-style locking | 3 passed; rerun after Docker restart |
| Existing draft SQL checks | 41 passed earlier in this phase |
| Existing catalog/Owner/menu-section regressions | 86 passed before QA insertion; preserved original records rechecked afterward |
| Installed-menu checkout | 17 passed, rollback fixtures and negative HTTP tests |
| Node image contract | 6 passed |
| Existing image validator | 10 passed |
| Actual application processor in LOCAL workerd | 9 passed; low-fidelity official Images emulator |
| Next.js + vinext runtime smoke | 12 passed; rerun after Docker restart |
| Connection lifecycle | 6 mocked and 6 actual restricted-connection checks passed |
| Lint | Passed on final resumption |
| Typecheck | Passed on final resumption |
| Next.js production build | Passed on final resumption |
| Isolated vinext build | Passed earlier in this phase; nonfatal source-map/static-classification warnings |

Runtime smoke covers catalog counts, photo/ETag, unauthenticated admin API denial, real Table 5 QR resolution and cross-origin checkout denial in both runtimes. Existing production price approval, MFA, developer-only creation and authoritative historical order snapshots remain enforced.

Earlier authenticated browser checks exercised all 16 menu sections (counts sum to 112), keyboard-accessible navigation, product images, opening/cancelling an existing editor, and Developer draft creation/upload with persistence. No horizontal overflow was observed in that browser viewport. The final browser recheck/screenshot could not be completed: the browser security gate rejected the old error tab. No alternate automation was used to circumvent it. Fresh mobile/tablet screenshots and a new human Owner-session end-to-end run are not claimed; Owner permissions were tested using rollback-only SQL fixtures and the existing identity, not a newly created account.

The full legacy account-provisioning integration suites were not repeated because they create Auth fixtures/perform cleanup inconsistent with this phase's no-account-creation restrictions. The targeted checks above were used instead. GraphQL is unavailable locally (`pg_graphql` not enabled); it was not enabled and GraphQL privacy is not claimed as tested.

## Previously issued URLs and caches

Direct held Storage URLs and the customer image proxy now deny access, including supplied IDs and embedded metadata. Image/catalog ETag checks passed. Authorization is evaluated before private byte-cache use. Already downloaded bytes cannot be recalled.

Migration 005 still blocks new signed-upload issuance. Earlier version-specific evidence in `signed-upload-remediation-results.md` established a two-hour lifetime for the inspected local issuer/witness, not a universal historical or hosted maximum. No signed URLs were minted in Phase 5R. Previously issued signed upload/download capabilities are not claimed immediately revoked by RLS changes. A complete historical issuance/configuration inventory is unavailable; review any outstanding capability expiry before hosted approval.

## Exact application, migration and tooling changes

Modified:

- `scripts/backup-complete-menu.mjs`
- `scripts/test-draft-image.mjs`
- `src/lib/admin/local-draft-image.ts`
- `src/lib/admin/product-draft-routes.ts`
- `src/lib/admin/server.ts`

Added:

- `supabase/migrations/20261020001300_customer_catalog_visibility.sql`
- `supabase/tests/customer_catalog_visibility.sql`
- `src/lib/admin/product-image-contract.ts`
- `src/lib/admin/image-runtime.ts`
- `src/lib/admin/workers-image-runtime.ts`
- `src/lib/admin/product-image.ts`
- `src/types/cloudflare-images.d.ts`
- `scripts/phase5r-security.mjs`
- `scripts/local-supabase-loopback.mjs`
- `scripts/phase5r-image-adapter.mjs`
- `scripts/prepare-phase5r-workers.mjs`
- `scripts/test-phase5r-privacy.mjs`
- `scripts/phase5r-image-probe.mjs`
- `scripts/test-phase5r-workers-images.mjs`
- `scripts/test-phase5r-node-images.mjs`
- `scripts/test-phase5r-runtime-smoke.mjs`
- `scripts/test-phase5r-hold-locks.mjs`
- `scripts/verify-phase5r-preservation.mjs`
- This report and the `docs/phase-5r-*.json` evidence files.

The isolated existing Temp Workers experiment received disposable source/public copies and Vite/Wrangler Images-binding configuration, not hosted credentials. Private backup/preservation pointers remain under ignored `tmp/`. An exact disposable Windows SQLite cleanup retry was needed and completed; no business data was removed.

## Remaining approvals and next action

1. Approve a narrowly reviewed persistent localhost-binding solution before further network changes. Current wildcard bindings remain a security blocker.
2. Reopen the local Product Management page for a final visual screenshot/manual check; browser policy prevented the automated final recheck.
3. Hosted Workers Images behavior, actual per-request CPU/memory, distributed abuse protection, hosted least-privilege provisioning, outstanding signed-capability review and owner price/identity confirmations remain separate deployment gates. No public checkout or private deployment is authorized by local success.

The rebuilt ordinary website is available at `http://127.0.0.1:3002/menu` and `http://127.0.0.1:3002/admin/products` while its local server and Docker Desktop remain running.
