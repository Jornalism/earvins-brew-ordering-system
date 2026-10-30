# Phase 5Q — LOCAL security and Workers image compatibility

20 October 2026. Local website: http://127.0.0.1:3002/admin/products

## Outcome and approval boundary

Investigation, exact SQL proposals, isolated Workers experiments and existing security regressions are complete. **No security migration, database network rebinding or application image-path replacement was applied.** Those operations require the separate approvals specified in this request. Main application/UI/dependency files and credentials remain unchanged. Migration count remains 12.

## 1. Held-product exposure: confirmed root cause

Migration 002's permissive product SELECT policy checks `not is_archived` and active category, but not identity holds. Migration 012 marked pre-existing products published to preserve their previous behavior. The four retained identity holds are unavailable and absent from the protected LOCAL catalog registration, but neither condition prevents direct REST access. Child catalog policies follow visible parent products. `private.image_readable()` similarly checks archive/category and draft rules, not identity holds.

Fresh anonymous requests confirmed:

| Path | Actual result before correction |
|---|---|
| Direct products REST | HTTP 200; four held products visible |
| Sizes / sweetness / image metadata | HTTP 200; 8 / 12 / 4 rows visible |
| Embedded products/options/images REST | HTTP 200; four held products visible |
| Direct authenticated Storage URL using anonymous role | HTTP 200 for all four held photos |
| Customer catalog | HTTP 200; 112 entries; no held products |
| Customer image API | HTTP 404 for each held product |
| Sample existing archived product, children and Storage | No metadata rows; Storage HTTP 400, no bytes |
| Private image helper as public REST RPC | HTTP 404 |
| New Developer draft | Existing 17-check HTTP suite confirms metadata and image isolation |

There are no views in the currently exposed `public`/`graphql_public` schemas. The only anonymous-executable public RPC found is the intended table-QR resolver. Category/section policies expose shared active navigation metadata, not held product identities. GraphQL/table embedding must still be explicitly exercised after the proposed correction; absence of views alone is not proof of every future API boundary.

### Exact proposed correction — NOT applied or executed

Files are deliberately in `supabase/proposals/`, **not** the automatic migration folder:

1. `013_customer_catalog_visibility.sql`: proposed migration 013. Adds a private, RLS-enabled identity-hold registry with no browser grants or application hold-release function; adds restricted customer-visibility helpers and restrictive product/option/image SELECT policies; replaces the Storage read helper with the same visibility decision; rejects future order items for held, archived, unpublished, unavailable or inactive-category products. Published Sold Out products may still be displayed. Staff can manage existing holds/archives, while Owner/Admin still cannot access Developer drafts. Existing creation/MFA/price-approval policies remain.
2. `013_local_hold_registration.sql`: separate exact-four-ID LOCAL operator data registration, with expected-state checks and deterministic product locks. No product names, prices, options, IDs, versions, images or history are overwritten. This file must never be used as hosted identity provisioning.
3. `013_local_catalog_filter.sql`: LOCAL-only overlay adds the visibility predicate to the existing protected catalog capability; no registration writer or new login/table privileges.
4. `013_visibility_tests.sql`: prepared rollback-only assertions for visibility, options, Storage, private registry permissions, Developer/Owner management and existing-JWT ban behavior. It begins a transaction and ends in ROLLBACK. **Not executed**, because even a rehearsal would install the proposed privileged definitions temporarily.

The hold registry's trigger locks its parent product, matching checkout's existing product locks. Hold-versus-checkout races still need independent-connection tests after approval. The SQL is a prepared proposal, not a claim of applied, syntax-tested or production-ready security.

After approval: fresh backup/restore comparison, rollback rehearsal of all three files, Owner/Developer/AAL1/revoked/deleted/banned role matrix, direct REST and embedding, GraphQL where enabled, actual Storage bytes, private RPC denial, warmed-image-cache revocation, ordinary Sold Out visibility, checkout denial, concurrent hold placement, then preservation comparison before committing. No new account is needed. Existing delegated download/upload tokens and already downloaded bytes cannot be retroactively erased; expiry and cache behavior must be accounted for.

## 2. Database network exposure

Docker Engine is running Linux containers. Current PostgreSQL mapping is `0.0.0.0:54322` plus `[::]:54322` to container port 5432. Windows reports wildcard listeners. Bounded TCP probes to two of this machine's own non-loopback interfaces both connected. **An independent external device was not tested**; Windows/LAN firewall behavior is not certified. It is not safe to call this loopback-only.

The persistent database remains on named volume `supabase_db_Earvins-Brew-Website` mounted at `/var/lib/postgresql/data`. No mount/container/configuration change was made. The website itself is bound to `127.0.0.1:3002`. Pooler port 54329 is not enabled. Studio 54323, Kong API 54321, mail UI 54324 and analytics 54327 also have wildcard host mappings, so the proposed rebinding should cover the stack, not just PostgreSQL. Avoid untrusted networks until corrected.

