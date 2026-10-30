# Phase 6H — Approval A blocker results

21 October 2026. **Approval A remains BLOCKED.** Only disposable LOCAL SQL tests and scoped hosted metadata reads were performed. No hosted DDL/grants/settings/data exports, persistent LOCAL DB access, accounts/MFA changes, 014 execution, deployment, paid activation or Git writes.

| Original blocker | Result | Evidence / smallest next action |
|---|---|---|
| A. Hosted Storage-policy authorization | **UNVERIFIED end-to-end**; documented configuration and LOCAL mechanism PASS | Existing hosted delegation explicitly covers postgres/storage.objects; exact proposed hosted execution role/channel has not been exercised. Verify that operator identity read-only before any later approved application; do not grant extra rights or issue hosted DDL probes. |
| B. Atomic wrapper/history | **PASS in disposable PostgreSQL 17.11** | 56 targeted assertions, all 13 migration hashes unchanged, rollback/disconnection/history checks passed. Revised package requires new review/approval hash. |
| C. Actual backup/restore | **UNVERIFIED** | No backup exported or restored, as instructed. Hosted API lists zero backups and PITR=false. Approve a precise metadata-only export and disposable restore scope first. |

## Storage ownership: corrected diagnosis

The affected managed table is `storage.objects`, owned by `supabase_storage_admin`; migrations 003–005 create/alter its product-image RLS policies. `storage.buckets` receives one bucket metadata row. No ownership change, RLS disabling, service-role workaround or new permission is needed by the proposed supported mechanism.

The earlier `pg_has_role(postgres, owner, USAGE)=false` result was accurate, but insufficient to establish policy-management denial. Supabase's [documented supautils policy delegation](https://github.com/supabase/supautils#manage-policies) can authorize policy DDL without table ownership. Fresh read-only hosted evidence confirms:

- `postgres` has neither inherited ownership nor membership in the Storage owner role.
- The registered `supautils.policy_grants` setting has protected `sighup` context and explicitly includes `postgres: storage.objects` (also other managed tables).
- `session_preload_libraries` includes supautils; it was not in shared_preload_libraries. Registered module settings therefore matter, not a shared-preload-only check.
- `storage.objects` ownership, bucket/policy counts (zero) and backup capability were read only. No policy was created remotely.

In disposable fixtures, postgres was a **non-superuser, non-BYPASSRLS, non-owner and non-member** operator. Ordinary policy creation failed with 42501. With the real cached image's supautils module and an isolated exact-table policy grant, CREATE/ALTER/COMMENT/DROP POLICY worked; policy creation on another table, disabling object RLS and dropping the object table remained denied. This models the supported mechanism; it does not certify the hosted provider version or Management API execution identity.

Small revision: the wrapper now accepts **ownership OR a registered server-protected delegation explicitly naming current_user/storage.objects**. It never SETs/LOADs/grants anything. A first draft unnecessarily read restricted preload parameters and was rejected; that read was removed rather than granting pg_read_all_settings. Module registration plus the protected exact delegation is sufficient for this guard. Hosted operator verification remains fail-closed: the wrapper still requires current_user=postgres and the intended database/version.

## Wrapper rehearsal

Reused the cached Supabase PostgreSQL image, no pulls. Five final test containers had unique run labels, no network, no published ports, read-only root filesystems, tmpfs-only database storage and bounded resources. No existing Supabase container/volume was a SQL target. All test containers, including earlier failed harness runs, were removed; cached images and all persistent data were retained.

**56 assertions PASS**, covering ordered 001–010/corrected 011/012/013, 014 exclusion, exact source hashes, 21 RLS-enabled application tables, thirteen committed hash-matching history rows, no catalog/orders/Auth users/table rows, and no LOCAL helper role. Repeated execution safely refuses existing schema/history; it is not an automatic rerun/resume tool. Partial history and deliberately corrupted ledger content are rejected, never interpreted as success.

Injected failure after migration 001 rolled back schema, new roles, bucket and ledger together. Independent connections terminated the known fixture backend before COMMIT (nothing persisted) and after COMMIT (all thirteen entries remained complete). These prove PostgreSQL transaction/history behavior, **not** the hosted HTTP endpoint's handling of timeouts. An ambiguous production response must still stop writes and reconcile exact history/object hashes read-only before any retry.

