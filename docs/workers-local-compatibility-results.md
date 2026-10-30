# Phase 5D — actual LOCAL Workers compatibility results

2026-10-17. **No deployment, hosted Supabase operation, hosted login provisioning, paid service, credential edit, migration/grant change, database reset or Git operation.** No high-volume load test. This supersedes neither the production approval gates nor the original Next.js implementation.

## Recommendation / decision

Continue a **vinext compatibility candidate**, but **do not approve a private online deployment yet**. Actual local workerd exercised most customer/admin functionality after two isolated infrastructure adaptations. A reproducible cart/QR-readiness race remains, and neither hosted pooler/TLS compatibility nor Workers Free resource limits is certified.

Cloudflare's [current Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) recommends vinext. Tested versions in a separate copy:

| Tool | Actual version |
| --- | --- |
| Node / original Next.js / React | 24.19.0 / 16.4.1 / 19.3.1 |
| vinext / Vite | 1.2.1 / 8.3.4 |
| Cloudflare Vite plugin / vinext Cloudflare integration | 1.64.0 / 1.1.1 |
| Wrangler / workerd | 4.151.1 / 1.20261012.1 |
| Miniflare | 5.20261012.0-beta |

Used vinext's documented legacy-Wrangler initializer option to keep the tested Vite-plugin v1/Wrangler toolchain, rather than introduce the new `cf`/plugin-v2 path simultaneously. The [native Workers guide](https://vinext.dev/docs/deploying/cloudflare) describes both the integration and initializer behavior. No CDN/data cache, paid image optimizer, KV/R2/Hyperdrive/service binding, account ID or deployment token was configured. Dependency resolution is recorded in the experiment's package-lock; do not silently upgrade tooling on replay.

OpenNext 1.20.12's actual npm peer range includes Next >=16.4.1; [Cloudflare documents that adapter](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/). It retains the real Next compiler, potentially reducing framework-shim differences. It was **not installed/built/tested**, so no empirical superiority claim is made. Vinext has the strongest evidence in this phase because it was actually exercised. Socket-lifetime and unsupported fetch-mode concerns concern workerd, not just Next API shims, so changing adapters alone is not a demonstrated fix.

## Isolation and reversibility

Experiment directory: `C:\Users\nico\AppData\Local\Temp\Earvins-Workers-Phase5D-20261017`.

- Copied only `src`, `public`, package/lock/build/type configuration. No `.env`, `.env.local`, `.dev.vars`, references, catalog-review photos or credentials were copied.
- Original project dependency manifest/lock, Next scripts/configuration and application source were not changed. Six offline evidence tests compare all UI TSX/CSS and public asset bytes with the copy and verify unchanged guest/CSRF/staff authorization code. Fonts, logo, original photos and design remain identical.
- Adapter init/install/build affects only TEMP. Its generated deployment npm script was removed, workers.dev/preview URLs disabled, and dev bound to loopback. These are accident-prevention measures, not a claim that a human could never change configuration and deploy it.
- Launcher checks LOCAL Docker/no hosted link, exact local API 54321, restricted LOCAL DB config and absence of environment files/remote bindings. The existing local anon key, guest-scoped DB connection and random HMAC key are injected in memory through the local runtime API; no service-role key is injected into the app. Operator test fixtures use the existing LOCAL-only test mechanism, not application requests.
- Scanned **410 non-dependency artifacts**, including binary assets and generated build/runtime files: no restricted DB URL/password matches; zero env files copied. No plaintext guest tokens, passwords or TOTP secrets appear in this report.
- Ordinary manual site at `http://127.0.0.1:3002/menu` still returned 200 after testing. Its `.next` build was not replaced. Test servers were stopped; the TEMP copy remains available for review, not active deployment.

