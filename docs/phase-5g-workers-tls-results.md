# Phase 5G — LOCAL workerd PostgreSQL TLS resolution

2026-10-18, Asia/Manila. **The isolated LOCAL TLS blocker is resolved. This is
not hosted Supavisor validation or certification of Workers Free capacity.**

## Diagnosis and correction

The Phase 5F private test CA was supplied as `pg.ssl.ca`. Installed pg 8.23.1
selects pg-cloudflare in Workers; its secure-stream implementation forwards
options to native `cloudflare:sockets.startTls()`, rather than Node's
`tls.connect()`. The native socket API does not accept Node's `ca` option.
Supplying a CA as a Worker variable therefore did not install it in workerd's
outbound trust store. A generic native TLS read failure became a pg connection
termination and HTTP 503.

The evidence-supported correction is **local runtime trust configuration**, not
a different password, broader database grant, plaintext fallback, certificate
verification bypass, or vinext UI change. A direct workerd configuration uses
`Network.tlsOptions.trustedCertificates` with only the disposable test CA and
`trustBrowserCas=false`. Network access is limited to the three disposable
database/pooler IPv4 addresses. A second otherwise equivalent workerd process
trusts only the unrelated negative CA. No system-wide CA store is modified.

With this configuration the native PostgreSQL SSLRequest + TLS Startup/read
probe returns HTTP 200, and the original audited transaction helper succeeds.
The same database through the wrong-trust runtime returns 503. A wrong DNS
alias, pointing at the same pooler but absent from the certificate SAN, also
returns 503. Thus both negatives have a successful positive TLS control.
The runtime enforces trust/hostname checks; Node-style per-request CA pinning is
**not** claimed to work in pg-cloudflare.

This isolates the earlier failure to the private-CA/emulator trust boundary;
no driver replacement or timing/abort workaround was needed. It does not prove
that an arbitrary hosted certificate chain is trusted by deployed Workers.

Primary sources reviewed:

