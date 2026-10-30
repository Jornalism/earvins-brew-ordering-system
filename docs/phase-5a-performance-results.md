# Phase 5A — LOCAL free-tier application optimization

Date: 2026-10-17. No hosted access, deployment, paid services, credential changes, migration/grant changes, Git operations or database reset. The planned 25–100 concurrent-customer load tests were **not run**.

## Implemented

### Private image delivery

- Private browser HTTP caching with content SHA-256 ETags, `private, no-cache, max-age=0, must-revalidate`, explicit CDN no-store headers, same-origin policy and Vary. Not public caching or signed-upload delegation.
- Bounded process-local image-byte cache: maximum 16 MiB/128 entries, LRU eviction, 1 MiB per-image limit and WebP checks. It contains image bytes only, never guest/staff sessions or authorization decisions.
- Every request performs a current catalog publication check **before** any conditional 304 response. Every byte-cache reuse revalidates against the authenticated private Storage endpoint using its ETag. Storage errors/revocations do not fall back to stale cached bytes.
- Replacement changes the content ETag. No immutable long-lived URL assumptions, cached publication TTL, or distributed purge needed for correctness. Even an external Storage replacement is revalidated; unchanged identical bytes can legitimately retain their content ETag.
- Overlapping identical image reads coalesce; overlapping catalog/image publication lookups share an in-flight read. A completed lookup is not reused as authorization. A new isolate or evicted byte entry safely downloads again.

### Catalog and frontend requests

- Current database catalog is conditionally returned with an ETag; unchanged bodies become 304. The browser keeps a provider-lifetime snapshot in RAM and explicitly handles 304; no catalog copy persisted to localStorage.
- Concurrent refreshes share a promise; focus/visibility events reuse a catalog checked within ten seconds. QR validation coalesces and normally reuses a check within 30 seconds. Online recovery revalidates; authoritative checkout always rechecks the current table/price/options/availability independently.
- Active visible menu/product/cart pages revalidate catalog every 30 seconds, bounding price/availability display staleness. Tracking pages do not periodically download the catalog. Category switching remains client-side, with no new per-category requests.
- Catalog/table errors respect Retry-After and minimum retry delays; stale displayed data is not silently treated as fresh, and existing error state prevents unsafe checkout. Explicit refresh remains available.

### Customer and staff polling

- Customer Pending Payment and Ready for Pickup: 20 seconds; Preparing: ten seconds to preserve timely pickup updates.
- Completed/Cancelled: polling stops. Full page reload still retrieves current authorized order data once.
- Hidden/offline: no periodic order reads; resume/focus/online recover missed updates. In-flight work is not duplicated. Transient failures back off up to 120 seconds and honor longer Retry-After (bounded at five minutes by the client helper). Focus does not bypass an active server-requested delay.
- Missing/foreign/expired order responses stop automatic retry until an explicit wake/reload; errors remain visible. Order responses remain private/no-store, with no shared customer-order cache.
- Staff session and order-list polling skip hidden/offline tabs and resume on visibility/online. No changes to staff roles, authentication, MFA, transitions, refunds or UI styling.

## Small before/after measurements

Original production build sampled at loopback port 3002; optimized isolated build at port 3107. Same first catalog image, three sequential reads of each resource. Timing samples are tiny, include runtime/cache warming and some background local services, and are **not a throughput or statistical latency benchmark**. Byte totals exclude headers/TLS.

| Measurement | Before | After | Interpretation |
| --- | ---: | ---: | --- |
| Three catalog response bodies | 138,162 bytes | 46,054 bytes | 66.7% reduction; 200,304,304 |
| Three image response bodies | 437,076 bytes | 145,692 bytes | 66.7% reduction; 200,304,304 |
| Storage first vs conditional image response | 145,692 bytes (200) | 0 bytes (304) | Actual local authenticated origin conditional response verified |
| Sequential catalog function calls across six API requests | 6 | 6 | Intentionally fresh publication/price checks; ETag alone does not remove SQL |
| Six overlapping image requests | Old path issues one lookup/request (six, source-derived) | One catalog lookup, six 304s (measured) | In-flight coalescing, not a persistent authorization cache |
| Warm catalog request mean (two reads) | 21.47 ms | 21.47 ms | No measured latency improvement; benefit is bytes, not removal of security checks |
| Warm image request mean (two reads) | 44.98 ms | 44.09 ms | Too small a sample to infer a meaningful latency improvement |
| Catalog mount + three rapid focus events | Four requests in old code (source-derived) | One initial request in browser test | Focus coalescing/freshness avoids redundant requests |
| Three category switches | Zero catalog requests | Zero catalog requests | Preserved existing efficient behavior |

The measurement script makes a small read-only sample and six overlapping image reads, plus two direct LOCAL Storage checks. It starts/stops only its own isolated server, refuses an occupied test origin, does not create sessions/orders, and prints aggregate metrics—not object URLs, credentials, bodies or tokens. The six-request probe is not six simulated customers or a capacity claim.

