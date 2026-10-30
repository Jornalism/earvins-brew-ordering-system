# Local production preparation — 25 October 2026

This package is local preparation. Checkout remains disabled. No hosted operation is authorized by this document. a05 remains AMBIGUOUS; n402 remains UNRESOLVED; r404 remains BLOCKED. Historical orders and security evidence are not test fixtures.

## Recovery boundary

The existing n402 archive is metadata only. Preserve it and its consumed marker. The existing r404 protection/restore gate is unresolved; a new synthetic drill does not repair either historical result.

`production-fixture.mjs` uses the existing installed PostgreSQL 17 image by its resolved image ID, a fresh labeled container, `--pull never`, no network, no published ports, read-only root and tmpfs only. It never loads `.env`, connects to the persistent Supabase container, or reads existing orders. `test-launch-local.mjs` exercises all 14 production baseline entries with managed Auth/Storage stand-ins, then dumps and restores only its own synthetic database. Schema functions, ACLs, RLS, policies, rows, foreign keys, idempotent retrieval and new sequence/queue allocation are checked. Test container removal verifies its exact label and isolation before removal.

The stricter drill found a raw restore discrepancy in identity-sequence owner ACLs. Keep that finding: data restore alone did not prove exact permission preservation. `fixtureSequenceOwnerPlan` prepares only the exact missing postgres owner privileges and rejects all nonowner grant differences, unknown schemas/names and extra privileges. The plan is applied solely to the disposable fixture, then all ACLs/functions are compared again. This is no permission change on a real database and no approval for production repair. The production restore must carry an independently pinned privilege inventory and review any drift; neither an owner-normalization assumption nor a successful pg_restore exit suffices.

Future real recovery must separately approve and prove all these coverage groups:

- Public schema/migrations/functions/RLS/grants and private workflow/security settings/audits.
- Orders, items, customization/name/price/table snapshots, status and refund/payment history; retain relationships to actors and products.
- Products, categories, sections, size/sweetness options, image slots, price approvals/revisions/history, publication and identity holds.
- Tables and their existing QR tokens (never regenerate tokens during recovery), daily queue state and all associated identity/sequence positions.
- Guest session hashes, expiry/revocation, request/idempotency payloads and rate events required to safely replay uncertain orders. These contain sensitive pseudonymous information and require encrypted restricted storage.
- Auth UUID dependencies for staff/payment/refund/history. A public/private dump alone cannot reconstruct managed Auth users/MFA. Approve a supported managed Auth recovery/reconciliation procedure separately, preserving exact UUID relationships and fresh AAL2 verification; do not silently substitute dummy users or replay Auth/MFA tables into a live project.
- Private Storage metadata AND separate actual image bytes, bucket/path/product mappings, byte counts and SHA-256. A SQL dump contains no image bytes. The synthetic byte-contract test is not a provider Storage recovery drill.

Require one consistent DB snapshot, an exclusive catalog/image change window or independently verified no-change inventory, matching migration hashes, archive TOC/payload validation, encrypted V: plus restricted ACL/device/reparse checks, and an independently protected off-PC copy with an owner-controlled key recovery plan. No plaintext staging, tokens/passwords/connection strings in logs, or unapproved sensitive export scope. `recovery-contract.mjs` verifies supplied file/image hashes, snapshot bindings and completeness assertions; its booleans are a contract, not independent proof of encryption or offsite recovery. A future approved exporter must supply independently verified evidence.

Restore only to a new protected isolated target. Compare record counts/fingerprints, FKs, totals, immutable histories, queue maxima/sequences, migration definitions and privilege/RLS inventories. Reconcile orders/payments newer than the recovery point before any customer cutover. Never reset live queues, replace live tables, delete financial history or restore dummy fixture Auth rows. Proposed RPO/RTO and retention require café approval and a timed real drill; neither is established by this synthetic test.

## Minimum real launch menu and eight tables

Reuse `deployment/catalog-transfer/manifest.json` (112 candidates, including 76 flagged placeholders). That snapshot is not owner price approval. Keep the source and excluded/archived candidates unchanged. Choose only a few launch products; for each confirm the exact existing ID/name/category/section, image SHA-256/description, availability, base price, all active size prices and permitted sweetness choices. No inferred sizes, ingredients or prices.

