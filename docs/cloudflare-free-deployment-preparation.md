# Phase 5C — free deployment preparation (not deployed)

Reviewed 2026-10-17 against the repository, installed Next.js deployment guide and current official sources below. The interrupted 50-customer request was superseded; no 50/75/90/100-customer traffic ran.

## Decision

**Conditional platform fit, NOT deployment-ready.** The application passes its Node production build and local database tests. No vinext, OpenNext, Wrangler or workerd package is installed. There is no Workers bundle, local Workers CPU/memory profile, hosted database inventory or hosted integration result. Do not treat the 25-customer Node benchmark as Cloudflare capacity proof or promise uninterrupted zero-cost production operation.

Only preparation files were added. No active Next.js configuration, dependencies, credentials, migrations 001–008, UI, original assets, hosted resources, Git state or database grants were changed. `docs/deployment/private-workers-settings.example.json` is an **inert settings contract**, not a runnable Wrangler file; its proposed environment names are not yet implemented by the application.

## 1. Runtime inventory and adaptation

| Existing path | Finding / required adaptation |
| --- | --- |
| Next.js 16.4.1 App Router, React 19 | Layouts use `headers()`, route handlers/cookies and streaming framework output. All routes are dynamic. Static GitHub Pages/Pages export cannot replace this backend. |
| `src/lib/guest/config.ts` | Intentionally accepts only loopback database 54322, loopback origin and specific LOCAL logins/flags. Never widen this existing guard into accepting arbitrary hosts. Add a separate reviewed production configuration with an exact project/pooler host and canonical HTTPS origin. |
| `guest/database.ts` | Global four-connection `pg.Pool`, per-transaction privilege audit, `SET LOCAL ROLE`, timeout settings, protected functions. Use a Workers-compatible, request-owned connection lifecycle; do not carry request-created sockets across unrelated requests. Preserve audit/login identity and transaction boundaries. |
| `guest/catalog.ts` | Uses LOCAL-only catalog/table functions and hard-coded localhost Storage. Provide a production DTO/catalog path with equivalent publication checks, current options/availability, conditional private caching, and hosted Storage URL configured server-side. |
| `admin/server.ts` | Entire handler requires `localTest`; Auth/Storage URL and key are local-only. Separate production configuration must retain authenticated-user JWT calls, active role/MFA/current-account checks and HTTP request protections. Do not substitute a service-role client. |
| Root/admin layouts and providers | Live mode currently keyed to `EARVINS_LOCAL_ORDERING`; setting that flag on Workers is not a production solution. Add separate explicit app mode so production never falls back to mock order success. Checkout must default disabled server-side. |
| Node `crypto`, `Buffer`, `pg` | Node compatibility is available in Workers but exact dependencies/driver/TLS behavior need workerd tests; not all Node APIs are unavailable. Auth hashing/RNG must remain cryptographically secure. |
| Private 16 MiB image-byte cache and in-flight coalescing | No public/private-order caches. Profile per-isolate heap, image upload buffering/base64 and simultaneous requests. Completed bytes can be cached; cross-request I/O promises/sockets need lifecycle/cancellation tests. Authorization and Storage failures must not serve stale bytes. |
| `local-menu-preview` and its image API | Uses local filesystem/reference/generated assets. Remove these routes from production artifacts and test 404s; hiding navigation or noindex is insufficient. Exclude test scripts, references, local overlays, journals, env files and source photos from published assets. |
| Process-local guest/admin limit Maps | Not distributed limits. Preserve current protections while designing shared admission. Validate trusted Cloudflare ingress/IP extraction; never accept arbitrary forwarded IP headers. Shared Wi-Fi is not one malicious customer. |
| Admin order history | Repeated 500-row requests up to 50,000 rows need bounded date/cursor pagination before history grows. Never silently truncate financial history. |

Cloudflare's current [Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) recommends **vinext**, a Vite reimplementation of Next.js APIs, and describes compatibility checks before migration. Its [OpenNext guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/) remains a documented alternative. Documentation/release descriptions differ on vinext maturity; pin and test an exact release rather than relying on a stable/beta label.

Proposed next LOCAL-only approval: evaluate a pinned vinext compatibility check and build, preserving the existing Next.js scripts. If retaining the actual Next compiler rather than its API implementation is required, evaluate a pinned OpenNext version against Next 16.4.1 instead. Do not silently change framework, downgrade Next, install both adapters or generate active deployment config. Adapter-generated entrypoints must come from the selected version, not guessed paths. Neither choice is certified here.