The initializer's static scan reported six supported import families (`next/link`, navigation, image, server, headers, server-only), 12 pages, two layouts and eight route handlers, no reported scanner issues. **That scan did not detect the runtime failures below.** Vinext built all five RSC/SSR/client stages successfully; plugin sourcemap/dynamic-import warnings remain and route classification labels some routes Unknown. The original isolated Next production build also passed.

## Actual runtime failures and isolated adaptations

### 1. Global PostgreSQL pool lifetime

Unadapted workerd returned an initial catalog 200, then repeated requests produced a >10-second timeout and 503 (one bounded 503 sample around 2.1 seconds). The existing global `pg.Pool` retains sockets and idle/lifetime timers across requests. Its lifecycle is inappropriate to assume safe on Workers. A raw cross-request exception was not captured, so do not claim an exact internal exception beyond these observed failures.

**TEMP-only adaptation:** one request-owned pool, max one connection, no retained idle/lifetime timers; preserve the entire privilege audit byte-for-byte, same scoped login/role, protected functions, transaction statements and timeouts. Release/end within the request, including connection-failure cleanup. Four subsequent catalog reads succeeded (~107–192 ms), then customer/admin suites and the final read-only sample succeeded. Zero app DB connections remained after the final sample. No privileges/RLS/authentication checks were removed.

This is not a production connection-budget solution: concurrent requests can each open a connection. A shared server-side pooler, bounded admission, correct TLS and cancellation/abort cleanup must be tested separately. No claim of 100-user safety or a four-connection global limit after this experimental adaptation.

### 2. Private image fetch redirect mode