`launch-catalog.mjs` accepts a hash-bound owner decision and builds only the selected subset plus required categories/sections. Its injectable `stageLaunchCatalog` reuses `transferDrafts` with an optional validated list of IDs; unselected products are untouched. All staged records remain unavailable, unapproved drafts. Original full-manifest validation, insert-only conflict refusal, AAL2 transport admission, image hashing and no automatic retry remain. The existing live transfer CLI was not expanded or executed; future live invocation needs a separately reviewed execution package, bounded private input, current approvals and explicit signout boundaries. The old CLI's credential/signout behavior is not approved for reuse by this report.

Owner decision input shape (no real decision has been populated):

```json
{"version":1,"projectRef":"yzcyhxokibfyprpbkrkv","sourceManifestSha256":"EXACT_EXISTING_SOURCE_HASH","products":[]}
```

Each selected product decision must provide: `id`, `ownerApproved: true`, exact `name`, `categoryId`, `sectionId`, `imageSha256`, `description`, boolean `available`, decimal-string `basePrice`, `optionsApproved: true`, complete `sizes: [{id,price}]` and `sweetnessIds`. At least one selected product must be available. The planner rejects placeholder prices, missing reviews, changed source/images, duplicates and unknown fields before any injected transport. Approval of a data selection does not authorize its upload/import/publication.

Future draft staging → verified image upload → existing optimistic-version price approval RPC → explicit Developer publication → approved availability, each under the separately approved hosted scope. Existing Admin/RLS prices and availability update at runtime without redeploying; price changes invalidate approval, and historical order totals stay immutable.

Reuse `tablePlan(8)` for DB-default-only token creation after separate approval. Preserve existing table identity/token on repeated planning; no caller token or table-number authorization. `tableQrRoutes` requires eight active rows, unique table numbers 1–8, eight distinct UUID tokens and a canonical HTTPS origin. It emits `/menu?qr=<DB token>`; synthetic tokens are never production configuration. Possession of a real table QR authorizes that table; typing `?table=5` does not. Another valid shared QR can still be scanned/copied: physical table presence is not cryptographically proven. Print and physically scan all eight fresh hosted QR codes only after final URL/table approval.

## Controlled Worker release and rollback

Use the pinned existing vinext/Vite/Cloudflare toolchain and a fresh `prepare-phase6b-package.mjs` stage, with no `.env`, local overlays, local preview routes, product files or data copied. No dependency download or new package is needed. The guarded Worker entry explicitly serves approved `/_next/static/` chunks from ASSETS after the security envelope; this compensates for the pinned adapter's missing `clientBuildFiles`. Source maps remain excluded from public routing. Pages/assets and closed responses get no-referrer, nosniff, frame denial and restricted browser permissions; existing stricter CSP is retained.

Keep `workers_dev=false`, `preview_urls=false`, empty routes and `EARVINS_PUBLIC_CHECKOUT=disabled` during preparation. Production-private is the default. Later public customer browsing needs explicitly reviewed production-public configuration; staff paths always retain validated Cloudflare Access plus exact Developer/Supabase identity, active role and AAL2, CSRF/origin checks, empty-table gate and RLS. Native IP/route admission and DB quotas stay enforced. No identity-header or sequential-table fallback.

Runtime variables are listed in `deployment/workers/runtime.env.example`. Configure canonical workers.dev origin, exact project HTTPS origin/reference, publishable key, exact transaction pooler host, pinned Developer UID and Access issuer/audience/subject/email. Put the restricted application DB connection and 32-byte IP HMAC key only in server secret bindings. No service-role/operator credential, `NEXT_PUBLIC_` privileged variable, local backend flag or TLS override. Validate actual deployed CA/hostname/TLS and real routing before release. Current canonical-origin code permits workers.dev only; custom-domain support requires review.

Separately approve Cloudflare account/Free entitlement, staff Access application/policy coverage including alternate URLs, direct-ingress metadata and Pseudo IPv4 OFF, seven native limiter bindings, private image binding and server secrets. Review Workers invocation/CPU/memory/startup, Supabase pooler/connection budgets, egress and Storage quotas under actual approved traffic. Local concurrency results are not deployed capacity.

Record a content-hashed artifact, exact dependency lock and Worker version ID before private deployment. Keep the previous known-good Worker version and configuration. On failure keep/restore the disabled checkout envelope, roll back code to that verified version under approval and preserve all accepted order history. Code rollback does not roll back database writes; use independently verified backup/recovery and payment reconciliation for data failures. Take counter orders manually during outage; never fabricate online success.

Public checkout has an immutable code guard in both Worker/config and submit handler. This task deliberately preserves it. Environment changes alone cannot activate orders. A separately approved small release-gate implementation and tests are mandatory before controlled hosted positive checkout, followed by explicit production activation approval. Do not relax it as a deployment workaround.

## Ordered next approvals

