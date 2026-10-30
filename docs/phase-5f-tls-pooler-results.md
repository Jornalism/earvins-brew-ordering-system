# Phase 5F — isolated TLS / pooler results

2026-10-18, Asia/Manila. **NOT deployment-ready:** Node TLS/pooling passed;
the tested workerd PostgreSQL TLS path did not. No hosted Supabase, Cloudflare
deployment, paid service, Git write, original asset/UI edit, app credential edit
or existing database reset/configuration change was performed.

## Isolation and versions

Created a separate disposable PostgreSQL **17.11** instance, PgBouncer **1.25.2**
transaction/session poolers and a separate Node/workerd runner. Used pg **8.23.1**,
Wrangler **4.151.1**, workerd **1.20261012.1**, esbuild **0.28.2** and Node 24 image.
Docker base images are digest-pinned in the two Dockerfiles. Main package/lock
files and the existing Next/vinext development setup were not changed.

- Dedicated UUID-labelled **internal Docker network**, no published host ports,
  no shared Supabase network, no Docker socket in the runner, no privileged
  container. Both test clients and workerd run inside this network.
- Existing Supabase volume/config/credentials were never mounted. PostgreSQL
  test data and copied Linux-mode TLS keys use tmpfs; runtime-generated secrets
  are in a separate owner/SYSTEM-protected temporary directory, never the repo.
- Generated one-day private test CA/server certificates, an unrelated negative
  CA, new random administrator/operator and restricted-login passwords. They are
  not copies of local café or hosted credentials.
- PostgreSQL rejects plaintext host connections and uses SCRAM authentication.
  Poolers require frontend TLS and use backend `verify-full` with the test CA.
  Each ordinary connection uses the restricted NOINHERIT login with only SET
  membership in `earvins_guest_server`, no administrative/BYPASSRLS capability.
- Applied unchanged migrations 001–008 ONLY to the new instance. Auth/Storage
  schemas are minimal test stand-ins: these tests do **not** emulate real Auth
  JWT issuance/TOTP or Storage HTTP service behavior. Synthetic developer rows
  explicitly approve only the separate PHP 7 fixture, not café placeholder prices.

Initial setup guards stopped attempts because Docker Desktop does not expose
published ports on an internal network. A non-internal-network proposal was
rejected by safety review and **was not applied**. The safer redesign moved the
client/runtime inside the internal network instead of relaxing isolation.
Other harness fixes: empty port-bindings object versus null; inherited anonymous
pooler data volume replaced by tmpfs; `gosu` rather than unavailable `su-exec`;
React lint reserved helper name; standalone ESM createRequire path and the
`workerd` export condition for pg-cloudflare. No database security relaxation.

## Verified results

**25 Node database/transport/application-helper checks passed**, plus three real
SQL security suites on the isolated database and six offline connection-lifecycle
regressions. Lint and typecheck passed after harness fixes.

| Area | Observed result |
| --- | --- |
| Direct, transaction and session TLS | Client socket encrypted/authorized and `pg_stat_ssl.ssl=true` on database leg |
| Bad CA, wrong DNS name, plaintext | Rejected on all three Node paths |
| Pooler/backend CA mismatch | Bad-CA pooler request rejected; no plaintext fallback configured |
| Least privilege | Direct order reads, product INSERT and elevated role assumptions denied |
| Exact application helper | Original privilege audit, restricted role, transaction/timeouts and cleanup passed through TLS transaction pooler in Node |
| Protected order functions | Guest ownership, authoritative PHP 14 total (2 × 7), unapproved-price rejection passed |
| Idempotency and concurrency | Four same-key independent clients returned one order; four distinct owners received unique queues, in both pool modes |
| SET LOCAL and advisory locks | Role/timeout state cleared after commit; transaction lock blocked peer and released on commit in both modes |
| Pool exhaustion | Two pinned backends made third request fail within bounded ~2-second wait; fresh transaction recovered |
| Connection interruption | Terminated only the owned isolated test backend; new connection/transaction recovered |
| Silent-server timeout | Roughly two-second connect timeout, followed by successful connection |
| Manila midnight | Independent pooled orders at simulated 15:59:59/16:00:00 UTC received queue 001 on separate Philippine dates |
| SQL security suites | price_approval.sql, atomic_product_save.sql, schema_security.sql passed on real PG 17 |
| Offline lifecycle | Success/error/connect-failure/abort/four-slot admission/ten-second deadline tests passed |

