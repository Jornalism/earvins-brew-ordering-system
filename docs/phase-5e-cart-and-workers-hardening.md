# Phase 5E — LOCAL cart reliability and Workers hardening

2026-10-18. LOCAL only. No deployment, hosted resources, migrations, grants,
credential edits, database reset, Git writes or original asset changes.

## Cart root cause and correction

Catalog readiness previously preceded asynchronous table-QR validation. After a
full navigation, an existing cart's QR differed from the temporarily empty
provider QR. `saveItem` rejected the new line, but the product form unconditionally
navigated to `/cart`, making the new item appear lost.

The provider now exposes validation-in-progress separately from catalog loading.
Add is disabled until the table is active, and has accessible validation/error
text. Failed/mismatched/offline validation never clears the cart. URL QR changes
fail closed before the validation effect; stale replies for a different URL or
an offline browser cannot authorize Add. QR/catalog fetches have eight-second
timeouts. Focus, reconnect and periodic browsing revalidation remain supported.

`saveItem` now returns explicit success/failure, rechecks readiness, connectivity,
pending checkout and table identity, and requires durable localStorage before
reporting success. Navigation happens only after success. A synchronous form
guard prevents duplicate submit events for one Add. It does not merge distinct
legitimate additions or change server checkout/idempotency rules. Checkout still
validates the current QR and prices authoritatively. Browser cart state is not
proof of table authorization or order ownership.

## Request-owned database lifecycle

The existing authorization audit and restricted login/function allowlist remain
unchanged. Each operation owns one one-connection pool, transaction, socket and
deadline. Nothing retains idle sockets/timers across requests. Four operations
per module/runtime are admitted, with immediate opaque 503 for excess admission:
there is no cross-request waiting queue or shared waiting promise in this layer.
This does **not** bound all isolates/instances or the hosted database globally.

Connect timeout is two seconds; query timeout six seconds, transaction-local SQL
statement timeout five seconds and lock timeout two seconds. A ten-second overall
deadline and request AbortSignal destroy the checked-out connection. `finally`
releases/end/closes resources and frees admission on success, SQL error,
connection failure or abort. During connect, abort is checked after the bounded
connection attempt. Catalog single-flight followers may also fail when its
owning request aborts; they must retry normally rather than use stale authority.
Image origin fetches combine request abort and a five-second deadline.

A disconnected PostgreSQL backend can remain visible until its running statement
notices disconnection or its statement timeout fires; client socket close is not
proof of instant server cancellation. The real test permits a bounded six-second
drain and verifies zero remaining app connections. No `pg_terminate_backend` or
privileged cancellation grant was introduced. A disconnect during COMMIT is
ambiguous; existing durable same-idempotency-key retry resolves this safely.

## Private images

Storage fetch uses `redirect: 'manual'`, supported by the tested workerd version.
301/302/303/307/308 fail closed, bodies are cancelled, Location is never followed,
and credentials are never forwarded. Only a valid origin 304 with already-held
bytes is reusable. Publication is rechecked before serving bytes/304, responses
remain private with shared-CDN caching prohibited, and MIME/size checks remain.

## TLS / pooler rehearsal — blocked pending separate approval

Current local PostgreSQL reports `ssl=off`; `supabase/config.toml` has SSL and
Supavisor disabled. A restricted-login connection with
`ssl: {rejectUnauthorized: true}` correctly fails because the server does not
support SSL. This is a **negative fail-closed check**, not successful encrypted
connectivity, certificate/hostname validation or pooler certification.

No TLS setting, container, database permission or credential was changed. A full
rehearsal would require separately approved infrastructure configuration and a
controlled service restart. Proposed follow-up:

1. Approve a disposable isolated local TLS/pooler environment, or an explicitly
   reviewed configuration-only restart of the existing stack without reset.
2. Generate a local CA and server certificate with correct loopback DNS/IP SANs;
   keep keys outside tracked artifacts. Verify CA, expiry and hostname, and deny
   wrong CA, wrong hostname and plaintext fallback. Never disable verification.
