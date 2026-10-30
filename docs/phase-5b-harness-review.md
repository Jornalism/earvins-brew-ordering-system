# Phase 5B — harness preparation and approval gate

**Completion addendum, 2026-10-17:** The user subsequently approved the 25-independent-HTTP-session model and conditional exact-record cleanup. The controlled run completed successfully; see `docs/phase-5b-25-customer-results.md`. The original review below is retained as the historical approval/safety record. No larger test is authorized. A journal ACL constructor bug was fixed before traffic; production/application/database security was not changed.

Date: 2026-10-17. **The 25-customer test has NOT run.** The request explicitly says to prepare and stop for approval if no reviewed execution harness exists. Inspection found only the previous plan-only generator and small read-only cache measurement, so this gate applies.

## Read-only prerequisite findings

- Docker local named-pipe context: verified; Linux engine, 12 logical CPUs reported.
- Local PostgreSQL, Auth and Storage containers: running and healthy.
- PostgreSQL 17.11; eight migrations; 108 products; eight café tables; three existing orders.
- Existing database limits unchanged: three new orders/minute/guest, ten/hour/guest, two unpaid/guest, IP challenge 30 new orders/minute, table challenge 15/minute, 120 session creations/hour/IP. HTTP ingress remains 180/minute.
- A restricted-login read-only catalog call returns all 108 records. Database container diagnostic snapshot: approximately 0.60% CPU and 201.5 MiB memory. This is an idle/preflight snapshot, **not load utilization**.
- The isolated `.next-guest-tests` production build artifact exists. However, readiness is **not yet verified**: the test launcher was initially slower than the short readiness window; a longer probe reached a listener but `/api/catalog` exceeded its ten-second timeout. No successful optimized ETag/304 proof was obtained in this turn.
- Therefore do not substitute the older port-3002 build or start load against an unready server. The short-lived preflight processes were stopped by their exact owned PIDs. The existing manual port-3002 server was left alone.
- No hosted resources, credentials, original images or application/UI files were changed. Readiness probes create no sessions/orders. The restricted SQL read and diagnostics used LOCAL resources only.

## New files

1. `scripts/load25-core.mjs` — fixed scenario, URL/argument restrictions, metrics, provenance checks and scoped cleanup SQL builder.
2. `scripts/load25-local.mjs` — default offline plan; separately gated LOCAL execution and cleanup modes.
3. `scripts/test-load25-harness.mjs` — offline rule tests and actual cleanup SQL in a disposable in-memory PostgreSQL stand-in.
4. `docs/phase-5b-harness-review.md` — this review and approval request.

No database migration, permission grant, dependency, environment-file or application change is proposed in these files. The earlier general plan generator is historical/pre-5A (including its old ten-second tracking example); the new 25-only core uses the Phase-5A Pending Payment interval of 20 seconds. It cannot execute 50/75/90/100 stages.

## Exact workload proposed for approval

**Model: 25 independent HTTP-protocol virtual customers, not 25 rendered browsers.** Each has a real, independent cookie jar, backend-created guest session, CSRF value, idempotency UUID and logical cart. A shared HTTP connection pool does not imply shared guest ownership.

This distinction matters: the executor does not run React, click category buttons, populate browser localStorage or measure CSS/JS/font delivery, LCP, browser rendering CPU or real offline events. It GETs the actual menu/product/cart/order HTML, uses actual catalog/category data and photos, submits actual orders and reads actual authorized statuses. Category switching and cart construction are modeled locally because those actions have no server API; it does not invent a category/cart write endpoint.

Approve this API-capacity model plus separate existing Playwright UI canaries, **or request a full 25-browser model before execution**. A protocol-only result must not be reported as proof of all browser/UI behavior or Workers capacity.