Existing-container published ports cannot be safely converted with an application setting. Changing `db.network_restrictions` is not a replacement for changing Docker host bindings. The supported approach is a controlled stop/start on a loopback-default Docker network. Supabase documents this exact network option and `--network-id`; see [official local-development instructions](https://supabase.com/docs/guides/local-development). Docker explains loopback publication in [port publishing](https://docs.docker.com/engine/network/port-publishing/).

### Proposed maintenance sequence — NOT executed

1. Approve a short LOCAL service interruption; record current named volumes, IDs/hashes, SQL/Storage restore evidence and local-only launcher configuration. Fresh backup must cover the current 144 products/images, not only the earlier 143-record backup.
2. Create a dedicated network after inspecting any existing same-name network:

```powershell
docker network create -o "com.docker.network.bridge.host_binding_ipv4=127.0.0.1" earvins-loopback-local
```

3. Stop the project using its installed CLI without `--no-backup`; restart with the same project/config and network:

```powershell
npx.cmd --no-install supabase stop
npx.cmd --no-install supabase start --network-id earvins-loopback-local
```

These are **approval-dependent commands, not instructions to reset**. Do not run reset, prune, remove volumes or delete backups. Verify the CLI reuses existing data. Do not proceed with newly added unapproved migrations in `supabase/migrations/`.

4. Verify actual IPv4/IPv6 published bindings, unchanged named-volume/data hashes, local Auth/Storage, restricted login/application connectivity and QR ordering. Repeat non-loopback probes; obtain an independent LAN rejection check if available. No wildcard binding may be accepted merely because a network option was set. Roll back to the recorded network if container-to-host test clients break, retaining all volumes and data. Existing disposable test clients using `host.docker.internal:54322` may require isolated same-network routing; do not restore public exposure silently to make tests pass.

No system firewall, DNS, authentication or Windows security setting was modified. Actual external rejection remains unverified because rebinding is awaiting approval.

## 3. Workers image compatibility

The current server-only Sharp dependency is a native Node/libvips path. It remains unchanged and is not a supported native-addon upload implementation inside Workers. The normal existing replacement endpoint also only checks RIFF/WebP headers before Storage UPDATE; binding integration should strengthen **both** replacement and initial draft upload, not just Add Product. Header checks alone do not validate pixels. See [Cloudflare runtime limitations](https://developers.cloudflare.com/sandbox/concepts/) and [Workers Node compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/).

### Isolated experiments actually run

- **Direct workerd derivative verification:** 13 assertions, 12 HTTP requests, workerd 1.20261012.1. Node fully decoded a disposable synthetic image, signed a product/request/hash/size/dimensions/expiry envelope with an in-memory ephemeral key, and a loopback-only Worker verified it through Web Crypto. Forgery, changed bytes, wrong binding, expiry, MIME and size were rejected. Final-run mean local wall latency 8.37 ms (3.36–32.98 ms). CPU and isolate memory were **not measured**. One deliberately trusted-signed corrupt payload was accepted: this demonstrates that signature verification is NOT pixel decoding. This route is not integrated or suitable for accepting arbitrary browser images. Any real offline signer would introduce a new trust/credential workflow requiring approval. Preliminary Windows path/date/network-filter configuration errors were corrected only in the disposable runner.
- **Official offline Images binding:** six checks passed using existing Wrangler 4.151.1 in explicit `--local` mode, not `--remote`. It decoded/resized actual WebP pixels, returned private/no-store WebP, rejected over-1-MiB input, corrupt pixels, PNG with forged MIME and incorrect MIME. Synthetic test image 3316 bytes became 2622 bytes, about 21% smaller, with proportional dimensions. This is a fixture result, not a measured saving across café photos. An initial cold readiness attempt timed out; the subsequent run passed, and the runner now allows a bounded 25-second readiness deadline.
- Experiment processes and their exact mkdtemp directories were cleaned up. No original images, database records, Storage objects or application credentials were used or changed. No hosted binding call occurred.

### Recommended solution — approval before main integration

Prefer Cloudflare's official Images binding for upload-time validation/derivative generation; keep the current Node implementation for ordinary LOCAL Next.js. Use a narrow runtime adapter, not an unconditional Sharp import into a Workers bundle. The [binding documentation](https://developers.cloudflare.com/images/optimization/binding/) supports input streams, output WebP and a low-fidelity **offline** local version. Local support is not production decoder parity; unsupported quality/animation/pixel-limit details must fail closed or be tested separately.

Cloudflare currently documents [Images Free](https://developers.cloudflare.com/images/pricing/) with 5,000 unique transformations/month and no automatic overage charge on that Free plan. New transformations can fail at the quota. This does not require paid Cloudflare Images storage. Confirm actual account entitlement before any later deployment; no service was activated here. Transform **on upload only**, store the derivative privately in Supabase and serve unchanged bytes through existing permission-checked ETags. Do not transform every image view or adopt the documentation's public-cache example for drafts.

Required integration safeguards: current staff/MFA and live role checks before processing; bounded streaming input/output; actual WebP decode, dimensions, animation policy and original-photo fidelity; no source URLs supplied by clients; private output, exact receipt/path association and existing RLS; no signed-upload delegation; upload/replacement retry semantics; no automatic publication; unchanged authoritative checkout prices; quota/decode failure retains a private retryable draft without orphaned public uploads. Existing local replacement and new draft paths must use the same validation contract. Authorization must be rechecked at Storage use time, not replaced by a preprocessing signature.

WASM codecs are possible under [Workers WebAssembly support](https://developers.cloudflare.com/workers/runtime-apis/webassembly/), but whole-image decode/encode needs CPU/memory profiling. No new codec or paid service was installed. Offline trusted derivatives remain an alternative, but the signing experiment shows the security cost and why a browser-generated hash/header is not sufficient.

Workers Free currently has 10 ms CPU/request and 128 MB/isolate, including Wasm allocations. These are not wall-latency limits; the direct verifier's wall timings cannot certify them. Full image-binding plus Auth/DB/upload CPU/memory, resource admission, vinext bundling and hosted behavior remain deployment checks. See [official limits](https://developers.cloudflare.com/workers/platform/limits/).

## 4. Regression and preservation results

- 41 existing draft SQL security checks passed: Developer/AAL2, Owner/anonymous denial, revoked/banned/deleted sessions, duplicate/rollback, unpublished checkout and restricted grants.
- 86 catalog/Owner/category checks passed against the actual 144-record catalog. The reused harness gained an explicit `--phase5q` expected-count mode; preservation/hash assertions remain unchanged.
- 17 draft HTTP/Storage/CSRF checks and 17 installed-menu checkout/ownership/price/idempotency checks passed.
- 10 existing native-image validation/admission checks passed.
- Lint, typecheck and production build passed. Initial experiment-only anonymous-default-export lint warnings were corrected; final lint rerun is recorded in the task output. A standalone Node TypeScript-module classification warning remains non-fatal in the existing native-image test; application package type was not changed.
- Browser checks: existing verified Developer session, Add Product form/focus, category manager, products, order queue, table QR and customer menu. No new product or order is saved in this phase. See task output for page-loading limitations, if any; no account is created or MFA weakened to complete tests.
- Fresh 19-table full-current-record hashes matched the Phase 5Q baseline. Existing regression also compared Auth credential fields, MFA, Storage object metadata and all current Storage bytes. Original preservation checks passed again.
- Current counts: **144 products/images** (including the previous archived QA draft), **112 installed customer entries**, four retained holds, 28 archives including QA, three original orders and eight tables. Historical queue counters, roles, accounts and MFA are preserved. Migration count remains 12.

The held-product privacy probes intentionally still reveal the existing exposure. They are evidence of an unresolved blocker, not a passing correction test. Proposed migration 013 has not been executed or certified.

## 5. Exact changed files

No `src/`, package, UI, credential, reference or Supabase configuration file changed.

- `supabase/proposals/013_customer_catalog_visibility.sql` — unapplied security migration proposal.
- `supabase/proposals/013_local_hold_registration.sql` — unapplied exact LOCAL hold registration.
- `supabase/proposals/013_local_catalog_filter.sql` — unapplied LOCAL read overlay.
- `supabase/proposals/013_visibility_tests.sql` — prepared, unexecuted rollback tests.
- `scripts/audit-phase5q-local.mjs` — read-only exposure/inventory/preservation audit.
- `scripts/phase5q/derivative-worker.mjs`, `test-derivative-worker.mjs` — isolated Web Crypto experiment.
- `scripts/phase5q/images-binding-worker.mjs`, `test-images-binding.mjs` — isolated official offline binding experiment.
- `scripts/test-phase5n.mjs` — explicit Phase 5Q expected-count/report option.
- `docs/phase-5q-security-and-workers-results.md` — this report.
- `docs/phase-5q-local-audit.json`, `phase-5q-workers-image-experiment.json`, `phase-5q-images-binding-results.json`, `phase-5q-regression-results.json` — new evidence.
- Existing `docs/phase-5p-security-results.json`, `phase-5p-http-tests.json`, `phase-5p-image-tests.json`, `phase-5p-preservation.json`, `phase-5j-checkout-results.json` regenerated by their existing regression scripts. Ignored `tmp/phase5q-before.json` stores only comparison hashes.

## Next approvals

1. Approve LOCAL migration 013, exact hold registration and LOCAL read overlay, beginning with backup/rollback rehearsal and the complete security matrix.
2. Approve a controlled LOCAL stack stop/start on a loopback-default network after a current backup/restore check. No reset or volume removal.
3. Approve local integration of the official Images runtime adapter into both authenticated upload paths; preserve the Node workflow and reject unsupported validation cases.

No private deployment is ready until those boundaries and the previously documented hosted preflight, price approval and distributed-abuse-protection requirements are resolved. No hosted Supabase access, Cloudflare deployment, paid activation, account/password/MFA reset, database reset or Git operation occurred.