The midnight test replaces only the clock function in the disposable instance,
restoring it afterward. It is not a live hosted-midnight exercise. No existing
Supabase counter or clock function was changed. No quotas were raised to obtain
these results; the default guest/unpaid/table protections remained in force.

Transaction pooling is the better **candidate** for short request-owned database
transactions: it frees the backend on transaction completion. Session mode also
passed this transaction-only workload but pins a backend until client disconnect.
Neither was tested with session-level advisory locks, LISTEN, temporary tables
across transactions or named prepared statements; the application must not depend
on those for transaction pooling. The experiment disables named-statement pooling.
[PgBouncer configuration](https://www.pgbouncer.org/config) documents these modes.

## Workerd: real blocker, not a pass

The isolated HTTP health route works. The PostgreSQL TLS request fails with HTTP
503 and `Connection terminated unexpectedly`. A separate native socket probe
completes PostgreSQL SSLRequest, then forces a TLS write/read using a nonexistent
probe user (no password): it fails with `Network connection lost.`

The exact same certificate/CA/login/helper works in Node. **Root cause beyond
the workerd TLS-upgrade path is not conclusively established**. A private-CA
trust/driver runtime mismatch is a hypothesis, not a proven statement that all
Workers TLS or public-CA Supavisor endpoints are unsupported. Creating a socket
or resolving `opened` alone was explicitly rejected as TLS verification evidence.

Four workerd TLS-dependent cases failed: positive/repeated DB access,
four-operation admission with successful transactions/recovery, abort/recovery,
and ten-second deadline across consecutive statements. Wrong-CA/name requests
also returned 503, but **that is inconclusive without a positive TLS control**;
it is not counted as certificate-validation success. The replay harness now
requires that positive control. No `rejectUnauthorized:false`, plaintext
fallback, navigator spoof, service-role access or relaxed RLS was introduced.

The four-operation and deadline implementation remains covered by offline tests,
and its Node audited helper passes TLS. Those facts do **not** substitute for
successful encrypted workerd lifecycle tests. Workerd failure clean-up left zero
isolated restricted-login backends/active queries after the idle drain.
The Node interruption test terminates an owned isolated backend; an actual
client-request AbortSignal across TLS was not separately certified. The offline
abort test is not evidence of encrypted HTTP-abort behavior. Include that case
in the next positive-TLS lifecycle matrix rather than treating it as complete.

## Measurements and limits

Final three sequential connection + SELECT 1 + close samples (milliseconds):

| Node path | Samples | Mean |
| --- | --- | ---: |
| Direct verified TLS | 24.61, 23.46, 25.11 | 24.39 |
| Transaction pooler verified TLS | 23.58, 19.71, 15.96 | 19.75 |
| Session pooler verified TLS | 16.29, 21.33, 19.76 | 19.13 |

Tiny same-machine samples, not capacity estimates or Cloudflare wall/CPU billing.
Backend reuse reduces setup in this sample; Workers healthy DB latency could not
be measured. Pool size was two per mode, reserve zero, eight maximum clients,
two-second wait/connect bounds, restricted role connection limit eight. The
Workers failure window sampled one remaining backend; final idle drain had zero.
This is **not** a peak concurrency bound inferred from successful Workers traffic.

Two workerd process RSS samples: **82,040 / 121,616 KiB**. Combined OS CPU during
the failing request window: **810 ms**. Node harness max RSS: **253,168 KiB**.
These include local runtime/routing/native work; Node includes bundling/test
orchestration. They are not billed per-invocation CPU or isolate memory. Workers
Free capacity/cost headroom remains unproven. No 25–100-customer load test ran.

In production, four per-isolate operations multiply across isolates/instances.
Only a real shared pooler/role budget limits total database connections; exhausted
queues must fail boundedly and clients retry with the **same** idempotency key.
TLS/SCRAM setup has cost even when backend connections are pooled. Shared café
Wi-Fi still requires reviewed distributed ingress/session/checkout protections;
do not trust arbitrary client IP headers or permanently ban everyone sharing NAT.
No paid service was activated, and zero monthly platform fees are not guaranteed.

## Hosted recommendation and approval gates

Keep **Supabase shared Supavisor transaction mode** as a conditional candidate,
with a dedicated scoped login, authenticated/hostname-verified TLS, no named
prepared statements, transaction-scoped role/context and request-owned sockets.
Supabase documents custom-role pooler usernames and the transaction/session modes
in its [connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres).
Local PgBouncer success is not a Supavisor certification: tenant authentication,
TLS chain/SNI, session_user identity, prepared statements, timeout/reset/cancel
behavior and quotas all need actual provider validation after separate approval.

Exact next steps:

1. Approve a narrowly scoped LOCAL investigation of workerd StartTLS trust/driver
   compatibility, including a supported trusted-CA configuration or reviewed
   alternative transport. Do not disable verification to obtain a green test.
2. Obtain positive/negative TLS controls, then rerun successful workerd ownership,
   admission, abort, deadline, idempotency and advisory-lock tests. Profile actual
   successful per-route CPU/isolate memory; local process RSS is insufficient.
3. Only then request separate hosted read-only preflight, backup/migration and
   least-privilege account provisioning approvals. Hosted Supabase remains
   untouched; no local fixture, password or PHP 1 ordering capability is copied.
4. Resolve shared ingress, production-secret/activation default-off controls,
   exclusion of test artifacts and owner confirmation of real prices/options.
5. Request explicit private deployment approval and bounded hosted tests. No
   present result authorizes deployment or public ordering.

## Files and replay

Added only `scripts/phase5f/`: Dockerfile, Worker.Dockerfile, entrypoint.sh,
bootstrap.sql, run.mjs, client.mjs, worker.ts, cloudflare-sockets.d.ts; and this
report. Main application source, UI, existing migrations, configs, credentials,
original assets and dependency manifests were not changed.

Replay requires rebuilding the disposable images (registry/package downloads
occur **before** credentials/network attachment), then running the orchestrator:

```powershell
docker build --label earvins.phase=5f -t earvins-phase5f-tools:local scripts/phase5f
docker build --label earvins.phase=5f-worker -f scripts/phase5f/Worker.Dockerfile -t earvins-phase5f-worker:local scripts/phase5f
node scripts/phase5f/run.mjs
```

The run intentionally exits nonzero while workerd TLS is blocked. It is not a
deployment command or a command to apply migrations to the café Supabase stack.
Cleanup uses exact UUID labels, mount/network checks and guarded temporary paths,
including on ordinary errors/signals. No global prune/reset or deletion by guessed
record ownership is permitted. Cached base/build layers contain no runtime secrets.

## Final cleanup / original-stack verification

- No Phase 5F containers or networks remain; zero temporary `earvins-phase5f-*`
  directories remain. All ephemeral database records, certificates/private keys,
  passwords and compiled runtime bindings were removed with their exact resources.
- Two unused custom experiment images were removed after verifying their labels
  and that no container used them. Base/build caches may remain; no global prune
  was run. The static harness can recreate the experiment with fresh credentials.
- An early anonymous empty pooler volume was matched through Docker mount events
  to its exact Phase 5F container label/name and removed, never guessed by age.
  Only the three pre-existing named Supabase volumes remain in the inventory.
- Existing café database: **3 orders, 108 products, 108 image objects, 8 tables**.
  All three original order/item/customization/status-history fingerprints match
  the protected baseline; no guest-app connections remain. Existing SSL remains
  off, proving it was not enabled/restarted as part of this isolated exercise.
- Historical counters remain: 2026-10-15 = 298; 2026-10-16 = 363;
  2026-10-17 = 213; 2026-10-18 = 31. No existing queue number was consumed by 5F.
- Final lint and typecheck passed. Main application, migrations, `.env.local`,
  original design/image files and existing credentials were not edited.

**Stop state:** local experiment ended and cleaned up, with the workerd TLS
blocker explicitly unresolved. No private/production deployment approval follows.