1. Owner approves the minimum real menu/price/options/image/availability selection. In parallel approve the protected backup destination/key/copy plan and exact real recovery scope; resolve n402/r404 via their independent procedures without rewriting history.
2. Review a new version of the MFA recovery package's application pins after these source changes. Current historical v05 pins include Worker entry/handler and intentionally must reject drift; do not edit or bypass those manifests. Then separately authorize revalidation, exact-factor removal, fresh enrollment and AAL2 verification, with each existing independent receipt/risk boundary.
3. Approve one narrowly scoped hosted read-only preflight: project, migration/security drift, empty ordering data, account/factor state and quota/routing/configuration. Reassess/mitigate the TEMP and three large-object exceptions before catalog/customer access; private-bootstrap acceptance does not extend to production.
4. Approve actual protected DB/image backup and independently isolated restore validation, with Auth dependencies, independent copy/key recovery and measured restore acceptance. Synthetic testing alone cannot pass this gate.
5. Separately approve minimal draft/images transfer, full real price review/publication/availability and eight DB-generated table tokens/QRs. Never import the local PHP 1 capability, fixture actors/orders or local QR tokens.
6. Approve Cloudflare staff Access, runtime secret/binding configuration and private deployment of the verified artifact with checkout disabled. Verify real AAL1/anonymous/Owner denial, Developer AAL2 authorization, TLS, RLS, image visibility and empty-table gate behavior.
7. Separately approve the checkout release-gate code/test change and restricted hosted customer acceptance: all eight QRs, real approved prices, multiple independent guests, idempotent lost response/reload, admin payment/status audit, negative permissions/CSRF/input tests, actual Android/iPhone widths and an agreed 5→20 traffic budget. Retain clearly identified test orders; no silent financial-history cleanup.
8. Only after security/recovery/owner acceptance and rollback evidence pass, separately approve public routing and checkout activation. Until then the café is not declared live.

Optional redesign, animation, Realtime, extra accounts/roles, custom domain, advanced analytics and catalog expansion are deferred.

## Validation record and reproduction

Final passing checks: 10 PostgreSQL/order/recovery groups, 15 subset/catalog cases, 15 browser cases (375×812, 768×1024, 1440×1000), 8 static-dispatch checks, 6 response-header checks, 12 inherited draft-transfer/SQL tests, 70 public-boundary checks, 52 config checks, 7 pool-lifecycle checks, 22 local public workerd + 19 built-app checks, and 56 private workerd + 29 built-app checks. Lint and nonincremental no-emit TypeScript checks pass. Counts refer to final suites, not multiplied reruns.

Measured final PostgreSQL runs: 5 customers accepted in 383ms total, request p95 357ms; 20 accepted in 1336ms total, p95 1196ms. These include Docker/psql command overhead and independent PG sessions. They are not HTTP/Workers throughput, mobile latency or a production SLA. Browser API state is an injected in-memory backend; separate actual PostgreSQL tests exercise persistence/RLS/workflows. There is no claim of a full deployed browser→Worker→Supabase acceptance path.

Final Worker stage: `tmp/phase6b-package-3Mx9A0`. The isolated vinext build passes with existing nonfatal sourcemap/dynamic-import/static-classification warnings. The auxiliary Next webpack build in the earlier adapter-dependency stage failed to resolve `server-only`; no app dependency or sentinel was weakened to force it through. The intended Worker artifact is independently built and browser-tested. The original running `.next` output was not replaced. `scripts/offline-network-guard.mjs` is retained only as that unsuccessful build diagnostic's localhost-only preload; it is not a release module.

Initial synthetic setup/JSON/selector/hydration-readiness errors were corrected. Browser cases now reset only their own local Miniflare instance to isolate native limiter state; production quotas are unchanged and the boundary suite separately verifies throttling. The confirmed emitted-JS 404 was fixed in the actual Worker entry. Raw restore owner-ACL drift on two sequences is explicitly recorded; exact fixture correction and subsequent equality pass. No initial failed check is represented as an uncorrected PASS.

Run locally using already installed tools:

```text
node scripts/test-launch-local.mjs
node scripts/test-launch-catalog.mjs
node scripts/test-static-dispatch.mjs
node scripts/test-release-headers.mjs
EARVINS_OFFLINE_BROWSER_STAGE=<fresh reviewed Worker stage> npx --no-install playwright test --config playwright.launch-local.config.ts
```

The last line is descriptive environment syntax; in PowerShell set the process variable first. No tool above accepts a production database URL or real Auth password. Future reports require fresh file-hash verification; this report does not authorize execution.
