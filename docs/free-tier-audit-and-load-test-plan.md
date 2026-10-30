# Free-tier audit and LOCAL load-test preparation

Audit date: 2026-10-17 (Asia/Manila). Status: preparation complete; **no load test executed, no deployment approved**.

## Scope and conclusion

Phase A was read-only: source/dependency/config review, public official documentation, and two guarded LOCAL PostgreSQL read-only transactions for aggregate measurements. No hosted project or credentials were inspected. Phase B adds only this report and two offline preparation/validation scripts. No application, security policy, environment, migration or data was changed.

**The application is not deployable unchanged to Workers Free.** Next.js/Supabase can be a free-tier candidate after an approved runtime/transport/security/caching implementation, but this installation intentionally requires loopback services and dedicated LOCAL roles. Its successful Node builds and functional tests do not validate workerd or establish a 100-customer capacity result.

100 mostly browsing customers may be feasible after optimization and measurement. **100 simultaneous successful checkouts are not supported by the current admission rules**, independently of database hardware. Do not raise quotas or bypass CAPTCHA/CSRF/MFA to make a benchmark pass.

## Evidence inspected

- `package.json`, `next.config.ts`, installed Next deployment guides: Next 16, React 19, TypeScript, Tailwind, `pg`, Supabase JS/SSR; no Workers adapter, bindings or deployment configuration.
- `src/lib/guest/{config,database,security,catalog,checkout}.ts`, guest API route handlers and local ordering SQL overlay.
- `src/components/{catalog-provider,order-provider,order-view}.tsx`, customer menu, `src/lib/live-customer.ts`.
- `src/lib/admin/server.ts`, `src/components/admin/live-admin.tsx`, schema/workflow/price/atomic-save migrations.
- Local catalog manifest, generated WebP file sizes and local database aggregate metadata only.

Read-only local observations: 108 products, 108 image records/Storage objects, eight tables, three orders. The 108 mapped and uploaded images total **8,738,664 bytes**, average **80,913.56 bytes**, p95 **164,968 bytes**, maximum **214,774 bytes**. All 114 generated review WebPs total 9,183,364 bytes. These are existing optimized originals-derived copies; no conversion or upload occurred in this audit.

Local database size: 15,996,595 bytes; public table/index total 1,425,408 bytes; 24 connections at the sampling instant; local PostgreSQL `max_connections=100`. These include managed services and idle connections, **are not performance measurements and do not establish hosted Free connection limits**. Hosted limits/utilization remain uninspected.

## Free-tier and runtime compatibility

The current official [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) list 100,000 requests/day, 10 ms CPU/request, 128 MB memory, 50 subrequests/request and six simultaneous outgoing connections/request. The current bundle limit is **64 MiB uncompressed**, not the older compressed-size figures in some adapter documentation. Daily counters reset at 00:00 UTC. CPU is distinct from I/O wait; local HTTP elapsed time cannot prove CPU compliance.

Cloudflare's current [Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) recommends **vinext**, currently beta, with compatibility checks before adoption; OpenNext remains another path. This is not approval to migrate frameworks. Select and pin a supported path only after reviewing existing Next 16 route/cookie/crypto/image/RSC compatibility in a LOCAL workerd proof of concept. No adapter installed or commands run here. A static export alone cannot host the secure checkout/staff server routes.

The code currently rejects non-loopback DB addresses, uses port 54322 and local login names; Auth/Storage point to port 54321. Admin functionality is local-test gated. These are deliberate safety controls, not configuration bugs to remove casually. A separate reviewed production configuration, privileged provisioning procedure, HTTPS cookie/origin policy and disabled LOCAL price-bypass path are required. Never substitute database-owner/service-role browser credentials.