A pure SQL-admission helper now rejects checksum drift, explicit inner transaction controls/psql commands and reviewed transaction-incompatible forms such as VACUUM, CREATE DATABASE, ALTER SYSTEM and concurrent index DDL. Strings, dollar bodies and nested comments are masked correctly. It is conservative admission, not a universal SQL parser; unfamiliar constructs require review. Sources 001–013 were not edited to pass tests. No new application grants were introduced.

Revised **PROPOSED / HOSTED NOT EXECUTED** package:

- `deployment/approval-a/baseline-001-013.proposed.sql`
- `deployment/approval-a/manifest.json`
- `deployment/approval-a/verify-after.sql`
- SHA-256 **`a03403534507246169b6a1b60a961df59b057146ddd54eeff1917f13de7cb1f5`**

The Phase 6G hash/conditional approval is obsolete. Do not execute its old command. Relevant lint/syntax checks passed; no browser/load/large application suite was repeated. Ignored evidence: `tmp/phase6h-wrapper-results.json`.

## Backup and recovery procedure — preparation ONLY

Supported logical tools exist; [Supabase's Free-plan guidance](https://supabase.com/docs/guides/platform/backups) recommends operator exports and off-site copies. This project has no listed backup/PITR. Native PostgreSQL clients were not found on PATH; matching free PG17 clients are available in the cached image used above. No client installation or hosted connection/export was performed for backup preparation.

**Minimum proposed export approval for empty Approval A:** schema-only public definitions (including the preexisting RLS routine), allowlisted role flags/membership metadata, current Storage bucket/policy metadata and nonsecret Auth/extension/settings inventory. Record absent private/history schemas. No customer rows, auth.users/sessions/MFA contents, passwords, arbitrary role settings, Vault data or API keys. Storage buckets currently number zero; this does not establish that Auth users do not exist. A schema-only receipt is not a full-project data backup.

After separate approval only:

1. Privately configure a [libpq service file](https://www.postgresql.org/docs/17/libpq-pgservice.html) outside this repository for `earvins_backup_ro`: exact Dashboard-confirmed session pooler, intended project/operator, verified CA/hostname (`sslmode=verify-full`), connect timeout and default_transaction_read_only=on. Keep password in a separate protected passfile, never argv/chat/source/environment dumps. Do not reset passwords or create a backup role. Missing credential/access/TLS support means stop for approval.
2. Use an encrypted, access-restricted backup directory outside Git and cloud-sync/public folders. Restrict private config mounts read-only; expose only that output directory to the client. Protect an independent encrypted copy and key recovery separately. Do not enable paid backup services.
3. The following are **future commands, NOT RUN**. `PRIVATE_CFG` must contain only the reviewed service/passfile/CA files; `PRIVATE_BACKUP` is a new private output directory. Confirm source project and scope immediately before execution. No password appears in these arguments:

Placeholder-only `/cfg/pg_service.conf` contract (fill privately after approval; obtain host/port from Dashboard, not guesses):

```ini
[earvins_backup_ro]
host=EXACT_DASHBOARD_SESSION_POOLER_HOST
port=EXACT_DASHBOARD_SESSION_POOLER_PORT
dbname=postgres
user=EXACT_DASHBOARD_OPERATOR_LOGIN_FOR_yzcyhxokibfyprpbkrkv
sslmode=verify-full
sslrootcert=/cfg/ca.pem
passfile=/tmp/pgpass
connect_timeout=5
options=-c default_transaction_read_only=on
```

Enter the existing database password privately only in the protected passfile; never send it here. Windows bind mounts may not expose Linux 0600 permissions, so the future command copies only the private passfile into container tmpfs with owner-only mode, uses it, then removes it with the disposable container. Nothing changes the original credential file or hosted credentials.

```powershell
# FUTURE separately approved metadata export ONLY. Not authorization to run.
$pgImage = 'sha256:6058a6759ab9268cff8ee70641d61f1bd75953316281b76427cf5a6b4db2eafc'
docker run --rm --pull never --read-only --network bridge --user postgres `
  --tmpfs '/tmp:rw,nosuid,nodev,noexec,size=16m' `
  --mount 'type=bind,source=PRIVATE_CFG,target=/cfg,readonly' `
  --mount 'type=bind,source=PRIVATE_BACKUP,target=/out' `
  -e PGSERVICEFILE=/cfg/pg_service.conf --entrypoint sh $pgImage -c `
  'umask 077; cp /cfg/pgpass /tmp/pgpass && chmod 600 /tmp/pgpass && exec pg_dump --dbname=service=earvins_backup_ro --schema-only --schema=public --format=custom --file=/out/public-schema.dump'
```

`PRIVATE_CFG`/`PRIVATE_BACKUP` are placeholders, not created directories. Scope is deliberately public-schema-only, not the full database. Capture role flags/membership and Storage/settings through a reviewed metadata allowlist, not raw pg_dumpall: even excluding role passwords may leave secret-bearing role settings. A general data-only dump is **not** approved. See [pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) for archive/scope semantics; treat warnings, access errors and omitted objects as an incomplete backup, not success.

4. Record project reference, UTC time, image/tool versions, scope/exclusions, file sizes/SHA-256 and metadata fingerprints in a secret-free receipt. Verify files decrypt and archive contents match the allowlist. No receipt exists yet.
5. For restoration, obtain separate approval for a brand-new, labelled, network-disabled LOCAL target with tmpfs data and no persistent mounts. Create only isolated fixture roles/dependencies needed by the reviewed archive. Copy the already-approved archive into `/tmp` of that test container. **Never use the existing Supabase stack or a hosted URL as restore target.** Exact core commands, after checked `DISPOSABLE_CONTAINER` identity and fixture setup:

```powershell
# FUTURE isolated restore ONLY; placeholders cannot identify a live database.
docker cp 'PRIVATE_BACKUP/public-schema.dump' 'DISPOSABLE_CONTAINER:/tmp/public-schema.dump'
docker exec DISPOSABLE_CONTAINER pg_restore --list /tmp/public-schema.dump
docker exec DISPOSABLE_CONTAINER createdb -h /tmp -U fixture_bootstrap restore_fixture
docker exec DISPOSABLE_CONTAINER pg_restore -h /tmp -U fixture_bootstrap `
  --dbname=restore_fixture --no-owner --single-transaction --exit-on-error `
  /tmp/public-schema.dump
```

Do not use --clean/--create, broad trigger suppression or restore over production. Inspect archive code before execution; [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html) executes source definitions. Compare expected definitions, grants/RLS and metadata fingerprints, then remove only the labelled disposable target. A scoped public-schema restore does not certify managed Auth/Storage recovery or exact original ownership: record those exclusions. Full managed-service rehearsal needs a separately approved disposable Supabase setup and reviewed compatibility plan.

**Auth/Storage limits:** Supabase's [restore guidance](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) requires separate attention to managed-schema customizations. Auth configuration/provider secrets, signing/encryption material and MFA/session data are not recreated by a public-schema backup. No secret export or Auth/MFA reset is authorized; a broader recovery plan needs explicit sensitive-data scope and supported provider procedures. Storage SQL metadata does not include image bytes; future nonempty buckets need a separately authorized private object backup. App login passwords are intentionally absent and cannot be recovered from these artifacts. Do not blindly replay managed roles/owners.

Without verified exports/restores or PITR, achievable recovery point is the last independently verified approved snapshot, and recovery time is unmeasured. PostgreSQL atomic rollback is useful but not a replacement for recovery after a committed change or provider failure.

## Remaining approvals and stop point

1. Confirm the proposed hosted execution channel really uses postgres with the observed delegation, using operator-context **read-only** evidence/provider support. Otherwise retain A as UNVERIFIED; no extra hosted grants or DDL probes.
2. Approve the exact metadata-only export scope above, private credential/file handling and a new disposable restore rehearsal. Broader Auth/data/Storage-byte exports require a separate scope, never implicit consent.
3. Review the revised wrapper and new hash. Actual hosted 001–013 plus history/bootstrap execution still needs a later narrow approval after mandatory blockers pass. Migration 014, accounts, catalog/table initialization, deployment and checkout remain excluded.

Changes: new `scripts/approval-a-sql.mjs`, `scripts/test-phase6h-wrapper.mjs`; updated `scripts/prepare-approval-a.mjs` and its three proposed artifacts; historical-warning note in Phase 6G; this report. No baseline migration file changed. Persistent products/images/archives, three orders, eight tables, accounts/MFA and counters were not read or written. No complete fingerprint comparison is claimed; the earlier baseline limitation remains. **Stop here: Approval A is not READY.**