3. Use existing restricted identity/role checks, not owner/service-role requests;
   approve any alternate local connection allowlist separately.
4. Test real transaction-mode pooling: no named prepared statements/session state,
   transactional SET LOCAL role/context, transaction advisory locks, independent
   idempotent submissions, Manila allocation, abort/rollback/reconnect and bounded
   backend/queue capacity. Verify the identity presented by the actual pooler.
5. Retain original data/counters and stop for any new grants or migration need.

A TLS-terminating sidecar with a plaintext backend would not demonstrate
end-to-end PostgreSQL TLS. No such shortcut is reported as successful here.

## Validation evidence

See final run results below. Browser tests use disposable exact fixtures; counters
are never rewound. `scripts/check-phase5e-local.mjs` compares private fingerprints
of the original three order/item/customization/history snapshots without printing
customer details. It also reports aggregate products/images/tables/connections.

New tests cover delayed real QR responses, full navigation, multiple additions,
reload, duplicate submit events and invalid QR denial without losing saved items.
Offline fault injection covers connect/query failure, four-operation admission,
abort, already-aborted calls and the real ten-second deadline. Independent local
restricted connections cover authorization, rollback, advisory locks and recovery.

| Check | Result |
| --- | --- |
| Offline lifecycle / cache / adapter invariants | 21 passed |
| Real restricted request-owned connection checks | 6 passed; zero connections after bounded drain |
| Existing restricted-login checks | 33 passed |
| Real Supabase Auth/MFA/RLS/Storage/concurrency suite | 56 passed |
| Fresh in-memory migrations 001–008 and schema/security/price/atomic-save SQL | Passed; serialized PGlite is not independent concurrency evidence |
| Real LOCAL price-approval / atomic-save rollback-only SQL | Both passed |
| Next cart readiness at 375 / 768 / 1440 px | 6 passed |
| Workers cart readiness at 375 / 768 / 1440 px | 6 passed |
| Workers table add/QR/download/intercepted-print/rotation/deactivation | 1 passed |
| Workers customer customization/checkout/status/idempotent lost-response recovery | 9 passed across 375 / 768 / 1440 px |
| Workers corrected offline/reconnect/invalid-QR/cross-origin cases | 3 passed across those widths |
| Workers full admin suite | 3 passed, including the formerly failing multi-drink option-editor case |
| Original Next admin login/MFA visibility canary | 1 passed |
| Next private cache/category reuse/terminal and offline tracking | 15 passed across those widths |
| Lint / typecheck / isolated Next production build | Passed |
| Isolated vinext/workerd build | Passed; existing plugin sourcemap/route-classification warnings remain |

The first delayed-QR attempt had an ambiguous test locator (quantity output also
has a status role); it was narrowed to the actual validation message and rerun
successfully. An initial 12-case customer run retained the old compiled offline
test which attempted to click the now-disabled checkout button: nine other cases
passed, three offline cases timed out. Those three were rerun with explicit
disabled/error/reconnect assertions and all passed. No authentication or readiness
assertion was skipped to manufacture success.

Initial real-connection test-loader CommonJS import mismatch was fixed. Its first
immediate backend-count assertion also exposed PostgreSQL's deferred detection of
disconnect during `pg_sleep`; the final bounded-drain assertion documents that
behavior instead of claiming instant server cancellation.

## Bounded LOCAL workerd resource sample

Twenty sequential read-only requests plus two prewarm reads, no order writes:
five each menu HTML, catalog, private image and missing-session denial. Fifteen
200s and five expected 401s, no unexpected response failures. Successful wall
latency mean **197.94 ms**, p95/p99 **348.22 ms**. This is not a load test or a
like-for-like comparison with the earlier Node 25-customer workload.
The earlier Phase 5D twenty-read sample reported 108.30 ms mean wall latency and
671.875 ms aggregate CPU, lower than this run. These are not matched controlled
A/B trials; no performance improvement or CPU headroom is claimed from them.