The byte cache reduces repeated **origin body transfer**, not every authenticated Storage request. Fresh publication checks still incur database work. A browser/edge cold miss, new isolate, different photo or changed catalog still transfers full data. Do not extrapolate the 66.7% sample saving to every first-time daily visitor. Browsing also intentionally adds up to two small catalog validations/minute while visible; order pages skip that timer.

### Tracking model, excluding the initial read

| Ten minutes in one state | Old periodic reads | New periodic reads |
| --- | ---: | ---: |
| Pending Payment | 60 | 30 |
| Preparing | 60 | 60 |
| Ready for Pickup | 60 | 30 |
| Completed / Cancelled, after terminal response | 60 | 0 |
| Hidden/offline | Up to 60 before browser timer throttling | 0 |

These interval counts are source/virtual-clock validated, not ten-minute real-time load measurements. Online/focus recovery, initial page reads and failure backoff can change totals. A mix of four minutes pending, four preparing and two ready has about 42 versus 60 periodic reads (30% fewer), excluding transitions/initial reads.

## Database efficiency and unchanged protections

- Typical guest read still has seven transaction statements (including privilege audit, role/timeouts and commit). One six-request coalesced lookup therefore avoids five whole lookup transactions in that overlap example; sequential reads retain live checks.
- No memoization of privileged role/account-state audits, no broader grants or service-role application reads, no index changes and no transaction shortening that could affect queue/idempotency safety.
- Existing indexed paths reviewed: product category; guest/queue uniqueness; guest-created orders; active queue/history; request guest/IP/table/time; unpaid expiry; order item/history/refund relationships. No new index justified from only three historical orders. Obtain representative EXPLAIN/latency/lock evidence before proposing index migrations.
- Existing staff order history still fetches 500-row batches until exhausted (50,000 safety stop). Bounded cursor/date pagination remains a recommendation; it was not silently replaced with truncated results or a redesigned history UI.
- Production price approval, local allowlist/test-price capability, current authoritative size prices/availability, historical snapshots, guest ownership, exact five statuses, Manila queue allocation, idempotency and all database quotas remain unchanged.

## Shared protection proposal — not implemented

The existing 180/minute process-local ingress cap, token cap and database 3/minute, 10/hour, two-unpaid, IP/table challenge/session quotas are preserved. No fabricated forwarded IPs, challenge assertions or policy relaxation were used. The functional browser suite deliberately encountered 429 while rapidly exercising three viewports; affected cases were rerun with normal pacing instead of raising limits. The HTTP suite independently confirms ingress and database limits still reject excess attempts.

Recommended separate design, needing approval:

1. Independently budget catalog/table browsing, image revalidation, authenticated order reads, session creation and checkout attempts, rather than one shared bucket. Do not let a photo scan starve payment/order-status recovery.
2. Keep exact new-order, unpaid and idempotency limits in PostgreSQL. Add shared ingress admission with bounded memory/cardinality and privacy-preserving identifiers; no process Map presented as a distributed counter.
3. Trust remote IP only from a validated hosting ingress with no bypass origin; never accept arbitrary browser X-Forwarded-For. Preserve token/per-guest controls. Many honest café guests share one Wi-Fi address, so IP signals should trigger recoverable challenges/counter help, not permanent collective blocks.
4. Cloudflare's [rate-limit binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) is per-location/eventually consistent: suitable for coarse shedding, not exact global quota accounting. Review a free shared mechanism and its costs/atomicity separately; do not introduce infrastructure or database privileges in this patch.

100 Preparing trackers still imply 600 status reads/minute, so the current 180/minute admission cap remains a genuine blocker to serving all of them. Large checkout bursts still encounter IP/table protections. These changes do not prove 100-customer capacity or justify removing limits.

## Cloudflare Free findings

The official [Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) currently recommends vinext (beta), with OpenNext another path. No vinext/OpenNext/Wrangler adapter is installed here. Choosing/installing a runtime adaptation and production connection path is a separate architectural approval, not a safe cache-only edit.

[Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/) still require request/CPU/memory compliance; in particular the ten-ms CPU budget cannot be inferred from Node elapsed request timing. This isolated Next 16.4.1 production build and Node tests are not workerd verification. No Wrangler deployment or remote binding was used.

