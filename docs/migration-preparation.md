# Phase 3C: Supabase Free migration preparation

Status: **locally validated; hosted compatibility is conditional**. No remote connection or operation was performed. All three migrations were reviewed and the existing disposable PostgreSQL security suite passed again. This phase creates only this runbook and a future read-only preflight script; migration SQL, UI, mocks, credentials and reference assets remain unchanged.

## Migration order and security findings

1. `20261015000100_schema.sql`: 13 public application tables and three private operational tables, roles, enums, constraints, indexes and RLS.
2. `20261015000200_security_and_workflow.sql`: roles/MFA, guest ownership, permissions, atomic queues, QR rotation, status/cancellation/refund/maintenance functions.
3. `20261015000300_product_image_storage.sql`: private bucket, fixed product image slots and restrictive Storage policies.

Table creation order is correct. The request_events foreign key to cafe_tables is deferred until cafe_tables exists; all other FK parents precede children. FK lookup columns have standalone or leading unique-index coverage. Monetary values use exact numeric types; daily queue and per-guest idempotency uniqueness are enforced. All 16 application tables enable RLS and revoke default runtime access before whitelisting.

Café admins may edit existing products but cannot INSERT or permanently DELETE them; only MFA developers can INSERT. Guest order ownership requires a nonexpired server-managed token hash and matching private guest session. Browsers cannot invoke guest order-creation functions or read raw orders. Exactly five order statuses remain. Allocation takes a transaction advisory lock before reading the Manila date; new dates start at 1, with no deletion or cancelled-number reuse. QR identifiers are database-generated; staff cannot supply/edit them directly and must use guarded rotation. Storage first-image creation is developer-only; MFA staff may replace existing images, and customers may read published images through a verified permitted path.

## Compatibility dependencies and possible failures

The SQL uses core PostgreSQL UUID generation, advisory locks/hash, JSONB, numeric, generated columns and PL/pgSQL. No optional extension is enabled: no pgcrypto, pg_cron or pg_net is needed. sha256 is used by local tests; production guest hashing is a server responsibility. Confirm actual core functions and Asia/Manila timezone support in the hosted version rather than installing unnecessary extensions.

Supabase dependencies are auth.users (id and is_anonymous), auth.uid(), auth.jwt(), the standard anon/authenticated/service_role roles, storage.buckets columns (including public/file_size_limit/allowed_mime_types), and storage.objects. The verified HTTP health endpoint does not establish the PostgreSQL version, database credentials or migration privileges.

| Area | Potential failure / required preflight |
| --- | --- |
| Existing names | CREATE ROLE/TYPE/TABLE/FUNCTION/POLICY and bucket INSERT fail on conflicts. Inventory actual objects and migration history; never hide conflicts with IF NOT EXISTS or force history repair. |
| Existing private schema | 001 revokes privileges across its tables/sequences and 002 across its functions. Require a fresh/approved empty private schema, or approve narrowing those statements before applying. |
| Admin privileges | CREATE ROLE, Auth FKs/reads or Storage policies may be denied to the chosen connection. Confirm its CREATEROLE, REFERENCES, managed-schema access and policy-ownership rights. Do not grant blanket superuser access to work around this. |
| Function ownership | SECURITY DEFINER behavior depends on the actual migration owner and RLS bypass privileges, including CLI temporary-role behavior. Inspect owners, empty search paths, grants and effective permissions in a real Supabase rehearsal. |
| Storage assumptions | Local Storage tables are stand-ins. Verify real columns, ownership, RLS and grants. Guest customers have no user JWT: prove the anonymous/publishable-key private-download path or approve a narrow server streaming route. Do not switch to a public bucket to bypass controls. |
| Inherited grants | Custom NOINHERIT roles can still inherit PUBLIC privileges in other schemas/extensions. Audit effective permissions before creating their logins; never grant postgres/service_role/authenticated membership to guest-server logins. |
| CLI execution | Pin/rehearse the chosen CLI parser and transaction behavior with the drafts' BEGIN/COMMIT and check migration-history consistency. Do not blindly add another transaction wrapper. |
| Free quotas | Database quota exhaustion can make writes read-only. Monitor history/index growth, Storage and egress. Do not purge financial records automatically to recover space. |

`supabase/checks/migration_preflight.sql` is prepared for later approved metadata-only reads. It checks required functions/columns, version, privileges, object/role/type/bucket conflicts, default ACLs and Storage policies without printing credentials or customer records. It fails on a preexisting target bucket. Separately check Dashboard API Exposed Schemas: private must remain unexposed. **No hosted preflight has been executed**, so target-specific compatibility is not confirmed.

At preparation time the Supabase CLI, Docker, psql and pg_dump were not found on PATH, and supabase/config.toml is absent. A real local Supabase rehearsal therefore needs free tool setup first. PGlite does not identify or reproduce the deployed PostgreSQL version, managed privileges, JWT processing or independent concurrent connections.

## Free-only service choices

No draft SQL feature requires a paid plan. Use free standard TOTP MFA, ordinary PostgreSQL roles/RLS/functions and standard Storage. Convert product images with a local/server free library; Supabase image transformations are not available on Free. If direct IPv6 database access is unavailable, use the offered shared Supavisor **session** connection for IPv4 instead of buying the dedicated IPv4 add-on. Keep TLS verification enabled and credentials private.

Use a local Supabase stack for rehearsal, not paid branching or PITR. A separate hosted Free test project is optional only if the account has an available free-project slot; none is created automatically. Published Free limits include 500 MB database size and 1 GB Storage, with possible inactivity pausing. Check Dashboard usage and current official limits before launch. No upgrade, add-on, paid service or automatic quota expansion is authorized.