Unadapted image delivery returned 503. A credential-safe categorical diagnostic and the installed workerd binary established rejection of `redirect:'error'`; its runtime error directs callers to manual handling and response checking. The [request guide](https://developers.cloudflare.com/workers/runtime-apis/request/) also warns about forwarding sensitive headers when following redirects.

**TEMP-only adaptation:** use `redirect:'manual'`; the existing byte-cache path rejects every non-success redirect (only a valid conditional 304 with an existing ETag entry is accepted). Never follow Location or forward Storage credentials elsewhere. Offline tests explicitly reject 301/302/303/307/308. Real product photos and 304 revalidation then passed in workerd. Temporary diagnostic headers were removed. The TEMP cache retains a harmless HTTP-status suffix in its internal unavailable-image error; the original cache is untouched and API failures remain opaque.

### 3. Unresolved frontend cart/QR readiness race

The admin options smoke test successfully edited/persisted size and sweetness fields, but its two-drink customer sequence found only one cart line after rapid **full document** navigation to the next drink. This is a real readiness issue, not a passing suite.

Source finding: `LiveCatalogProvider` marks catalog ready before asynchronous QR validation completes. Product form readiness does not wait for table validation. `saveItem` rejects an existing cart when its table differs from the not-yet-restored QR; the product form still routes to `/cart` after that rejection. No database order was submitted by this failing sequence.

Two extra controlled workerd cases delay only the real QR response (no fake catalog/options/security responses):

- Click Add before QR revalidation: reproduces the missing second line (**known expected failure**, not deployment success).
- Wait for valid QR response before Add: two cart lines and reload persistence pass.

**No cart/application fix applied to the original or TEMP UI.** Next approval should address QR-readiness state, return explicit save success/failure, avoid navigation on rejected saves, show an accessible error and preserve safe offline/table-switch behavior without changing visual design. The race may exist in the original Next app too; slower/faster runtime timing can expose it. Do not label it a proven vinext-only defect or solve it by weakening QR/table ownership checks.

## Route / workflow evidence

| Route/group | Result on adapted LOCAL workerd |
| --- | --- |
| `/menu`, `/product/:id`, `/cart` | Real 108-product catalog/photos/options; one-item cart/checkout/refresh passed at 375, 768, 1440 px. Multiple-item fast-navigation readiness remains blocked above. |
| `/api/catalog`, `/api/catalog-image/:id` | Repeated reads and real private image delivery after adaptations; conditional catalog 304 and cross-origin image 404 confirmed. Current publication/Storage checks retained. |
| `/api/table` | All eight existing QR identifiers map correctly; invalid/deactivated/rotated-old tokens rejected. No table number alone grants ownership. |
| `/api/guest/session`, `/api/guest/orders`, `/api/guest/orders/:id` | Real guest cookie/CSRF, authoritative sizes/totals, real daily queue, ownership, refresh, lost-response same-key retry and offline recovery exercised. Invalid/missing/foreign drink options and cross-origin mutation rejected. |
| `/order/:id`, `/order/:id/status` | Real Pending Payment/order summary, refresh and Preparing → Ready for Pickup → Completed updates passed. Counter pickup workflow retained. |
| `/admin/orders`, `/admin/history` | Actual disposable Auth login/TOTP, unauthenticated/AAL1 denials, real order visibility/counter transitions/history passed. Existing JWT ban/deletion/role-revocation denial exercised by existing full admin case. |
| `/admin/products`, admin API | Base price edit/approval, historical total retention, availability/archive/restore, same-byte authenticated image replacement and staff revocation checks passed. Size/sweetness editor assertions passed before the multi-item cart failure. Not a complete pass of that entire test. |
| `/admin/tables` | Real MFA-authorized add, secure DB QR, QR bitmap/content mapping, download, intercepted print, deactivate/reactivate and rotate passed on an exact unused table fixture. No production print job or QR generated. |
| `/local-menu-preview` | 404 with preview opt-in absent. Production still needs build-graph exclusion of review/test capabilities rather than relying only on hidden navigation. |

All runtime tests use LOCAL development HTTP. HttpOnly/SameSite and explicit local non-Secure behavior passed through existing tests. **Production HTTPS Secure-cookie delivery, hosted refresh/callback URLs, hosted sign-in/email policies and trusted production ingress remain untested.** The normal guest flow still requires no Supabase Auth account.

## Validation counts and transparent failures

- Original Next import scan: all 12 scanner checks supported, not an end-to-end certification.
- Vinext Workers build: passed repeatedly, including final adapted build.
- Customer browser flow: **3 passed** across mobile/tablet/desktop.
- Desktop invalid-customization / lost-response retry / offline + eight-QR checks: **3 passed**.
- Existing desktop MFA/admin suite: **2 passed, 1 failed** (second cart item, described above). The failing case already passed its option-edit assertions, but must not be reported as fully passed.
- Table/QR browser case: **1 passed**. First attempt was a test mistake comparing browser-canvas and Node-generated PNG *compressed bytes*. Corrected to compare decoded 192×192 RGBA pixels with the expected QR URL; final pass includes intercepted print. Initial module configuration was also corrected. Neither correction changed QR application code.
- Targeted cart readiness: **1 normal pass, 1 expected failure** confirming the blocker. Playwright displays these as two expected outcomes; the expected failure is not counted as working fast-navigation behavior.
- Eight low-volume actual workerd HTTP checks passed: conditional cache, image-origin denial, guest/admin authentication, cross-origin mutation, missing session/CSRF, invalid QR, review-route denial. No records created by these probes.
- Six offline experiment-invariant tests passed: original dependencies/guards, UI/assets identical, authorization audit unchanged, deployment/remote-bindings disabled, fail-closed redirects, session/checkout/staff source unchanged.
- Existing in-memory migrations 001–008 + price/atomic-save/schema security tests passed. Queued-writer tests there use PGlite serialization, **not** independent pooled Workers connections.
- Actual LOCAL rollback-only persistent price-approval and atomic-save security tests passed. Production unapproved/placeholder gates remain enforced; no live production checkout was enabled.
- Lint/typecheck/original isolated Next production build passed after test additions. No hosted migrations or service-role application requests.

## Resource sample — not a load/cost certification

Final successful sample: **20 sequential read-only requests**, plus two prewarm reads. Five each menu HTML, catalog, real private image and expected missing-session rejection. Fifteen 200s, five expected 401s, no unexpected failure. Earlier instrument-setup attempts stopped after prewarm; not hidden load users.

| Metric | Observed |
| --- | ---: |
| Successful-response wall-clock mean | 108.30 ms |
| Successful-response wall p95 / p99 | 165.86 / 165.86 ms |
| Combined workerd OS process CPU increase | 671.875 ms |
| Local Miniflare workerd process count | 2 (routing + runtime) |
| Their sampled working sets | 81,604,608 and 153,268,224 bytes |
| App DB connections after sample | 0, active 0 |
| Verified isolate heap / billed per-request CPU | **Unavailable** |

CPU is measured separately from wall latency, but includes both local routing/runtime processes, native work/GC/inspector setup over the observation window. It is not a per-request JS CPU distribution or Cloudflare billing metric. The local inspector WebSocket connected with an explicit local Origin, but the script could not verify its application context through Runtime methods; no unverified heap figure is reported. Process RSS/working set is not the isolate's heap/total memory. Local workerd does not certify hosted CPU/memory enforcement. This 20-read mix is not comparable to the earlier 884-request Node load workload.

[Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/) still require 10 ms CPU/invocation, 128 MB/isolate and daily request compliance. These observations are **not sufficient to establish Free-tier headroom**; dynamic SSR, auth/JSON/base64 handling, cryptography, private image streaming/hash and frequent DB auditing remain risks. No paid limit increase, paid optimizer or service was enabled. Measure adapter output, cold/warm per-route CPU and peak isolate memory before approving even a private pilot.

## Database connection feasibility and limits

Direct **LOCAL plaintext loopback PostgreSQL** worked in workerd after request-owned lifecycle adaptation, using the established least-privilege login and unchanged protected functions. Actual local `ssl=off`; do **not** describe this as a TLS/pooler test. Transactional SET LOCAL role, authorization audit and queue functions were exercised by real orders; standard SQL security tests cover price protection and Manila allocation/boundary rules. There was no live Workers midnight-rollover run or new independent pooler concurrency test.

Supabase's [shared pooler guidance](https://supabase.com/docs/guides/database/connecting-to-postgres) supports custom scoped users; transaction mode is the first serverless candidate. Required future test: strict TLS/hostname validation, scoped login/session_user identity, one transaction/connection for role/context, no named prepared statements or retained session state, transaction advisory locks and safe cancellation/rollback/release under independent clients. Normal café connection exhaustion is **not ruled out** by this small sample. Local Supavisor/TLS is not running in the current setup; hosted pooler testing was prohibited and not attempted.

No database privilege redesign was implemented. A separately approved production login may assume only `earvins_guest_server`, no admin/BYPASSRLS or direct order-table writes. If protocol/lifecycle changes require additional grants/RPCs, stop for security review. Staff remains user-JWT/RLS/MFA-based, never service-role application access. Hyperdrive remains deferred because its [documented unsupported features](https://developers.cloudflare.com/hyperdrive/reference/supported-databases-and-features/) include advisory locks/session-state changes; do not remove the queue/rate-limit locks to accommodate it.

## Cleanup and preservation

- Final database: **3 original orders, 108 products, 108 image objects, eight tables**.
- All three original order/item/customization/status-history fingerprints match the previously protected baseline. No test tables >=9000, disposable fixture staff or open guest-app DB connections remain.
- Six successful disposable Workers orders were cleaned by existing exact fixture lifecycle. Counter 2026-10-17 advanced **207 → 213**; older counters 298/363 retained. No queue reset/reuse.
- The new table case removed only its acknowledged UUID/number/creation-time fixture after locking it and confirming no orders/request-events reference it. Transaction-local immutable-trigger suppression restored origin before commit; no global trigger/RLS disable or permanent privilege. Original eight tables/QRs were not edited.
- Failed table/cart attempts cleaned their acknowledged fixture records/accounts. Browsing-only cart cases create no guest/order records. Short-lived rate-limit/session-bootstrap events that lack attributable guest records are left to normal retention, not guessed/deleted by timestamp.
- Product/image tests restore original prices/availability/archive state and replace bytes with the same original image; normal version/audit metadata can advance. Historical order snapshots remain intact. Original source photos/logos are unchanged.

## Remaining security/deployment blockers

1. Fix/test the cart/QR readiness race without losing selections or bypassing table checks.
2. Decide/pin adapter; promote the reviewed request-owned connection and manual-redirect changes only after approval, adding bounded admission and abort/disconnect tests.
3. Rehearse a LOCAL TLS/Supavisor connection path, then separately approve exact hosted read-only checks. No hosted login provisioned.
4. Implement reviewed production configuration/secret bindings/public-ordering activation default-off. Never deploy LOCAL PHP 1 capability, local overlay SQL/logins/allowlists or copied local Auth accounts. Owner approval of the real complete price/option set remains mandatory.
5. Replace process-local ingress/login Maps with an approved shared protection design. Preserve database quotas/idempotency; trusted Cloudflare IP extraction and shared café Wi-Fi fairness need separate validation.
6. Profile real per-route Workers CPU/isolate memory before promising Free-tier fit. Supabase Free bandwidth/DB/storage quotas, GitHub Free limits and backups/outage handling remain from Phase 5C. No free-tier SLA or guaranteed zero-monthly-cost capacity claim.
7. Remove review/test routes/assets from production artifacts; preserve private published-image authorization and cache invalidation, canonical HTTPS QR origin, Secure cookies, private-pilot developer gating plus separate staff MFA/roles, and no leaked headers/secrets.
8. Production eight-table creation/rotation needs no new table grant based on current migrations; use newly DB-generated hosted identifiers and final approved URL, not local QR copies. Future additions work (tested with a disposable additional table); no fixed seating capacity assumption.

**Exact next stage needing approval:** LOCAL readiness/lifecycle hardening: fix cart save/navigation readiness, promote only reviewed adapter changes into an opt-in experiment, add bounded connection/abort tests and a disposable LOCAL TLS/pooler rehearsal, then profile per-route Workers resource use. Keep original Next.js workflow operational. After those pass, request a separate hosted read-only preflight and private-deployment approval; do not jump to production provisioning/deployment.

## Files added / replay

Project additions: `scripts/start-local-workers-experiment.mjs`, `scripts/measure-local-workers.mjs`, `scripts/test-workers-experiment.mjs`, three `playwright.workers-*.config.ts` files, `tests-workers/package.json`, `tests-workers/tables.spec.ts`, `tests-workers/cart-readiness.spec.ts`, and this report. No original application source/dependency file was modified.

TEMP changes only: initializer-generated package/lock/Vite/Wrangler config and outputs; `src/lib/guest/database.ts`, `catalog.ts`, and a diagnostic HTTP-status suffix in `private-image-cache.ts`. No TSX/CSS/public asset edits. Do not copy/deploy this LOCAL-only TEMP configuration as production.

With the reviewed TEMP copy present, start **one** test runtime at a time:

```powershell
node scripts/start-local-workers-experiment.mjs 3110
# Separate terminal, small reads only:
node scripts/measure-local-workers.mjs
```

Stop that runtime before browser configurations start their own servers. Safe regressions:

```powershell
node --test scripts/test-workers-experiment.mjs
npx.cmd --no-install playwright test --config playwright.workers-local.config.ts --grep "real catalog, QR"
npx.cmd --no-install playwright test --config playwright.workers-admin.config.ts
npx.cmd --no-install playwright test --config playwright.workers-tables.config.ts
```

The admin/cart known failures above remain intentional readiness blockers on replay; do not remove assertions or mark production ready to obtain a green report. No deploy command is included. To retire the experiment, stop its owned runtime and review removal of only the TEMP copy; no removal is performed here.