[Hyperdrive's pg guidance](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/) is a potential free pooled transport, but requires validating scoped login identity, session_user checks, SET LOCAL ROLE, transaction semantics, TLS and Supabase endpoint compatibility. Existing global four-connection pools are per Node process, not a distributed global connection budget. Cache eviction/restarts are safe here because the new image cache is optional and always revalidated. Never rely on it for permissions or distributed invalidation. Disable database-result caching for auth/context-sensitive operations if that architecture is approved. Never move the local password to browser code.

No claim of guaranteed zero-fee production capacity: quota exhaustion remains possible, and production configuration/security, real owner-approved prices, backup/restore and outage procedures from the earlier audit remain prerequisites.

Additional runtime check: Cloudflare documents [request-owned I/O restrictions](https://developers.cloudflare.com/workers/observability/errors/). The completed byte cache stores materialized bytes, not Response/stream objects. Nevertheless, pending cross-request coalescing, client disconnects and global `pg.Pool` lifetimes need workerd ownership/cancellation tests before adoption; refactor to request-local I/O if required. Passing Node tests does not prove these lifecycle details on Workers.

## Validation results

- Lint and type checking: passed; isolated production build: passed.
- Offline cache/scheduler tests: **9 passed** (coalescing, failure recovery, content changes, denied Storage, MIME/size validation, bounded eviction, private headers and cadence).
- New sequential performance browser checks: **15 passed**, at 375px, 768px and 1440px. Covers real catalog/image 304s, cross-origin image denial, no category/focus duplicate fetches, Preparing-to-Ready cadence, terminal Completed/Cancelled, hidden/offline pause/recovery and Retry-After enforcement. Tracking scheduling tests use synthetic intercepted order responses; they are not evidence of database ownership by themselves.
- Existing real customer browser cases: **24 distinct cases passed** across mobile/tablet/desktop, excluding the separate exhaustive 61-drink renderer. Initial combined run: 19 passed, five throttled at the unchanged ingress cap. Those five passed on paced rerun. Covers real checkout/options, page refresh, lost-response idempotency, offline/reconnect, QR validation and two-tab reservation.
- Existing real desktop staff browser workflows: **2 passed**, including login/TOTP MFA, size/sweetness editing, price changes, customer-to-admin counter/payment/pickup completion, historical total, archive/restore, image replacement, account revocation and logout. Added assertion proves a previously cached customer image becomes 404 when archived, even with a matching old ETag, and readable again after restoration.
- Local Supabase integration suite: **56 passed**, including real Auth/JWT/MFA, banned/deleted/revoked accounts, product permissions, Storage operations/denied signed delegation, guest isolation, authoritative pricing, independent connection checks, queue boundaries, expiry/refunds and exact fixture cleanup.
- HTTP security/checkout regression: **31 passed**, including CSRF/cookies, ownership, production placeholder rejection, same-key retries, queue uniqueness, unchanged ingress/guest limits, connection failure/recovery and no credential embedding.
- Restricted database-login checks: **33 passed**; exact whitelist and denied administrative/table access preserved.
- Disposable in-memory SQL suite: all eight migrations and schema/security/atomic-save/price tests passed. Its serialized PGlite checks are not independent-server load evidence.
- Cleanup snapshot: **three existing order/item hashes unchanged; 108 products and 108 image objects remain**. Disposable fixture accounts/orders/objects cleaned by the suites; historical queue counters retained, not rewound.

No 25–100 customer load, hosted migration, destructive benchmark, global DNS change, original image modification or deployment occurred.

## Files created or modified (17)

Application:

- `src/lib/performance.ts` — shared pure singleflight/cadence helpers (new).
- `src/lib/guest/private-image-cache.ts` — bounded revalidated byte cache and validators (new).
- `src/lib/guest/catalog.ts` — conditional catalog/image responses and coalesced current checks.
- `src/lib/live-customer.ts` — safe Retry-After metadata.
- `src/components/catalog-provider.tsx` — RAM snapshot, conditional refresh, coalescing/retry pacing.
- `src/components/order-provider.tsx` — return refreshed order/propagate safe error to scheduler.
- `src/components/order-view.tsx` — lifecycle-aware sequential polling/backoff.
- `src/components/admin/live-admin.tsx` — skip hidden/offline staff polling.

Local tooling/tests:

- `scripts/start-local-customer-ordering.mjs` — optional isolated-build selection, existing default unchanged.
- `scripts/measure-local-performance.mjs` — small guarded read-only measurement (new).
- `scripts/test-performance-helpers.mjs` — offline tests (new).
- `playwright.performance.config.ts` — isolated sequential local browser checks (new).
- `tests-performance/package.json`, `tests-performance/performance.spec.ts` — test scope and cases (new).
- `tests-local/customer-ordering.spec.ts` — opt-in 15-second functional-test pacing only.
- `tests-local/admin-live.admin.ts` — conditional-image archive/restore security assertions.
- `docs/phase-5a-performance-results.md` — this report (new).

Generated ignored build/test/typecheck outputs are not application source changes. No package/dependency, migration, credential, reference/design or original asset edits.

## Local launch and next approval

Validation used `.next-guest-tests` and short-lived dedicated loopback test servers. The pre-existing manual server/build at 3002 was intentionally left alone. To use the optimized code in that normal server, stop its terminal first, then from the project root run:

```powershell
npm.cmd run build
node scripts/start-local-customer-ordering.mjs 3002
```

Do not run a normal build over a still-running server's output. No environment credentials need changing. Reload the customer/admin tabs after restart.

Ready to request approval for a **paced 25-customer browsing baseline**, with fixture-free reads and monitored admission responses. The prior script is still preparation-only; a reviewed execution harness/stop controls must be implemented before approved load execution. Larger stages and checkout bursts require their own fixture/pacing/cleanup approval. A full-success 100-tracker/checkout target additionally needs the shared-admission/hosting architecture decision, not a security bypass.