- [Cloudflare TCP sockets](https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/): native StartTLS and its stream lifetime.
- [workerd socket API](https://github.com/cloudflare/workerd/blob/main/src/workerd/api/sockets.h): TlsOptions lacks a `ca` member.
- [workerd configuration schema](https://github.com/cloudflare/workerd/blob/main/src/workerd/server/workerd.capnp): outbound Network TLS trust settings. The installed runtime schema is used by the experiment, not downloaded code.
- [Cloudflare node:tls](https://developers.cloudflare.com/workers/runtime-apis/nodejs/tls/): a supported API, but pg's Workers path does not automatically use it.

## Files and replay

Modified only isolated experiment files:

- `scripts/phase5f/run.mjs`: optional `--trusted-runtime` mode and copy of the test runtime helper.
- `scripts/phase5f/client.mjs`: strict positive control, independent wrong-trust runtime, workerd checkout/security checks.
- `scripts/phase5f/worker.ts`: bounded fixture actions for protected transactions; never imported by application routes.
- Added `scripts/phase5f/trusted-runtime.mjs`: two local workerd processes, narrow outbound network/CA configuration, bounded readiness and shutdown.
- Added this report.

Main application source, dependencies, migrations, `.env.local`, UI, images and
working Next/vinext configuration are unchanged. TLS is injected only into the
disposable copy of the original database helper. Its audit, four-operation
admission, restricted role, transaction semantics and deadlines remain intact.

Replay from the project root (LOCAL disposable environment only):

```powershell
docker build --label earvins.phase=5f -t earvins-phase5f-tools:local scripts/phase5f
docker build --label earvins.phase=5f-worker -f scripts/phase5f/Worker.Dockerfile -t earvins-phase5f-worker:local scripts/phase5f
node scripts/phase5f/run.mjs --trusted-runtime
```

The original Wrangler comparison remains available without the flag. It does
not configure private CA trust and is expected to fail the private-CA positive
TLS control. Do not change it to ignore certificate errors.

All tests use a new UUID-labelled internal Docker network with no published
ports, no Docker socket or existing Supabase mounts in the runner. New random
credentials/certificates are ephemeral. PostgreSQL 17.11 and PgBouncer 1.25.2
run in memory-only disposable containers. pg 8.23.1, workerd 1.20261012.1 and
Wrangler 4.151.1 remain the Phase 5F versions. No hosted endpoint is tested.

## Final verification

**39 checks passed: 25 Node/transport/helper checks and 14 workerd/drain checks.**
Three real PostgreSQL SQL suites also passed: `price_approval.sql`,
`atomic_product_save.sql`, `schema_security.sql`. Six offline connection-lifecycle
tests, lint, typecheck and the separate-output Next.js production build passed.

Workerd results:

- Native TLS probe and six repeated restricted-login requests: HTTP 200.
- Wrong runtime CA and wrong hostname: HTTP 503, without plaintext retry.
- Raw protected-table read: denied, SQLSTATE 42501.
- Transaction advisory lock blocks an independent request and releases on commit.
- Browser-supplied price/total fields: rejected, SQLSTATE 22023.
- Four simultaneous same-key submissions: one authoritative order, PHP 14 total
  (2 x approved PHP 7 fixture). No café placeholder-price exception used.
- Four independent owners: four additional orders with distinct queues and PHP
  14 totals; no queue duplicated with the first order.
- Another guest's order retrieval: denied, SQLSTATE 42501.
- Changing the fixture price invalidates approval; a fresh submission is denied,
  SQLSTATE 22023. Fixture restored/explicitly reapproved only in the disposable DB.
- Four overlapping operations succeed; fifth receives bounded 503; retry works.
- AbortSignal during encrypted query receives 503; fresh request recovers.
- Consecutive statements exceed the ten-second operation lifetime: bounded 503
  at 10005 ms; subsequent connection succeeds.
- After runtime shutdown and pooler idle drain: zero restricted-login backends
  and zero active queries.

Node direct/transaction/session paths additionally cover bad CA, wrong hostname,
plaintext rejection, backend pooler CA mismatch, login privileges, transaction
settings, exhaustion, interrupted connection recovery, ownership, approval,
idempotency and concurrent queues. The independent-connection Manila-midnight
test passes using an isolated substituted clock, restored afterward. Midnight
was **not** tested by changing an existing database or wall clock.

Initial iterations were not all passes: a Cap'n Proto import search path was
fixed; an assertion was changed to inspect backend TLS with the disposable test
operator (the restricted role cannot see all TLS statistics); valid-order
fixtures were separated from deliberately unsupported price fields. These were
harness corrections, not changes to database security or checkout rules.

Auth/Storage schemas in this disposable database are minimal test stand-ins.
This run does not retest real Supabase Auth/TOTP or Storage HTTP services. No
frontend redesign, browser MFA enrollment or real-account mutation was needed.

## Observed resources, not hosted billing measurements

Six workerd audited database-request wall times: 86.97, 82.62, 33.24, 32.28,
33.64, 31.18 ms. They include HTTP, connection/authentication, privilege audit,
transaction and query; they are **not isolated handshake latency or CPU time**.

Three Node connect + SELECT + disconnect samples per path:

| Path | Samples (ms) | Mean (ms) |
| --- | --- | --- |
| Direct TLS | 29.89, 25.56, 24.94 | 26.80 |
| Transaction pooler | 17.64, 18.77, 19.17 | 18.53 |
| Session pooler | 18.06, 17.58, 18.20 | 17.95 |

At the bounded admission sample, two restricted-login PostgreSQL backends were
observed (transaction pool configured for two). This is a sample, not proof of a
global deployment-wide connection ceiling. Two workerd processes reported RSS
72392/56076 KiB and aggregate OS CPU delta 580 ms across the complete test window.
Neither value is per-invocation billed CPU or V8 isolate memory. The small test
does not establish café capacity or compliance with Workers Free's 10 ms CPU,
128 MB memory and 100000 requests/day limits.
[Cloudflare limits](https://developers.cloudflare.com/workers/platform/limits/).

The per-isolate four-operation guard is not a distributed database budget.
Connection setup/SCRAM, repeated audits, SSR, shared ingress limits and many
isolates remain deployment concerns. No high-volume load test was performed.

## Strategy comparison and recommendation

| Strategy | Assessment |
| --- | --- |
| Current pg/native sockets + shared Supavisor transaction pool | Preferred candidate: smallest application change, request-owned connections, one explicit transaction with SET LOCAL, no named prepared statements or pipelining. Verify actual hosted TLS chain/custom-login behavior separately. |
| Supavisor session pool | Fallback if real transaction-mode incompatibility is demonstrated; pins database backends longer and increases exhaustion risk. Not needed for the tested transaction-scoped locks/settings. |
| Another supported Workers SQL client / node:tls stream | Possible isolated alternative, but unnecessary to fix the diagnosed trust configuration. Would require its own negative-certificate, lifecycle and authorization matrix. Do not assume Node TLS options work through every driver. |
| Hyperdrive | Not a drop-in choice: its official unsupported-feature list includes advisory locks. Do not remove the queue/rate-limit locks to make it fit. |
| HTTPS RPC/gateway | Requires a separately reviewed server-authenticated gateway and narrowly granted transactional entry points; current private guest functions are deliberately not public API RPCs. No service-role/browser or anonymous privileged-RPC workaround. Not implemented. |

[Supabase connection guidance](https://supabase.com/docs/guides/database/connecting-to-postgres)
recommends the shared transaction pooler for edge/serverless clients. The shared
pooler is the Free-plan candidate; no paid dedicated pooler or IPv4 add-on is
proposed. Custom least-privilege credentials must be provisioned separately,
never the dashboard administrator login for ordinary requests. Certificate chain
and hostname verification must remain mandatory on the actual endpoint.
[Supabase SSL guidance](https://supabase.com/docs/guides/platform/ssl-enforcement).
[Hyperdrive unsupported features](https://developers.cloudflare.com/hyperdrive/reference/supported-databases-and-features/).

The local Cap'n Proto CA configuration is an emulator harness setting, **not a
deployable Wrangler custom-trust promise**. If the actual endpoint needs a CA
not trusted by deployed native sockets, stop for an approved transport/gateway
design; do not disable verification. Likewise, locally verified PgBouncer is a
pooling analogue, not Supavisor itself. Pooler-to-database hosted verification
has not been inspected or certified.

## Preservation, cleanup and next approval

Exact UUID-labelled disposable containers/network and ephemeral credentials,
certificates and database data are removed by the runner even on failed tests.
The two verified unused experiment image tags were also removed after validation;
ordinary base-image/BuildKit caches may remain and contain no runtime credentials.
Existing Supabase was never a write target. The read-only preservation check
confirms all three original complete order fingerprints match, with 108 products,
108 Storage images and eight tables. Existing counters remain 298/363/213/31 for
2026-10-15/16/17/18 respectively. No original assets or credentials were changed.

**Next approval:** read-only hosted Supabase preflight, beginning with the exact
Dashboard pooler endpoint's DNS/certificate chain and compatibility/privilege
inventory. No guessed hostname, account provisioning, migrations or deployment
is authorized by this phase. If a restricted hosted login does not yet exist,
prepare provisioning for separate approval before authenticated application tests.
Then validate real Supavisor identity/audits/transactions and Workers certificate
trust, secure production configuration guards and distributed request protection.
Only afterward consider separately approved private online deployment/profiling.
Public checkout stays disabled; PHP 1 local-only capabilities must not be shipped.