After selection, generate Vite/OpenNext and Wrangler configuration locally, use Workers Static Assets for compiled UI/fonts/exact original logo, and run local workerd preview **without remote bindings**. Proposed compatibility date: 2026-10-17. Current [Node compatibility documentation](https://developers.cloudflare.com/workers/configuration/compatibility-flags/) says modern dates enable Node compatibility by default; honor the pinned adapter's explicit requirements rather than copying outdated flags blindly. No paid image transformations: preserve the existing WebP/unoptimized image path and original logo proportions.

## 2. Free-plan capacity and cost boundaries

Current [Workers limits](https://developers.cloudflare.com/workers/platform/limits/): 100,000 requests/day, 10 ms CPU/HTTP invocation, 128 MB memory per isolate, 50 subrequests/request, six simultaneous outgoing connections/request, 64 MiB uncompressed bundle and one-second startup. The current docs no longer state a 3 MiB compressed Worker limit. Waiting on DB/network is not CPU time; the measured 30.4 ms mean HTTP latency is neither a pass nor a failure of the CPU budget. The Node working set is not a Workers heap measurement.

[Supabase Free](https://supabase.com/pricing): 500 MB database, shared CPU/500 MB RAM, 1 GB files, 5 GB egress plus a separate 5 GB cached-egress allowance, 50,000 MAU, and possible inactivity pausing after one week. Staff Auth contributes MAU; application guest-session rows do not themselves require Supabase Auth users. Do not merge the egress buckets or assume Unlimited API requests means unlimited database capacity. Private photos, catalog freshness, polling, backup downloads and reconnects all require measurement.

[GitHub Free](https://docs.github.com/en/billing/concepts/product-billing/github-actions) supports private source hosting and limited Actions usage (2,000 included minutes/month and 500 MB artifact storage). No workflow or Git operation was performed. Future CI should use manual dispatch, least-privilege repository access, pinned dependencies, short artifact retention and no deployment tokens on untrusted PR jobs. Do not assume private-repository environment approval features are available on Free; the human can approve outside CI.

No required paid product has been identified for a **small private pilot**, but zero-cost viability is unproven. Paid upgrades, custom domain purchases, IPv4 add-ons, PITR, premium monitoring, paid image optimization or external paid rate-limit services are not authorized fallbacks. Keep free plans/budgets and alert near quota thresholds; if limits are reached, stop/degrade safely and request direction rather than upgrade automatically. The free workers.dev hostname avoids a domain purchase. Existing local caches may lower transfer but do not eliminate origin authorization requests.

## 3. Database connection proposal — separate approval required

Preferred first compatibility candidate: Workers `pg` with **Supabase shared Supavisor transaction pooler**, TLS with proper certificate/hostname validation, and a new dedicated production LOGIN which may assume only `earvins_guest_server`. Supabase [documents custom pooler users and serverless pool modes](https://supabase.com/docs/guides/database/connecting-to-postgres). No hosted endpoint/password is read or guessed here. Connection strings come privately from Dashboard Connect; custom role usernames use the documented role/project suffix format. Verify `session_user` resolves to the intended PostgreSQL role rather than weakening the audit if it differs.

Use one checked-out connection for the whole BEGIN → audit → SET LOCAL ROLE/timeouts → protected function → COMMIT/ROLLBACK sequence, then close it within request lifetime. No named/server prepared statements in transaction mode; existing parameterized queries are not automatically named prepared statements. Avoid persistent session SET, LISTEN, temporary state or session locks. Verify transaction advisory locks, role cleanup, timeouts, retry ambiguity, TLS and concurrent isolation through the actual pooler before approving it. Consider session-mode pooler only if transaction mode fails a documented requirement; its connection consumption also needs measurement. Local pooler emulation is useful but cannot certify the hosted pooler.

Required provisioning proposal (NOT performed): NOINHERIT LOGIN, no SUPERUSER/CREATEDB/CREATEROLE/REPLICATION/BYPASSRLS; only intended membership/CONNECT/schema usage and existing three guest function executions. Audit PUBLIC/default grants, protected-table access, other role assumption and extension schemas. Generate a new strong password privately; store only as a Workers server secret. Never transfer the LOCAL password or put DB credentials in NEXT_PUBLIC variables, source, config examples, logs, browser code or GitHub artifacts. Operator/migration credentials are separate from ordinary requests. Staff remains on Supabase Auth + publishable key + staff JWT + RLS, with TOTP AAL2 and live ban/deletion/revocation checks.

**Do not adopt Hyperdrive yet.** Although [Free includes 100,000 SQL statements/day](https://developers.cloudflare.com/hyperdrive/platform/pricing/), its [unsupported features](https://developers.cloudflare.com/hyperdrive/reference/supported-databases-and-features/) include advisory locks and undocumented session-state changes. Our SQL requires transaction advisory locks for guest/IP limits and atomic Manila queues. The docs do not establish whether every internal transaction-level case is safe; absence of evidence is a blocker, not permission to remove locks. If evaluated later, disable query-result caching, prove SET LOCAL/identity/lock semantics and use the [provider's recommended direct origin](https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/docs/hyperdrive/examples/connect-to-postgres/postgres-database-providers/supabase.mdx), not stacked poolers. Do **not** copy that example's illustrative `GRANT postgres`; our role must remain restricted. Keep this alternative disabled pending evidence.

Production catalog/table reads may use existing anon RLS via explicit curated REST fields, rather than granting the guest DB login new reads. Review column exposure: table-wide product SELECT now also covers approval/provenance fields added by 006. A narrowed column-grant/view/RPC proposal requires separate migration approval; a server DTO alone cannot hide columns still reachable through direct REST. No browser mutation permission is proposed.

## 4. Table QR readiness — active implementation traced

`src/app/admin/layout.tsx` selects `LiveAdmin` in current LOCAL mode. Its `LiveTables`/`LocalTableCard` path, **not** the mock `src/app/admin/tables/page.tsx`/`TableCard`, implements:

- View: authenticated table SELECT.
- Add: authenticated INSERT supplies only table number; existing 002 grants INSERT(table_number,is_active) under staff MFA RLS. Database `gen_random_uuid()` supplies QR; staff cannot choose/edit its value directly.
- Download/print: browser `qrcode` generates from `location.origin + /menu?qr=<database identifier>`.
- Deactivate/reactivate: column-limited authenticated UPDATE. No permanent delete.
- Rotation: authorized `rotate_table_qr` generates a new UUID in the database. Existing orders reference table ID and retain table-number snapshots; rotation/deactivation does not erase history. Existing same-key order retries remain idempotent.

**No new table-creation grant/migration is needed** based on 001–008. The live form has no fixed seat-count requirement. Production adaptation must use an allowlisted canonical HTTPS website origin, not arbitrary Host/window origin or a temporary preview URL. Preserve current layout; replace local-only filenames/print wording appropriately only when production is authorized. Do not print final production QRs until final hostname is approved; test deactivate, old/new QR resolution, retained order ownership and existing-order retrieval. Never treat QR possession as order ownership. Source tracing/offline assertions verify readiness; no tables or printable codes were created in this phase.

## 5. Hosted migration and catalog preparation

Reviewed ordered manifest (all eight replayed in an isolated in-memory engine):

1. 001 schema: 13 public + three private RLS tables, enums, constraints/indexes, NOLOGIN runtime roles.
2. 002 security/workflow: server-managed hashed guest ownership, quotas/idempotency, immutable snapshots, exactly five statuses, protected staff transitions/refunds, transaction-locked Asia/Manila daily counter, secure table rotation and narrow grants.
3. 003 private WebP/1 MiB Storage bucket and path/row guards.
4. 004 existing-image replacement INSERT/upsert authorization, live staff state, no arbitrary slots/delete.
5. 005 restrictive Storage operation allowlist denying future signed-upload delegation.
6. 006 persistent price approval/placeholder/revision fields, invalidation and order-item insertion gate.
7. 007 shared active-role/MFA/Auth ban/deletion predicate.
8. 008 atomic existing-product/options saving, optimistic conflicts and explicit complete-price confirmation.

No optional pgcrypto/cron/net extension installation is required by these migrations; they rely on PostgreSQL core UUID/advisory-lock/JSONB/PLpgSQL and managed Supabase Auth/Storage. Hosted version, Auth `is_anonymous/deleted_at/banned_until`, permissions/owners and `storage.allow_any_operation(text[])` plus actual operation names remain unverified. In particular 005 can fail on an older Storage schema; do not remove its guard to get deployment working. Already-issued signed-upload tokens cannot be declared immediately revoked; inventory exposure/version and establish hosted token lifetime before accepting that risk.

Prepared `supabase/checks/hosted_readiness_inventory.sql`: BEGIN READ ONLY, metadata/dependency/role/RLS/function/bucket/policy/local-overlay inventory, ROLLBACK. It was executed **only on LOCAL Supabase** for SQL validity. LOCAL overlay findings are expected locally, forbidden hosted. It does not automatically approve readiness, read customer rows, provision anything or connect itself. The older preflight remains a historical fresh-project conflict check. Remote read-only execution itself needs approval. Dashboard project identity/exposed schemas/Auth MFA/version checks are separate; `private` must never be API-exposed.

After future approval: compare exact migration versions/hashes and existing objects; stop on any conflict, managed-schema ownership issue, existing role/bucket or divergent definition. Do not use force/history repair/remote reset. Protect entrypoints while applying 001→008, one reviewed transaction/file, stop-on-error and inspect actual history before retry. Do not expose an intermediate state before 006/007. No guest LOGIN exists in migrations; provision separately after permission review. No remote command has run here.

**Production transfer exclusions:** never run `supabase/local-only/customer-ordering.sql`, local provisioning/repair/overlay scripts or local catalog bypass functions. Do not copy `local_ordering`, local roles/logins, `is_local_test`, guest tokens, test Auth/users/roles/passwords/MFA factors, request events, orders, queue counters or local approval staff UUIDs. Do not dump/restore the whole LOCAL DB into hosted Supabase. New hosted queue counters begin naturally through the production allocator; never initialize by resetting existing counters.

Catalog transfer requires a separately reviewed manifest: preserve stable product IDs/names/photo mappings where confirmed; seven categories; exclude unresolved photos; keep uncertain identities unavailable. All 108 provisional records must begin `price_is_approved=false` and placeholder=true if still PHP 1; production checkout stays blocked even if availability changes. Owner must confirm identities, actual base/full active size prices, drink sizes/sweetness, descriptions where supplied and availability. Current all-drink defaults are a development decision, not confirmed production data. Do not clear placeholder/approve by import. Use migration 008's explicit complete-price confirmation after review; historical snapshots remain immutable.

Image transfer: authentic optimized WebP copies only, ≤1 MiB, compare content hashes/IDs/counts and approved logo fidelity. New hosted developer account with MFA creates product/image metadata; authenticated Storage uploads only to authorized slots, never signed-upload delegation or direct storage.objects SQL. Keep private bucket, customer published-read policy, no arbitrary upload paths/delete, replacement invalidation and permission tests. Hosted tables 1–8 get fresh DB-generated QR values, not local QR copies. Nothing uploaded/inserted here.

Accounts: disable public staff signup/provision via a controlled operator procedure, create fresh developer then staff identities privately, grant only approved role/refund capabilities, enroll new TOTP factors and store recovery material privately. Test AAL1 denials and existing-JWT bans/deletions/role revocation; never reuse local accounts, passwords or TOTP. Any bootstrap/operator credential is removed from ordinary application execution. No accounts created in this phase.

## 6. Free backup, recovery and monitoring runbook

[Supabase recommends CLI exports/off-site backups for Free](https://supabase.com/docs/guides/platform/backups); database exports do **not** contain Storage object bytes. Before remote writes, approve an operator-run export of schema/data/roles as appropriate to managed schemas, plus separate authenticated Storage exports and hashes, Auth/configuration inventories and migration hashes. Use matching/newer pg_dump tooling for the actual server. Never assume a default CLI dump includes all Auth/Storage state; verify the selected export/restore recipe and roles in a disposable restore. Do not put passwords in process arguments, commits or unencrypted backups. No backup/export command has run remotely.

Proposed RPO: one business day with an additional pre-migration backup; proposed RTO: one business day, subject to a timed restore drill and café approval. Daily exports must fit egress/storage; retain encrypted copies on existing independent owner-controlled media, not solely the café PC/GitHub. If finer recovery is required, first assess a free incremental procedure; managed PITR is not included/approved. No financial/order history auto-deletion.

On outage/quota exhaustion: disable new online submissions, show safe unavailable/retry guidance and take counter orders manually; preserve pending idempotency keys for reconnects. Do not invent queue success locally or reset counters. Reconcile counter payments and orders newer than the last export before recovery cutover. Stop on partial migrations; use an approved forward repair rather than destructive rollback. Restoring whole managed schemas over a live project is not an automatic rollback plan.

Monitor free dashboard aggregates: Workers daily requests, CPU/exceeded-resource errors, memory, startup and p95; Supabase egress (separate buckets), DB/file growth, connections/locks/CPU, Auth/Storage failures, unpaid backlog and guest/session rate rejections. Redact cookies, Authorization/apikey, request bodies/notes, email/password, MFA and QR query values from logs/traces. No paid log drains. Suggested 70/85/95% quota alerts and outage drills; dashboards/log retention are not backups. GitHub Actions is optional; no CI secrets/scheduled job configured here.

## 7. Private online test plan — not authorized to execute yet

1. First finish LOCAL workerd compatibility and security review; prove public/private checkout gates default closed and production artifacts contain no local overlay/secrets/review routes.
2. After separately approved hosted preflight, backups, migrations/provisioning/catalog steps and deployment authorization, use a stable free workers.dev URL. [Cloudflare Access supports workers.dev/preview protection](https://developers.cloudflare.com/workers/configuration/cloudflare-access/). Use the Free small-team plan only; check actual account entitlement. Restrict the whole pilot to developer allowlisted identities, validate signed Access identity/issuer/audience/expiry, cover alternate URLs, and fail closed. Plain identity headers or noindex are not authorization.
3. Access is an outer private-pilot gate, not a replacement for Supabase MFA/roles/guest cookies. Production customers still need no account. Private test checkout needs an explicit developer-only server gate; public ordering remains disabled. CSRF/same-origin/Secure HttpOnly SameSite cookies and restricted DB functions remain unchanged in principle.
4. First test negative placeholder-price orders; they **must** fail. Positive hosted checkout must wait for owner-approved prices/options (or a separately approved non-bypass testing design). Never deploy the LOCAL PHP 1 capability. Agree how clearly marked prelaunch test orders are retained/accounted for; no real cash, automatic refunds or silent deletion of financial history.
5. Small manual developer-only sequence: QR validation, independent guests, cart/reload/reconnect, one idempotent checkout, staff MFA/payment/preparing/ready/completed simulation and history; banned/revoked staff tests; image replacement and QR rotation only on approved fixtures. No large hosted load tests.
6. Record actual Workers CPU/heap/bundle/subrequests, Supabase egress/connections and error rates. Reject CPU/resource violations or unsafe pooler semantics. Public launch is a separate approval after owner sign-off, recovery drill, shared rate protection and all security regressions.

Cloudflare Access does not by itself hide the Supabase API. Guest creation/checkout are already non-anon protected functions; direct anon order writes must remain denied. Public catalog/published image policies can still expose published materials directly via Supabase; if all catalog material must be confidential during the pilot, approve a separate publication/staging-policy solution. Do not claim the existing anonymous published-read policy provides developer-only catalog confidentiality.

## 8. Validation and exact approval checkpoints

Completed: existing lint/typecheck/isolated Node production build; all eight in-memory migrations; price/atomic-save/schema security suites; LOCAL rollback-only price and atomic-save tests; LOCAL execution of new read-only inventory; six new offline deployment-plan assertions. These tests preserve the initialized catalog, existing orders and counters. PGlite serializes connections and mocks managed Auth/Storage; it cannot certify workerd or hosted service versions. No new Auth accounts or load traffic.

Not performed: adapter install/check/build, workerd preview/profiling, pooler integration, hosted inventory/backup/migration, hosted Auth/Storage tests or deployment. No active Wrangler configuration is safe to finalize before those choices.

Approval sequence:

1. **LOCAL runtime spike:** choose vinext evaluation vs OpenNext, pin tooling and test only against LOCAL Supabase; no deployment.
2. **Production security/application adaptation:** approve separate production mode, fail-closed public/private gates, scoped production login design, shared admission and any curated catalog column/view/RPC migration. Preserve local behavior and UI.
3. **Hosted read-only preflight:** approve exact project metadata checks only, no changes.
4. **Backup + hosted schema/provisioning/import:** separate explicit approval after results, hashes, rollback rehearsal and catalog/price/option decisions. No local password/account/data copy.
5. **Private deployment:** approve free plan/Access settings/stable URL, minimal test records and usage budget; public ordering still disabled. Public launch and larger tests remain separate.

No paid-service requirement is being silently accepted. Stop at these checkpoints rather than weakening price approval, RLS, MFA, advisory locks or ownership to make a deployment appear successful.