| Step | Proposed activity |
| --- | --- |
| Preflight | Fail unless LOCAL Docker/Auth/Storage/database, eight active QR tables, scoped login and optimized isolated app pass checks |
| Ramp | One new HTTP customer every ten seconds; round-robin across the eight existing DB-generated QR identifiers |
| Browsing | Menu HTML, current catalog, backend QR validation; actual images from up to three populated categories, with think time and sequential image reads |
| Sessions | Unique backend guest cookie/CSRF per customer; initial session GET/401 is intentional; no Auth accounts or staff credentials |
| Cart | Real product HTML; logical single-line cart with quantity one/two and actual supported options; cart/checkout HTML |
| Rendezvous | Wait until all 25 workflows have reached checkout, keeping them live; no burst of 25 writes at once |
| Checkout | One submission every ten seconds; fresh catalog check; only permitted current PHP 1 local prices; each guest's same-key/body retry verifies idempotency |
| Tracking | Each own accepted order every 20 seconds; two-minute hold after the last scheduled checkout; statuses remain Pending Payment unless staff intervene |
| Refresh/reconnect | Order-status HTML refresh, brief think-time pause, same-cookie retrieval and conditional catalog/photo reads; this is protocol recovery, not an actual network outage |
| Isolation | Read a different guest's order using the current guest cookie; count confirmed 404 denials separately from inconclusive 429s |
| Audit | Database rows must match guest hash, key, marker, local-test flag, expected total and response order ID; unique queues; no lost successful orders; historical hashes and counters checked |
| End | Stop only the owned test server; apply separately approved exact-fixture cleanup, or retain records if any safety condition fails |

Approximate duration: ten–twelve minutes including ramp, browsing, checkout pacing and hold; hard runtime cap 15 minutes. Maximum 1,500 customer request attempts; maximum 25 VU workflows. No new products, tables, Auth users, image objects or price edits.

### Local targets and protections

- Hard-coded application origin `http://127.0.0.1:3107`; no arbitrary origin argument. Strict path allowlist, validated QR query UUIDs and redirects rejected.
- Server startup uses the existing scoped LOCAL database login/configuration and hard-coded local Supabase API. No administrator/service-role credentials for ordinary application requests.
- Inherited HTTP proxy variables, environment-proxy mode or injected NODE_OPTIONS cause execution refusal rather than silently rewriting settings.
- One random IP-HMAC key for the owned loopback server for the entire run, following the existing local-launch architecture. It is not rotated on rejection. No spoofed forwarding headers, fake challenge flags, process restarts to evade quotas, policy changes or direct SQL order creation.
- Global retry gate honors 429 Retry-After (at least 60 seconds plus a small delay). Checkout is not repeatedly resubmitted with fresh keys. Rate-limited users remain rate-limited in the report; they are not silently counted as completed customers.
- Stop new work on unexpected 5xx/transport/security failure, p95 successful latency over five seconds in a populated 30-second window, 80% database connection/memory capacity, request/runtime budget or manual interruption. Safety stops are not suppressed to obtain a passing result.
- No full success/capacity claim if all 25 sessions/orders did not complete, invariants were not checked, or essential reads were denied. Confirmed ownership denials and inconclusive throttled probes are separate metrics.

## Metrics prepared

- Total completed request attempts; measurement interval; average requests/minute; peak **rolling** 60-second requests/minute.
- Average/p95/p99 for successful 2xx/304 responses; separate all-response p95/p99. Body bytes exclude headers/TLS. Endpoint counts use labels, never raw QR URLs.
- Intentional initial 401 and foreign-order 404, unexpected 4xx, 429, 5xx and transport failures separately.
- Actual started workflows, established unique guest sessions, peak overlapping workflows, accepted checkout count and per-VU action coverage.
- Ten-second local Docker database CPU/memory samples, database total/active/max connections, Node application CPU/working set and generator RSS. Resource/observer overhead and local shared hardware are disclosed; it is not a hosted benchmark.
- Duplicate order/queue counts, wrong totals, lost successful orders, current order ownership, existing-order/item/customization/status-history hashes and monotonic historical counters.
- Two readiness HTTP probes and SQL/resource samples are out-of-band, separately reported; they are not hidden inside customer RPM.

## Audited cleanup proposal — explicit approval needed

The database intentionally prevents permanent deletion of historical order records. Ordinary guest/staff requests must not receive DELETE privileges.

