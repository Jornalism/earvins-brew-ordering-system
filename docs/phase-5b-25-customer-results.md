# Phase 5B — approved LOCAL 25-customer result

Date: 2026-10-17. Run `2107a7f3-d3b3-45e0-a65b-03449a68f13d`.

## Readiness and corrections

The previously reported catalog timeout was **not reproducible** with the existing scoped LOCAL launcher and isolated optimized build. The first diagnostic catalog response returned HTTP 200 in 142 ms; the harness subsequently required successful 200/ETag and conditional 304 responses before creating sessions. No evidence established a persistent application/database defect, so no speculative application patch, SQL privilege change or security relaxation was made. The exact cause of the earlier timeout remains unconfirmed; an open TCP port alone was not accepted as readiness.

The first execution attempt stopped **before customer traffic** because its private journal directory had an empty protected DACL. Reproducing the old PowerShell constructor in memory produced two errors and zero access rules: string SID construction failed, and non-terminating PowerShell errors had not stopped the command. The harness now uses typed SID/access-rule constructors, terminating errors and explicit checks for exactly two FullControl allow rules (owner and SYSTEM). The initial empty directory was repaired using exact-path `icacls` owner/SYSTEM grants, confirmed empty, and retained. No database fixtures were created by that failed preflight.

The successful retry used `.next-guest-tests`, not the manual port-3002 build. Docker Linux, PostgreSQL/Auth/Storage health, local-only CLI/configuration, all eight active DB-generated QR mappings and optimized catalog validators passed. Original three order IDs and hashes were recorded privately before traffic. No customer identities, QR values, cookies, CSRF values, credentials or MFA secrets appear in this report.

## Actual workload

- 25 independent HTTP guest sessions, 25 peak overlapping workflows and 25 accepted orders.
- One arriving customer every ten seconds; checkout rendezvous followed by one submission every ten seconds. This is **not 25 simultaneous checkout writes**.
- Real menu/product/cart/status HTML, catalog/category data, private photos, backend QR validation, cookie/CSRF creation, authoritative orders, same-key retries and authorized tracking.
- 306 status API reads, 25 refresh/reconnect sequences and 25 cross-guest ownership probes.
- Browser category selection and carts were modeled logically in the HTTP harness; real React/browser interactions were verified separately below. Not 25 browser instances; JS/CSS/font delivery, rendering/LCP and CDN performance are not represented.
- Customer request measurement: 633.099 seconds (10.55 minutes); complete harness including readiness/audit/cleanup: 637.191 seconds. Two HTTP readiness probes and SQL/resource observers are separate, not included in customer RPM.
- Existing HTTP/guest/session/IP/table/unpaid quotas, MFA, CSRF, RLS, price approval and restricted-login protections unchanged. No spoofed IP headers, challenge bypass, rate-limit resets or SQL-created orders.

## HTTP measurements

| Metric | Result |
| --- | ---: |
| Customer request attempts | 884 |
| Average requests/minute | 83.78 |
| Peak rolling 60-second requests/minute | 105 |
| Successful 2xx/304 | 834 |
| Successful latency: mean / p95 / p99 | 30.42 / 56 / 61 ms |
| All-response p95 / p99 | 56 / 61 ms |
| Unexpected 4xx / 5xx / transport failures | 0 / 0 / 0 |
| Rate-limited responses | 0 |
| Intentional 401 session-required responses | 25 |
| Intentional 404 foreign-order denials | 25 |
| Conditional 304 responses | 75 |
| Response body bytes, excluding headers/TLS | 19,917,232 |

Status distribution: 734 HTTP 200, 25 HTTP 201, 75 HTTP 304, 25 HTTP 401 and 25 HTTP 404. Expected security denials are not service failures.

Endpoint attempts: menu 25; initial catalog 25; table validation 25; guest session GET/POST 50; photos 228; product HTML 25; cart HTML 25; pre-checkout catalog 25; checkout 25; idempotent retry 25; tracking 306; refresh HTML 25; reconnect catalog 25; reconnect image 25; ownership probe 25.

## Resources

63 ten-second observations, during load only (the browser/build checks ran afterward):

