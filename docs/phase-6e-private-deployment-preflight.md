# Phase 6E — Final private-deployment preflight

21 October 2026. **Local preparation verified; functional private deployment NOT yet ready.** No database connections/writes, hosted inspection, deployment, resource creation, credentials changes or Git operations were performed. Only this report was added.

## Exact SQL approval package

Execute only after separately approved hosted inventory, backup and migration-history reconciliation. The checked `scripts/production-baseline.mjs` manifest has these 14 ordered entries:

| Order | Exact project-relative file |
|---|---|
| 001 | `supabase/migrations/20261015000100_schema.sql` |
| 002 | `supabase/migrations/20261015000200_security_and_workflow.sql` |
| 003 | `supabase/migrations/20261015000300_product_image_storage.sql` |
| 004 | `supabase/migrations/20261015000400_existing_image_replacement.sql` |
| 005 | `supabase/migrations/20261015000500_block_product_image_upload_delegation.sql` |
| 006 | `supabase/migrations/20261016000600_product_price_approval.sql` |
| 007 | `supabase/migrations/20261016000700_staff_account_state.sql` |
| 008 | `supabase/migrations/20261017000800_atomic_product_save.sql` |
| 009 | `supabase/migrations/20261018000900_developer_catalog_import.sql` |
| 010 | `supabase/migrations/20261018001000_menu_sections.sql` |
| 011 | `deployment/workers/migration-011-production.proposed.sql` — REPLACEMENT for unapplied 011 only |
| 012 | `supabase/migrations/20261020001200_developer_product_drafts.sql` |
| 013 | `supabase/migrations/20261020001300_customer_catalog_visibility.sql` |
| 014 | `deployment/workers/security-014.proposed.sql` — proposed version `20261021001400` |

Do not blindly push the migration directory: it contains the original 011, while corrected 011 and proposed 014 are outside it. Never rewrite installed migration history; an already-applied 011 requires a separately reviewed forward correction. Checksums/replay checks are preparation evidence, not an implemented hosted migration ledger. SQL is not intrinsically rerunnable.

The baseline excludes `supabase/local-only/**`, test-ordering capabilities and local manifest helpers. Corrected 011 conditionally revokes an optional local role; it neither requires nor creates that role. Developer/MFA/exact-name/version/dependency checks and audit remain. No reset, product purge or order-history deletion is present. Intentional SQL includes replacing an existing image policy, guarded deletion of unused menu sections, and function-body cleanup of expired request-event records; none authorizes bulk catalog/order removal.

Managed dependencies needing hosted verification: Auth schema/functions/account-state columns, Storage schemas/roles and `storage.allow_any_operation(text[])` (005 fails if absent), PostgreSQL functions/extensions and compatible ownership/grant authority. Inspect existing objects before any CREATE. Migration 012 preserves publication for preexisting rows: inspect those rows before application; 014's approval/visibility filter is essential.

014 adds narrow catalog/QR EXECUTE grants to the guest role (five permitted guest functions total), production visibility rules and a Developer/AAL2 publication RPC plus immutable audit. It adds no raw order-table access, Owner product creation or permanent-product deletion. Publication requires approved non-placeholder prices, current revisions and valid metadata; it does not approve prices or enable availability. These new grants/RLS/publication changes require explicit approval, separately from baseline application.

## Cloudflare configuration and packaging

Reviewed source: `deployment/workers/entry.mjs`, `wrangler.jsonc`, `vite.config.mjs`, `runtime.env.example`; server contract: `src/lib/deployment/production-config.ts`.

- Pinned vinext 1.2.1, Wrangler 4.151.1; `nodejs_compat`, compatibility date `2026-10-17`. Build the isolated release package; do not deploy ordinary Next `.next` output or the project root.
- `ASSETS` uses `dist/client`, worker-first routing; `IMAGES` processes images without purchasing hosted Cloudflare Images storage.
- Seven native bindings, each per 60 seconds: READ_BURST 600, TRACK_BURST 180, SESSION_BURST 120, CHECKOUT_BURST 60, ADMIN_BURST 240, AUTH_BURST 120, LOGIN_BURST 12. Proposed namespace IDs 61001–61007 require account-wide uniqueness/entitlement confirmation. Retain database quotas and idempotency.
- Non-secret contract: `EARVINS_RUNTIME=production-private`, `EARVINS_RELEASE_ARTIFACT=1`, `EARVINS_PUBLIC_CHECKOUT=disabled`, `EARVINS_CANONICAL_ORIGIN`, `EARVINS_SUPABASE_PROJECT_REF`, `EARVINS_SUPABASE_URL`, `EARVINS_SUPABASE_POOLER_HOST`, `EARVINS_SUPABASE_PUBLISHABLE_KEY`.
- Secret bindings only: `EARVINS_GUEST_DATABASE_URL`, `EARVINS_GUEST_IP_HMAC_KEY`. No privileged NEXT_PUBLIC values, service-role application workaround, local flags or TLS overrides. Templates contain placeholders, not deployment credentials.
- Current `workers_dev=false`, `preview_urls=false`, `routes=[]`: no online endpoint is configured. The entry returns a closed response regardless of activation flags. Production Auth/catalog handler wiring, verified identity rate keys and a developer-only private-access gate remain unfinished. Never replace this with an environment-only activation switch. Protect every API/page/asset/alternate hostname with a verified private gate while retaining application MFA.
- Observability is currently disabled. Approve bounded, sanitized error/quota monitoring before testing online. No sensitive bodies, cookies, database URLs or MFA values in logs.

Fresh read-only checks: all 80 staged source hashes and recorded package-lock hash match the manifest; entry/Wrangler/Vite templates match the staged package; built server config and bundle exist. This does not prove clean-install reproducibility, complete current-source parity, hosted execution or CPU compliance.

[Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/) include 100,000 requests/day, 10 ms CPU/request and 128 MB memory. Actual SSR/Auth/database-handshake CPU must be measured privately; prior local wall latency is not certification. [Images Free](https://developers.cloudflare.com/images/pricing/) allows 5,000 unique transformations/month; paid image storage is unnecessary. Native [rate limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) are location-local and eventually consistent, not global accounting. Confirm account entitlements without upgrading or purchasing anything. No paid service is currently required by the proposal, but the zero-cost target is not yet proven in hosted operation.

## Hosted Supabase preparation — NOT performed

1. Obtain approval for read-only hosted inventory: project/plan/region, PostgreSQL/extensions, migration history, schema/ACLs, Auth/MFA, Storage helper compatibility, exact pooler hostname and limits. Stop on drift.
2. Take encrypted operator-controlled logical/schema/role/config inventories and separate Storage-byte backups; verify restoration in isolation. Free-plan recovery must not assume paid PITR or that SQL dumps contain image bytes.
3. Apply only approved missing baseline entries with a durable checksummed history; apply separately approved 014. Verify RLS, function ACL/search paths, direct REST restrictions, Developer/MFA and revoked/banned/deleted denial, Owner restrictions, QR constraints and production price rejection.
4. Provision a separately approved dedicated login, no administrator flags/BYPASSRLS, restricted membership and schema/EXECUTE access, audited PUBLIC/default privileges. Normal guest requests use only the five workflow functions. Do not copy local login/passwords. Verify the exact custom-login format through Supavisor.
5. Use the Dashboard's shared transaction pooler at port 6543, verified TLS/hostname and no plaintext fallback. Test trusted/untrusted certificates from the actual Workers runtime; disable named prepared statements and avoid session-level state/locks. Keep settings and advisory locks transaction-scoped, request-owned bounded connections and cleanup. [Supabase connection guidance](https://supabase.com/docs/guides/database/connecting-to-postgres) documents transaction-pooling limitations. Local success does not establish hosted TLS or custom-login compatibility.
6. Configure exact HTTPS Auth site/redirect URLs, TOTP enrollment/verification, private registration policy and separately authorized developer provisioning. Retain live account-state checks and AAL2; no local accounts/passwords/MFA seeds transfer.
7. Configure private WebP/1 MiB Storage with authenticated image replacement, no signed-upload issuance. Check managed Storage enforcement and prior-token expiry evidence. Transfer only a reviewed catalog/category/image allowlist, excluding QA drafts, ambiguity holds, development accounts/orders/counters. Keep transferred products unavailable/draft/unapproved until independently confirmed. No automatic production approval of PDF or PHP 1 values.
8. Preserve local eight tables unchanged. Create eight NEW hosted table records with database-generated QR identifiers only after approval; do not copy local QR tokens. Use the final HTTPS domain before printing. Verify future staff/MFA table additions, rotation/deactivation and historical order snapshots. QR possession never proves order ownership.
9. Complete local production handler/private-gate wiring, clean release build and focused regressions. Then separately authorize private deployment and small online tests. Checkout stays closed; any hosted test ordering needs its own reviewed permission/data plan, never the local PHP 1 bypass.

## Evidence, safety and approval checklist

Reused Phase 6D: 67 disposable SQL assertions, 17 limiter scenarios, 26 built-Worker closed-entry checks, 51 configuration and 24 error/Auth regressions; lint/typecheck/vinext build passed. No unnecessary suite or load test rerun. This phase freshly validated the 14-entry manifest and package checks above. No persistent database was accessed or changed.

Preservation limitation: Phase 6D's initial broad fingerprint query serialized relation labels, so no complete pre/post hash match can be claimed. Correct final hashes cover 19 relations but cannot reconstruct the missing initial baseline. Three original orders were independently verified against their protected baseline. Account/MFA/counter preservation rests on no-write/isolation evidence; image bytes were not freshly rehashed. This phase leaves all local records and images untouched rather than claiming a new inventory or full fingerprint proof.

Separate approvals, in order:

1. **Prerequisite: read-only hosted/account preflight and LOCAL production-wiring/private-gate implementation.** No hosted writes. Resolve compatibility, entitlement, private access and backup details before execution approval.
2. **A — Hosted baseline migrations 001–013, with corrected unapplied 011.** Creates schema/functions/RLS; may conflict with existing objects. Requires verified backup/history. Abort failed transactions; after committed use prefer reviewed forward repair, not destructive down-migration or automatic snapshot restore over later orders.
3. **B — 014 production permissions/publication plus exact least-privilege login provisioning.** Enables narrow customer reads and guarded publication, not public checkout. Separately approve Auth setup, allowlisted catalog/images and eight hosted tables. Recovery: disable application login/revoke newly granted access and forward-fix policies; retain audit/order history. No production role-creation script has yet been approved.
4. **C — Free Cloudflare bindings, secrets, final private URL/access policy and sanitized monitoring.** Confirm free entitlement first; no paid enrollment. Rollback removes/reverts only the approved route/bindings/config and revokes new secrets as needed; never disable security to recover.
5. **D — Private deployment after gates/tests pass.** Developer-only HTTPS access, application MFA, public checkout disabled; small approved online checks only. Rollback to the known fail-closed Worker or disable the route, preserving hosted data.
6. **E — Public checkout activation: NOT APPROVED.** Requires owner-confirmed actual prices/options, explicit price approval/publication, hosted negative/security/checkout verification and separate launch approval. Recovery closes new checkout while preserving and processing accepted orders/history; no automatic refunds or data purge.

**Next action:** request approval for item 1 only, then present the exact hosted inventory, missing SQL, provisioning statements and private-access configuration before requesting A–D execution. Nothing is deployed or activated by this report.