For disposable LOCAL records only, the proposed operator cleanup uses the existing local operator connection and **transaction-local `session_replication_role=replica` to suppress immutable/no-delete triggers during exact fixture deletion**, then restores origin mode before commit. This also suppresses FK trigger checks in that transaction, so the restricted scope and child-before-parent order matter. **RLS is not disabled, no grants are changed, and the normal application never receives this operator privilege.** This is not an automatic production maintenance mechanism.

Approval must expressly cover this scoped cleanup, not just load traffic. Alternative: retain identified test orders and later handle them through an approved staff/retention process; that is not silently treated as complete cleanup.

Safeguards in the proposed cleanup:

- New run UUID and one note marker per guest, `LOAD25:<run UUID>:VUxx`.
- Private journal under Git-ignored `tmp/load25-<UUID>/`, protected Windows ACL (current user + SYSTEM) **before** writing. Only hashes/IDs/keys/expected totals and integrity receipts are persisted; no plaintext cookies, CSRF, passwords, TOTP, QR identifiers or database URLs.
- Only known guest-token hashes from acknowledged bootstrap cookies, matching creation times, keys, exact single-line marker, expected total, `is_local_test` and captured order ID qualify.
- Fresh SQL checks run after locking exact guest/order rows **inside** the cleanup transaction; an extra order, unknown session event, foreign activity or changed provenance aborts it.
- Paid, held, refunded or any non-Pending-Payment order is retained for review. Staff should not process tagged test orders during the proposed short test window.
- Unknown/lost bootstrap responses cannot be attributed safely: refuse cleanup rather than guess by timestamps. Report retained records and rely on an approved review/expiry process.
- Delete only matching customization/item/status rows, exact unpaid test orders, exact run-IP events and exact guest sessions. No products, images, tables, roles, Auth users, pre-existing orders or queue counters are deleted.
- Queue counters are never reset/decremented. Existing data fingerprints must still match; counters must be monotonic. A normal unrelated new order can remain, but a change to a pre-existing protected order stops automated cleanup.
- Cleanup retries are idempotent when verified fixtures/events are already absent. A crashed run can be reconciled only from its private journal; malformed or unproven journals fail closed.

## Commands — do not execute load yet

Safe offline preview/validation:

```powershell
node scripts/load25-local.mjs
node --test scripts/test-load25-harness.mjs
```

**Only after separate approval and successful optimized-build readiness:**

```powershell
node scripts/load25-local.mjs --execute-reviewed-25
```

If an interrupted run needs recovery, first review its private journal and ensure its test server is stopped. The separately gated `--cleanup-reviewed=<run UUID>` mode never accepts an arbitrary filesystem path or remote database. Do not invoke it without approval of the same cleanup template.

Existing UI canaries can be selected from `tests-local/customer-ordering.spec.ts` after reviewing their own disposable-fixture lifecycle. They provide actual browser validation of size/sweetness/cart/checkout/refresh, not extra unreported load users.

## Validation and current results

- Offline harness tests: **24 passed**, including an in-memory execution of the cleanup template, preservation of an unrelated order/counter, and rollback on payment/marker/bootstrap races. These are disposable stand-ins, not live Supabase cleanup or a 25-user test.
- Lint, typecheck and script syntax validation passed during preparation. No application code changed, so a new production build/load was not used as a substitute for harness approval.
- Docker/Auth/Storage/PostgreSQL are healthy. The optimized isolated app's HTTP readiness remains a blocker as described above; restricted catalog SQL succeeds.
- Actual load users: **0**. Test sessions/orders created: **0**. Load requests/RPM/p95/p99/order-integrity-under-load: **not measured**. Cleanup performed against real Supabase: **none needed**.
- No conclusion about comfortable 25-customer capacity can yet be drawn; no higher-customer stage is authorized or scheduled.

## Approval requested

1. Approve the **25 HTTP-session capacity model plus separate real-browser UI canaries**, or ask for full rendered-browser load preparation instead.
2. Approve the exact LOCAL immutable-fixture cleanup transaction (including transaction-local trigger suppression), or choose retention of test records for reviewed manual handling.
3. Resolve/verify optimized isolated app startup before execution. Do not use the old port-3002 server as a fallback and do not relax security limits.

Stop here. No load execution until these prerequisites are satisfied and the human approves the prepared harness.