- PostgreSQL container peak CPU: **2.74%**, as reported by Docker; this is not whole-host CPU.
- PostgreSQL container peak memory: **3.08% of its 7.462 GiB limit**, approximately 235 MiB. First/last samples: 210.9 / 202.5 MiB.
- Peak sampled database connections: **29 of 100**, including background Supabase and observer connections; peak sampled active: **1**. Ten-second samples can miss short bursts and are not exact instantaneous maxima. The application pool remains bounded to four connections.
- Application working-set peak: **123.45 MiB**; harness RSS peak: **84.34 MiB**.
- Application CPU increase between first/last samples: 5.21875 CPU seconds over 620.244 wall seconds (about 0.84% of one core on average). This omits startup CPU before the first sample.
- Shared Windows/Docker hardware and observer overhead apply. No Cloudflare CPU-budget, hosted Supabase, long-running soak or free-tier quota claim follows from this local result.

## Integrity and cleanup

- All 25 successful responses matched persisted orders; all 25 same-key retries returned the existing order.
- Duplicate orders: **0**; duplicate daily queue numbers: **0**; lost successful orders: **0**; incorrect authoritative/item totals: **0**.
- All **25/25** foreign-order reads returned 404; none were inconclusive/throttled.
- Exact run hashes, keys, note markers, order IDs, expected totals and LOCAL flags were verified. Cleanup also locked and rechecked unpaid/unheld/unrefunded Pending Payment fixtures inside its transaction.
- Approved operator-only cleanup removed exactly **25 orders and 25 guest sessions**, their children and run-scoped request events. Transaction-local replica mode was necessary for immutable/no-delete test-record triggers; it restored origin before commit. No permanent grants, global trigger disabling, RLS changes or resets.
- Repeated cleanup verification returned `already-clean-or-no-fixtures` without mutation.
- Independent final audit after browser checks: **3 orders, 108 products, 108 image objects, eight tables**; zero load markers, owned load guests or run events; zero orphaned items, customizations or status-history rows.
- All three pre-existing order/item/customization/status-history fingerprints still match the privately recorded baseline. Their IDs and contents are intentionally not published.
- Historical queue counters remain present. The 2026-10-17 counter increased from **179 to 207**: 25 load orders plus three separate browser fixture orders. Earlier counters remained 298 and 363. No number was reused/decremented during cleanup.

## Separate validation

- Offline harness safety/regression suite: **25 passed** (including the new ACL-construction regression).
- Customer browser workflow: **3 passed**, at 375×812, 768×1024 and 1440×1000. Real photos, image-free details/cart, options/notes, durable cart, counter checkout, real queue, refresh, status updates and isolation; exact browser fixtures cleaned, counters retained.
- New read-only MFA admin visibility canary: **3 passed**, same widths. Disposable LOCAL café-admin accounts log in with verified TOTP; unauthenticated access is denied, current order cards/statuses are visible, refresh works and no horizontal overflow occurs. No product edits or order transitions by these admin canaries; disposable accounts removed. No secret-bearing screenshots/traces.
- Existing performance browser suite: **15 passed**, same widths: category switching, conditional catalog/photos, focus coalescing, status cadence/terminal stopping, hidden/offline recovery and Retry-After behavior. Scheduling cases use intercepted responses and virtual clocks; they are not another database load test.
- Lint and typecheck: passed. Isolated production build: **passed**, Next.js 16.4.1; all application routes remain dynamic. No manual port-3002 build overwrite.
- No customer/admin design or application-source changes; manual port-3002 server/build left untouched. No hosted access, credential edits, migrations, deployment, paid resources, Git operations or larger load stage.

## Assessment and next approval

**25 overlapping customers are supported comfortably by this tested, paced LOCAL HTTP workload.** Checkout throughput measured here is six new checkouts/minute, not a burst-capacity result. Staff payment handling was not simulated during load; browser checks separately cover status behavior/admin visibility.

Do not extrapolate to 50–100 customers or Workers Free. Remaining constraints include the shared process-local 180/minute ingress bucket (especially Preparing trackers at six reads/minute each), shared-Wi-Fi IP/table/session limits, private-image live authorization/Storage revalidation, per-process pooling, distributed admission design, Workers runtime/transport compatibility, owner-approved production catalog and backup/outage procedures. Those architectural changes and larger/burst tests require separate approval.

Private raw report/journal: `tmp/load25-2107a7f3-d3b3-45e0-a65b-03449a68f13d/`, protected owner/SYSTEM ACL and Git-ignored. Do not publish its row identifiers or hashes. The updated local harness, harness regression test and admin visibility canary are the only code changes in this turn.
