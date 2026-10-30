# Phase 5S — LOCAL Docker/Supabase network hardening

Verified 21 October 2026, Asia/Manila. No hosted Supabase access, deployment, paid activation, Git operations, database reset, migration application, account creation, credential change or product/order mutation.

## Result

**The five host-published Supabase services now listen only on `127.0.0.1` and `::1`.** This was verified in both Docker's published-port inventory and Windows TCP listeners, not inferred from healthy containers. Isolation survived an additional ordinary restart of the five affected containers. The website remains available at:

- <http://127.0.0.1:3002/menu>
- <http://127.0.0.1:3002/admin/products>

## Original and final exposure

| Service | Host port | Before | After and after restart |
| --- | --- | --- | --- |
| Kong / Supabase API | 54321 | `0.0.0.0`, `::` | `127.0.0.1`, `::1` |
| PostgreSQL | 54322 | `0.0.0.0`, `::` | `127.0.0.1`, `::1` |
| Studio | 54323 | `0.0.0.0`, `::` | `127.0.0.1`, `::1` |
| Mail preview | 54324 | `0.0.0.0`, `::` | `127.0.0.1`, `::1` |
| Analytics | 54327 | `0.0.0.0`, `::` | `127.0.0.1`, `::1` |

Auth 9999, Storage 5000, REST, metadata and realtime have no separately published host ports. They retain internal Docker communication and are reached as appropriate through the API. Next.js listens on `127.0.0.1:3002`. No remaining non-loopback listener was found for the five audited Supabase host ports. This does not claim to audit or close unrelated Windows services.

Before the fix, bounded TCP probes to this computer's two non-loopback IPv4 addresses reached all five ports. Afterward all ten probes were denied; all five localhost probes still succeeded. This distinguishes the original listening exposure from observed connectivity. **No independent phone/second-computer LAN test was performed.** There are no non-loopback Windows IPv4/IPv6 listeners for these five ports after the fix, but a separate physical-device test remains a useful independent confirmation.

Windows firewall profiles were enabled; two enabled inbound Docker backend allow rules were present. The profile default actions were reported as `NotConfigured` by the queried policy view. No claim was made that those defaults alone blocked traffic. No firewall rule, DNS setting, adapter or unrelated application was changed.

Evidence: `phase-5s-network-before.json` and `phase-5s-network-after.json`.

## Exact supported configuration change

Docker Desktop 4.95.0, Docker Engine 29.8.2. The user changed **Settings → Resources → Network → Port binding → Localhost by default**, then confirmed application. Read-only inspection verified the persisted setting:

```json
{"PortBindingBehavior":"default-local-port-binding"}
```

The user performed this security-setting change privately in Docker Desktop; no programmatic settings-file rewrite was used. The earlier project bridge-network option remains in place but was not treated as sufficient: it previously failed to restrict Docker Desktop's Windows forwarding.

This is a Docker Desktop-wide default, not a project-scoped Supabase TOML field. Its effect on future unspecified Docker port publishing was explained before the user applied it. Full container inventory showed only Earvin's Brew containers, including a stopped optional edge-runtime container. No unrelated Docker workload was restarted or modified. **Localhost by default is not Localhost only:** a future explicit non-loopback publish configuration can override the default and requires renewed review. Never assume future services are isolated without checking actual listeners.

The supported Desktop setting is independent of Supabase CLI-generated container configuration. It therefore avoids an ephemeral manual `docker inspect`/container rewrite. No CLI binary patch, Docker API proxy or alternate stack was introduced. Normal service-restart persistence was tested; a full Supabase stop/remove/start recreation was deliberately unnecessary and was not performed in this phase.