## Proposed execution sequence — not executed

1. Obtain approval for free tool installation/local Supabase setup. Pin the CLI, prepare local configuration with private excluded from exposed schemas and seeds disabled, and start an isolated local stack. Keep frontend mock providers unchanged.
2. Replay 001 -> 002 -> 003 through the chosen CLI locally. Run adapted Auth/Storage/API and multi-connection tests there. Never run schema_security.sql remotely: it inserts synthetic Auth rows, changes a test clock, suspends a trigger, creates a broad test policy and changes local settings.
3. After separate approval for hosted reads, verify the exact project identity, PostgreSQL version, managed schema, migration history, privileges and absence of conflicting objects/roles/bucket. Run the prepared preflight. Stop on any mismatch; do not alter credentials/settings or silently drop objects.
4. Before any hosted write, create a manual backup/export and verify restoration locally. Record approved migration versions/checksums. Stop if coverage or restoration is uncertain.
5. Use one migration-management path. Prefer the pinned CLI, link only to the verified project after authorization, inspect migration list, then dry-run. The preview must list exactly these three pending files. A dry-run is a plan preview, not proof that all SQL will execute. No seed import, --include-all, remote reset or history repair should be used to force application.
6. Obtain explicit approval for the exact remote migration files and evidence. Apply in timestamp order under the rehearsed administrative connection with stop-on-error, no concurrent manual DDL and credential-free logs. Each file is transactional; the whole three-file set is not necessarily atomic. Inspect actual state/history before retrying a failed application.
7. Verify read-only invariants on the target. Test data/accounts/uploads require separate authorization and belong in a disposable test environment by default. Keep server-login provisioning, staff invitations, catalog import, expiry scheduling and live frontend integration disabled until separately approved.

## Security tests after application

- Metadata: all 16 tables RLS-enabled; five enum labels; correct constraints/indexes/triggers, function owners/search paths/EXECUTE grants, NOLOGIN/NOBYPASSRLS roles and safe memberships; private not exposed; private bucket/size/MIME restrictions; no test helpers/policies installed.
- Guest isolation: valid server token accesses only its own order; forged/expired/revoked token fails; anonymous/authenticated browser direct order creation/reads fail; prices, totals, queue/status/payment cannot be forged; token/hash never appears in browser output or logs.
- Actual JWT AAL1/AAL2 HTTP requests: café-admin INSERT/DELETE fails, including upsert/bulk variants; existing edits succeed; developer insertion requires MFA; role mutation fails; revoked access fails next request.
- Independent writers: 100 simultaneous submissions, same-key retries, different-payload conflicts, guest caps and IP/table CAPTCHA thresholds. Block queue allocation across Manila midnight and verify the date read occurs after acquiring the lock, with old/cancelled queues preserved.
- Payment/expiry/holds: only unpaid/unheld orders expire; paid cancellation needs extra authority; cancelled/completed orders remain terminal; manual full refunds cannot be finalized twice. Expiry remains disabled and unscheduled initially.
- Actual Storage API downloads/uploads/updates: developer creates initial image, staff replaces only existing object, staff new-image/upsert/delete/rename-to-empty-slot fails; public reads only published images; verify cache visibility after archive, MIME/size/signature checks and cross-bucket behavior. SQL metadata writes are not a real upload test.
- Rehearse per-file failure rollback and backup restoration locally, checking custom roles/policies, migration history and data. Never use real order/history deletion as a test.

Local validation result: all three migrations and the SQL security suite pass. Twenty queued identical retries yield one order; twenty distinct requests yield unique numbers. Midnight-boundary tests pass. PGlite serializes requests and substitutes Auth/Storage interfaces, so these results are not multi-writer or hosted API proof.

## Free-plan backup and rollback

Free does not include the paid automatic backup/PITR workflow. Supabase recommends regular CLI db dump/manual off-site exports. Before application, export roles, application schema/data and migration history, and explicitly capture custom Auth/Storage policies/settings that default dumps may omit. Rehearse restoration into clean local Supabase; never blindly restore managed Auth/Storage definitions over platform-owned objects. Custom role passwords and external secrets need separate secure recovery procedures.

Back up actual Storage files separately through supported Storage APIs: SQL database exports contain metadata, not image bytes. Encrypt backups, keep them outside Git/the repository and web-served folders, and retain a second copy on existing free/offline storage. Dumps can contain sensitive Auth records and guest hashes even without plaintext tokens. Do not print connection strings or credentials in logs or commit exports. No export is generated in this phase.

On failure, stop and inspect which file committed and what migration history records. A failed file transaction does not undo earlier committed files. Prefer disabling the future live integration and applying an approved forward repair. Never use db reset --linked, truncate orders/counters, drop roles/tables or delete history as rollback. Restore into a separate controlled recovery environment and reconcile newer cash/orders before cutover. Manual backups cannot automatically recover writes after the last export; agree on backup frequency and restore-time targets before live operation.

## Primary sources

- [Backups](https://supabase.com/docs/guides/platform/backups) and [CLI backup/restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).
- [Free quotas](https://supabase.com/docs/guides/platform/billing-on-supabase), [database quota behavior](https://supabase.com/docs/guides/platform/database-size), [free TOTP MFA](https://supabase.com/docs/guides/auth/auth-mfa/totp).
- [Shared pooler connections](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits) and [custom-role inherited permissions](https://supabase.com/docs/guides/troubleshooting/custom-role-inherits-privileges-that-were-not-explicitly-granted-ddaa1c).
- [Migration workflow](https://supabase.com/docs/guides/local-development/cli-workflows), [private buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals), [Storage schema precautions](https://supabase.com/docs/guides/storage/schema/design).