Direct `pg`/TCP and long-lived global pools are not a drop-in Node server deployment on Workers. An approved path could use request-scoped `pg` with a scoped login through Hyperdrive. [Cloudflare's pg integration](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/) must be validated with the chosen driver/runtime. Verify TLS, Supabase network endpoint, identity (`session_user`), role assumptions, transaction-local GUCs and restricted grants end-to-end. Do not assume double-pooling is beneficial.

[Hyperdrive Free pricing](https://developers.cloudflare.com/hyperdrive/platform/pricing/) currently includes 100,000 SQL statements/day; cached statements count too. This is separate from Worker requests. [Transaction pooling](https://developers.cloudflare.com/hyperdrive/concepts/how-hyperdrive-works/) and [query caching](https://developers.cloudflare.com/hyperdrive/concepts/query-caching/) need explicit security review: disable query caching for authorization, session, order and other context-sensitive reads. SQL functions accepting identities or using transaction/JWT context must never have their results shared between customers. Do not count cache savings until measured.

[Supabase Free](https://supabase.com/pricing) currently provides a 500 MB database on shared compute, 1 GB file storage, 5 GB uncached egress and a separate 5 GB cached egress allowance, unlimited API requests and 50,000 Auth MAU. Projects may pause after a week without activity. Unlimited API calls are not unlimited compute or bandwidth. Guest checkout uses private guest sessions, not a Supabase Auth account per visitor; staff use Auth. No paid feature is assumed.

## Current request path and bottlenecks

| Area | Observed behavior | Consequence / proposed change requiring approval |
| --- | --- | --- |
| Catalog/table | Full catalog plus QR resolution on provider mount, focus and reconnect; category switching itself is local | Coalesce refreshes, bounded cache for approved published catalog with explicit invalidation; never cache staff/private order responses |
| Images | Lazy-loaded menu images, unoptimized live Next Image. Each image invokes a full catalog DB read, fetches private Storage and buffers bytes. Both fetch and response are no-store | Eliminate per-image full catalog fetch without weakening publication checks; versioned image bytes + conditional/browser/edge caching, thumbnails if visually acceptable |
| Guest tracking | One initial read, then every 10 seconds, including terminal orders and hidden tabs | Pause hidden/offline/terminal polling; backoff+jitter on errors; choose acceptable freshness. Realtime is an alternative requiring its own RLS and free-tier budget, not automatically better |
| Staff tracking | Orders every 10 seconds, staff session every 30 seconds, extra focus/reconnect checks | One staff device at eight hours adds roughly 2,880 order-list and 960 session requests/day, before auth/database fan-out |
| Staff history | Up to 500 nested orders/page, client loops through pages until exhausted (50,000 safety stop) | Server-side bounded date/keyset pagination; do not repeatedly transfer historical order/customization/audit rows |
| Guest SQL | Seven statements per typical transaction; eight for submission. Includes full catalog privilege audit on every request | Measure audit cost and round trips. Design a narrower/faster fail-closed check without removing authorization; any privilege change needs approval |
| Connections | Pool max four **per Node process**, connection timeout 2 s, statement timeout 5 s, lock timeout 2 s | Pool count is not a global cap across isolates. Set a tested global connection budget and measure queue wait before changing anything |
| Writes | Guest row lock, same-IP advisory lock, table row lock, product locks and globally serialized daily queue allocation | Legitimate contention at café Wi-Fi/table/queue; inspect lock wait, keep transaction short and preserve atomic Manila date/queue/idempotency invariants |

Image reads currently do not call the metadata ingress limiter. They retain publication/host checks but can amplify database/Storage traffic. Apply a separate cache-aware image abuse policy rather than funnel every picture into checkout's tiny shared limit. Do not cache guest cookies, CSRF, staff authentication, enrollment QR, private orders or owner-only data.

Private-bucket image publication needs an explicit decision. Prefer immutable/versioned approved published bytes through a reviewed image endpoint while keeping the bucket private and upload/revocation rules intact. Existing `main.webp` replacement needs versioning/purge so stale menu photos do not persist. No signed-upload delegation should be reintroduced. [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) can serve suitable bundled static files without Worker invocations; the current DB/Storage image proxy is **not** such an asset route. Do not count those savings until implemented and tested.

## Rate limits: measured configuration, not a benchmark

The read-only local settings match the drafts: three new orders/minute and ten/hour per guest, two active unpaid orders, IP challenge after 30 new orders/minute, table challenge after 15/minute, and 120 new guest sessions/hour/IP. Idempotent accepted retries reuse their order/queue and do not consume a new-order allowance, but HTTP requests still count at ingress.

Guest HTTP ingress is an in-memory shared loopback bucket at 180 requests/minute plus 60/minute/token. Admin ingress is a separate in-memory 240/minute bucket, login 12/minute. All local guests intentionally share one loopback IP hash; do not fabricate forwarded IP headers or reset the process to evade counters. Suspicious-order challenge verification is not implemented (`false` supplied to DB).

- 100 simultaneous menu arrivals produce at least 200 catalog/table requests before images; a tight arrival spike competes with the 180/minute ingress cap.
- 100 tracking customers produce 600 order reads/minute, exceeding that cap even without other traffic. 25 trackers consume 150/minute; 50 consume 300/minute.
- 100 checkouts from this local peer compete with the 30/minute IP threshold. Concentrating orders at one table also hits its 15/minute threshold. Safe rejection is expected, not proof that 100 purchases succeeded.

Production needs trusted ingress IP extraction, privacy-preserving stable HMAC rotation, shared/distributed endpoint-specific admission controls and an actual suspicious-activity challenge flow. Keep exact order/idempotency/unpaid quotas in PostgreSQL. Cloudflare's [rate-limit binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) is per-location and eventually consistent, not a global exact counter; use only for coarse edge shedding. Existing process Maps cannot enforce a distributed budget. IP rules must not permanently lock out café Wi-Fi users.

## 50–500 visitors/day usage model

**Assumptions, not measured traffic:** one catalog mount + one QR validation; 20 unique lazy-loaded images/visitor at measured average size; 60% submit one order; new checkout does GET session (401), POST session, POST order; each order then receives 60 status GETs (roughly ten minutes). No cache hits assumed. Client-side route changes retain the provider; hard reloads/focus/reconnect add traffic. HTML/RSC/prefetch/JS/fonts, staff, JSON bytes, retries, internal managed-service SQL and long waits are excluded and must be added.

Customer API/day = visitors × [22 + 0.6 × 63]. If all current direct SQL statements pass through Hyperdrive: statements/day = visitors × [22 × 7 + 0.6 × (7 + 8 + 60 × 7)]. Image origin GB/30 days = visitors × 30 × 20 × 80,913.56 / 1,000,000,000.

| Daily visitors | Expected orders/day | Customer API/day | SQL statements/day, hypothetical Hyperdrive | Image origin GB/30 days |
| ---: | ---: | ---: | ---: | ---: |
| 50 | 30 | 2,990 | 20,750 | 2.43 |
| 100 | 60 | 5,980 | 41,500 | 4.85 |
| 250 | 150 | 14,950 | 103,750 | 12.14 |
| 500 | 300 | 29,900 | 207,500 | 24.27 |

These are successful-workload **demand estimates**, not what current throttles would admit. Worker API request budget alone is not the principal problem under these assumptions. Hyperdrive statement demand crosses its Free allowance around 241 daily visitors, before staff/extra traffic. Images alone approach uncached Supabase egress around 100 daily visitors. CDN cached allowance is separate, not an automatic combined 10 GB budget; current delivery has no verified cache hit benefit.

Browsing sensitivity: 10 images/visitor halves image egress; 40 doubles it. Loading all 108 images would use 8.74 MB per cold visitor. Status waits of 30 minutes triple tracking traffic versus ten minutes. A hypothetical 90% **origin-avoiding** cache hit rate would reduce 24.27 GB to about 2.43 GB at 500 visitors/day, but this is a target, not an achieved measurement. Supabase-cached downloads still consume their cached-egress bucket; only cache hits outside Supabase avoid Supabase origin transfer.

The current image set comfortably fits 1 GB; growth comes from future versions and backups. At 30–300 orders/day, an illustrative 8–20 KiB/order including items, options and indexes adds roughly 7–184 MB/month. This range is an assumption; three local orders cannot establish long-term row/index costs. Poll response sizes and managed schemas add overhead. Retention is currently indefinite; do not delete financial history to stay free without approved legal/business retention and archival rules.

## LOCAL test plan: browsing is not checkout

Prepared command (no HTTP/SQL/file writes):

```powershell
node scripts/prepare-local-load-testing.mjs
node scripts/prepare-local-load-testing.mjs --profile=browsing --customers=100
node scripts/prepare-local-load-testing.mjs --profile=checkout-burst --customers=25
node --test scripts/test-local-load-preparation.mjs
```

The generator creates JSON specifications on stdout, **not an executable load runner**. `--execute`/`--apply` are rejected. It does not read environment files, credentials or QR identifiers. Future load execution requires a separately reviewed runner and your approval. Only `http://127.0.0.1:3107` is accepted as the planned dedicated origin; port availability/startup are future preflight checks, not claims a server exists there. Leave the manual-test server at 3002 alone.

### Stages and workload matrix

| Open customers | Ramp | Hold | Cooldown | Independent tracking demand | Separate checkout burst |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 25 | 120 s | 10 min | >=120 s | 150 reads/min | 25 submissions |
| 50 | 120 s | 10 min | >=120 s | 300 reads/min | 50 submissions |
| 75 | 120 s | 10 min | >=120 s | 450 reads/min | 75 submissions |
| 90 | 120 s | 10 min | >=120 s | 540 reads/min | 90 submissions |
| 100 | 120 s | 10 min | >=120 s | 600 reads/min | 100 submissions |

1. **Preflight after approval:** free Docker/Linux local engine, localhost-only DB/API, current migrations and role checks, read-only backup inventory, no remote project target. Record versions/hardware/background CPU/RAM and baseline DB counts/counters; ensure desktop owner account/data are excluded. Use a dedicated production-mode LOCAL Next server with existing safe launcher/config patterns after reviewing build behavior; no hosted env inheritance. Warm a small sample only if approved. Local hardware/Node performance is not Workers CPU performance.
2. **Browsing:** independent visitors open menu using eight actual active DB QR identifiers held privately; read catalog and table, lazily fetch 20 pictures (max two in flight/visitor), choose categories, view product, adjust quantity and fill cart locally. Use 5–20 s think time and stagger arrivals. No checkout, no session-creation endpoint, no records inserted. Hold the number of open visitors, not an artificial 100 continuously running requests. Separate sparse reconnect/focus waves and a cold-arrival spike profile; label their extra bursts.
3. **Tracking/mixed:** require approved LOCAL disposable owner sessions/orders first. Track one own order per cookie every ten seconds to reflect current code; then test any future approved backoff improvement separately. A realistic mixed run uses 60% ordering, remainder browsing, with 1–3 items/order, valid configured options and quantities; staff actions use a disposable AAL2 staff account only. Do not mix owner credentials into tools. Keep an HTTP workload model separate from a small Playwright functional/render check at 375/768/1440.
4. **Checkout bursts:** first 5, 10 and 15, then 25/50/75/90/100 simultaneous independent submissions as separately approved stages. Pre-establish cookie/CSRF/session state slowly (for example 20 new guests/minute when otherwise idle); prepare valid carts, distribute across eight tables, and record same-table contention as a separate variant. Burst scheduling means no think time at the final submit barrier. Compare accepted/denied counts to *existing* quotas, not an expectation every submission passes. Current same-peer IP threshold means large bursts are security/admission tests, not full-throughput demonstrations.
5. **Retries and reconnection:** accepted order followed by lost-response simulation; retry identical key/body with the same cookie; verify one order/queue and stored options/authoritative price. Separate different-guest ownership attacks, invalid options/QR, unauthenticated/CSRF rejection and expired-session cases from normal-load latency. Never send client prices or manufacture challenge assertions. Back off with Retry-After+jitter and bounded retries; keep the original key after uncertain writes.
6. **Pacing across stages:** existing 120 new sessions/hour/IP applies across all stages. The five customer levels sum to 340, so do not bootstrap them as new guests inside one hour. Reusing 100 guests requires staff-resolved previous unpaid orders and observes per-guest 3/minute, 10/hour quotas; retained quota events are not deleted to cheat the test. Two-minute cooldown is a minimum ingress cooldown, not a guarantee database/hourly quotas have cleared. Schedule stages across hours or approve a separate fixture timetable; never alter policy thresholds for results.

### Measurements, acceptance and stop controls

- Record offered vs achieved arrivals, open VUs vs in-flight requests, request bytes, successful-response p50/p95/p99, response counts by endpoint and status, 429/Retry-After, timeouts, errors, connection queue wait, pool usage, SQL/lock wait, DB CPU/memory/disk and image cache/origin bytes. Aggregate only; no cookies, authorization, QR URLs, CSRF, TOTP, passwords, notes or raw response/error dumps in reports.
- Candidate targets needing owner approval: healthy in-quota API p95 <=1 s, image p95 <=2 s, checkout p95 <=2 s; no unexpected 5xx, duplicate orders/queues, lost options or wrong prices. Report denied/throttled requests outside success latency percentiles and account for every attempted request. Completion of 100 VUs is not a pass if essential requests are denied.
- Stop new arrivals on sustained >1% 5xx over 30 s, p95 >5 s for 30 s, ownership/pricing/queue invariant failure, unexplained DB exhaustion, manual interrupt or signs of affecting manual café testing. For tiny samples, stop and inspect the first unexpected server failure rather than wait for percentages. Allow bounded in-flight drainage; no reset/retry storm.
- Verify historical totals/options unchanged, no idempotency duplicates, no queue-number reuse, correct Asia/Manila dates. Do not change the machine clock for midnight tests. Existing independent-connection boundary tests or separately reviewed clock-injection harnesses belong in isolated local tests, not altered production functions.
- A local fixture plan must name exact created records privately and require approval for any cleanup. Prefer terminal test orders retained with clear local provenance or a separate approved disposable dataset. **Never reset the database, delete owner history, reuse cancelled queue numbers or roll back historical counters.** The current preparation scripts create zero fixtures.

## Backups, observability and outage recovery before deployment

[Supabase backup guidance](https://supabase.com/docs/guides/platform/backups) recommends regular off-site logical exports for Free projects; database backups contain Storage metadata, **not object bytes**. Do not assume managed daily backups/PITR on Free. Propose encrypted daily logical exports plus separate versioned image copies/checksums, restricted access, two copies on existing free storage/devices and a disposable LOCAL restore drill. Any backup run, automated job, retention choice or hosted access needs separate approval. Proposed RPO 24 hours / RTO two hours is a business target, not a tested guarantee or provider SLA.

Monitor free dashboard usage, application aggregates and local/free tooling: request/error counts, admitted/throttled checkouts, p95/p99, query/lock/pool wait, storage/DB growth, uncached/cached egress separately, guest/session abuse, queue gaps and MFA/staff revocation failures. Propose warnings at 50/75/90% of quotas, review peak rather than daily averages, and retain redacted summaries outside short platform log windows. No new monitoring services/jobs configured.

During internet/Supabase outage, show safe unavailability, retain cart and uncertain submission key, and query/retry that same submission after reconnect. Never claim an unconfirmed order was placed or silently submit duplicates. Staff use an agreed paper/counter process; reconcile afterward explicitly without reusing system queues. Document pause recovery, backup restore and credential rotation drills. Do not enable automatic unpaid expiry until counter-payment hold/message/race tests and business approval; currently disabled locally.

## Required approval / next phase

1. Select a LOCAL Workers compatibility proof of concept (vinext beta vs supported alternative), no deployment; provision no hosted roles yet.
2. Approve image publication/version/cache strategy, catalog refresh and polling/backoff changes, bounded staff pagination and measured SQL audit optimization. Preserve design, private ownership, MFA/revocation, price approval and queue logic.
3. Approve shared/trusted-IP admission and suspicious challenge architecture suitable for café Wi-Fi. Keep database exact limits and no security bypasses.
4. Approve staged LOCAL browsing first, then named disposable order fixtures, session pacing, checkout bursts, stop thresholds and cleanup/retention policy. Only after a reviewed runner is implemented and offline-validated should load execute.
5. Before any deployment: hosted migration/security validation under separate approval, real owner-confirmed catalog/prices, LOCAL overlay impossible in production, secrets/TLS/origin setup, backup+restore drill and outage procedure; no paid service assumptions.

Until these steps and empirical tests pass, **100 simultaneous customer capacity is unproven**, and a guarantee of 100 successful simultaneous checkouts would be misleading.

## Preparation validation results

- Offline Node preparation/safety/arithmetic/CLI tests: **31 passed, zero failed**.
- `node --check` for both new scripts: passed.
- ESLint: passed. TypeScript `tsc --noEmit`: passed.
- No production build or browser/integration suites run for this preparation-only change: no app/runtime code changed, and existing integration suites create fixtures. They are not substitutes for the separately approved load/Workers compatibility tests.
- No HTTP load requests, guest sessions, orders, uploads, database changes, credentials changes, architecture changes, deployments or Git operations performed. LOCAL database access in Phase A used read-only transactions for aggregate metadata.