Two attributed Miniflare workerd processes (routing plus application) accumulated
**1,781.25 ms OS CPU** over the sample/inspector window. Sampled working sets:
**76,546,048 and 147,013,632 bytes**. Per-invocation billed JS CPU and verified
isolate heap/total memory were **unavailable**. Inspector context/heap could not
be verified; no substitute number is presented as an isolate measurement. OS CPU
includes routing/native/GC/inspector overhead; process working set is not the
Workers isolate-memory limit. Neither a Free-tier pass nor a cost/capacity
guarantee follows from these observations. No distributed connection or peak
hosted-resource headroom is claimed.

After the sample, zero app connections/active queries remained. The owned sample
runtime was stopped. Final preservation check: **three original orders**, all
three complete order/item/customization/history fingerprints unchanged; **108
products, 108 image objects, eight tables**. Disposable fixture cleanup retained
historical queue counters; no reset/reuse or global trigger suppression. Product
edit tests restore original fields/bytes; normal version/audit metadata can advance.
Final read-only counter check retained 2026-10-15 = 298, 2026-10-16 = 363,
2026-10-17 = 213. The natural new Philippine date 2026-10-18 reached 31 after
disposable test orders; cleanup did not rewind it.

Final selected browser evidence comprises 44 passing cases across the rows above
(excluding repeated preliminary runs). The initial locator/stale offline-test
failures are documented above rather than counted as successful executions.

## Exact next stage requiring approval

Approve the isolated LOCAL TLS/transaction-pooler rehearsal described above,
including its explicit infrastructure/restart and connection-allowlist scope.
Then resolve distributed ingress protection, production configuration/secret
bindings and LOCAL-capability exclusion before requesting a separate hosted
read-only preflight/private-online-test approval. No hosted action is authorized
or performed by this phase.

## Production remains blocked

No approval to deploy is implied. TLS/pooler validation, shared distributed ingress
protection/trusted IP handling, production fail-closed configuration and secrets,
removal of LOCAL PHP1 capability/review artifacts, real owner-approved prices,
private-pilot access gating and measured hosted CPU/isolate memory remain gates.
Process working set and local OS CPU are not Workers billed CPU/isolate memory.
No 25–100-user test or hosted performance test is authorized in this phase.

## Changed / added project files

- `src/components/catalog-provider.tsx`: explicit table validation, fail-closed
  URL/response matching, reconnect/offline handling and bounded fetches.
- `src/components/order-provider.tsx`: explicit durable cart-save result and guards.
- `src/components/product-form.tsx`: readiness, feedback and duplicate-submit guard.
- `src/lib/guest/database.ts`: request-owned lifecycle and bounded admission.
- `src/lib/guest/checkout.ts`: request abort propagation (authorization unchanged).
- `src/lib/guest/catalog.ts`: request abort propagation and manual image redirects.
- `src/lib/guest/private-image-cache.ts`: cancel rejected redirect/error bodies.
- `tests-workers/cart-readiness.spec.ts`: positive regression replacing known failure,
  multi-add/reload/double-submit/invalid-QR assertions.
- `tests-local/customer-ordering.spec.ts`: assert safe offline-disabled checkout,
  preserved cart and successful reconnect instead of clicking a disabled button.
- `playwright.cart-readiness.config.ts`: shared Next/Workers three-width replay.
- `scripts/test-request-database.mjs`: offline lifecycle fault injection.
- `scripts/test-request-database-local.mjs`: restricted real-connection tests.
- `scripts/check-phase5e-local.mjs`: private original-order fingerprint comparison.
- `scripts/test-workers-experiment.mjs`: updated integrated-lifecycle assertions.
- This report.

TEMP experiment source was refreshed from the reviewed main source and rebuilt.
Original package/lock, Next configuration/scripts, reference assets, styles,
database migrations/configuration, credentials and authentication rules were not
changed. No original image/logo bytes were modified.