Official references: [Docker Desktop networking](https://docs.docker.com/desktop/features/networking/) documents Windows backend forwarding and the default-localhost setting; [Docker Desktop release notes](https://docs.docker.com/desktop/release-notes/) document port-binding modes; [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/) explains explicit loopback binding; [Supabase local development](https://supabase.com/docs/guides/local-development) describes CLI networking. Local before/after Windows observations, rather than a documentation assumption, establish this machine's result.

## Backup and volume preservation

Before the change, a new private backup captured SQL, roles, Storage object bytes and fingerprints. An isolated no-network, no-published-port disposable restore compared **62 tables, 145 products/images and all three original orders**. Storage byte hashes matched. The disposable restore was removed; no working volume was deleted or replaced.

Private receipt pointer: Git-ignored `tmp/phase5s-backup-current.json`. Dumps and credentials must not be copied into public reports or committed. Its protected backup folder contains the restore receipt and archive checksums.

All three persistent volumes carry both Supabase CLI and Compose ownership labels for `Earvins-Brew-Website`:

- `supabase_db_Earvins-Brew-Website`
- `supabase_storage_Earvins-Brew-Website`
- `supabase_edge_runtime_Earvins-Brew-Website`

Existing container mounts were recorded before the change and compared afterward. No container was recreated, no fresh empty database initialized and no volume removed. The optional edge runtime remained stopped.

After the user's setting application, only these existing containers received a graceful ordinary `docker restart` with a 30-second stop timeout: Studio, mail preview, Kong, analytics and PostgreSQL. Auth/Storage internal configuration and database credentials were not changed. Docker printed a deprecation warning for the `--time` spelling; it accepted the timeout and completed the restarts. Future commands should use `--timeout`.

Final preservation checks compare 21 protected database-table fingerprints, Storage file hashes, existing mounts and three private configuration-file hashes. Confirmed:

- 145 total products/images, including the archived private Phase 5R QA fixture; the original 144 remain unchanged.
- Three original orders and their history unchanged.
- Historical queue counters unchanged.
- Eight table QR records unchanged.
- Existing accounts, roles and MFA unchanged, apart from excluded routine sign-in/challenge timestamps.
- Four protected identity holds and all 13 applied migrations unchanged.
- No orphan Storage objects; the Phase 5R QA remains private, archived, unavailable and price-unapproved.
- No changes to `.env.local`, `.env.guest-db.local` or `.env.local-orders.local`.

`tmp/phase5s-network-baseline.json` contains private hashes/mount inventory, not plaintext credentials. The tooling refuses to overwrite an existing baseline.

## Validation and limitations

| Check | Result |
| --- | --- |
| Fresh isolated backup/restore | Passed: 62 tables, 145 images, three orders |
| Windows and Docker listener checks | Passed: all five ports loopback-only |
| Localhost TCP connectivity | 5/5 passed |
| Self-addressed non-loopback probes | 10/10 denied across two IPv4 interfaces |
| Additional graceful service restart | Passed; loopback isolation and data preserved |
| Auth `/auth/v1/health` | HTTP 200 with local API authentication |
| Storage `/storage/v1/status` | HTTP 200 with local API authentication |
| Website/service smoke checks | 12 passed |
| Anonymous held/private product checks | 28 passed |
| Real restricted PostgreSQL lifecycle checks | 6 passed; no retained application connections |
| Lint | Passed |
| Typecheck | Passed |
| Production build | Not repeated: no application source/runtime/dependency change; Phase 5R production build remains the applicable successful build |

Service smoke checks verify customer/admin page HTTP 200, 112 customer products and 16 sections, WebP photo delivery and ETag revalidation, unauthenticated admin API rejection, real Table 5 server-side QR validation and cross-origin checkout rejection. These checks create no accounts, products or customer orders. All original records were fingerprinted again afterward.

Restricted-connection checks exercise the actual application login, transaction role, denied direct order reads, abort cleanup, advisory-lock release and recovery. The local DB still has SSL disabled; a TLS-required connection correctly fails closed. No TLS setting was weakened or changed, and this is not a new hosted TLS certification.

The user confirmed Product Management is visible after privately completing any required authentication. The available browser connector still inventories an old `data:` error tab, so it cannot independently inspect that authenticated browser session. No security-policy workaround or alternate browser automation was used. Developer Add Product visibility, editor opening, private drafts, category/order/table management and customer cart were **not freshly automated in the browser** in this phase. They are not claimed to pass solely from HTTP 200 responses. Product editing/saving, category changes, table changes and order creation were intentionally not performed under the no-existing-product/order-mutation instruction. Previous Phase 5R authenticated checks remain separate evidence, not a new Phase 5S browser pass.

The optional vector logging container's existing restart issue remains outside this network change. Core PostgreSQL/Auth/Storage checks passed; log-forwarding health is not claimed fixed. GraphQL remains unavailable locally and was not enabled.

## Rollback and safe restart procedure

1. If a core service becomes unhealthy, stop further maintenance. Retain all existing named volumes and inspect sanitized service health before taking action.
2. Restart only the known existing affected container if required; do not reset Supabase, prune, remove volumes, reapply migrations or initialize another database.
3. The user can review/revert the single Docker Desktop port-binding setting through the same supported Settings UI. Reverting to all-interface defaults reintroduces exposure and is not recommended as a routine recovery step. Prefer correcting a specific local client target to `127.0.0.1` when appropriate; do not reopen LAN access merely to satisfy an old test helper using `host.docker.internal`.
4. Verify actual host listeners and protected fingerprints after any restart. `node scripts/phase5s-network.mjs --verify` is read-only and fails if isolation or preservation checks fail. Do not rerun `--record` to hide a mismatch.
5. Database restoration is not needed: the existing database remained intact. Any future restore must first rehearse in a separate isolated environment from the verified backup and requires a reviewed recovery action; never overwrite live local data to resolve networking.

## Exact changed files

- Modified `scripts/backup-complete-menu.mjs`: explicit `--phase5s` 145-record backup mode and separate private receipt pointer; old modes preserved.
- Added `scripts/phase5s-network.mjs`: read-only before/after inventory, preservation, mount and bounded TCP verification; no settings mutation.
- Added `scripts/test-phase5s-services.mjs`: bounded LOCAL Auth/Storage/website/security smoke checks.
- Added `docs/phase-5s-network-before.json`, `docs/phase-5s-network-after.json`, `docs/phase-5s-services.json` and this report.
- Refreshed existing Phase 5R privacy/preservation evidence using their read-only checkers.
- User-applied external configuration: `%APPDATA%/Docker/settings-store.json`, `PortBindingBehavior=default-local-port-binding` through Docker Desktop. No other settings file was programmatically edited.
- New private backup, pointer and baseline under ignored `tmp/`; no secrets added to source files.

## Remaining deployment gates

The LOCAL wildcard-port blocker is resolved. A second-device LAN check and fresh authenticated browser regression remain useful outstanding confirmations. Hosted migrations/provisioning, real Workers Images behavior and free-tier CPU/memory measurement, distributed abuse protection, signed-capability history review, and owner product/price confirmation remain separate approval gates. No private/public deployment, hosted change or public checkout activation occurred.
