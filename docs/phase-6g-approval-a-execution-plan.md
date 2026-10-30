# Phase 6G — Approval A execution plan

> Historical proposal: Phase 6H supersedes the wrapper guard and package checksum below. Do not execute this report's old command/hash or reuse its conditional approval statement. See `docs/phase-6h-migration-blockers-results.md`; hosted execution remains unapproved.

21 October 2026. **Approval A: BLOCKED FOR EXECUTION.** PostgreSQL/dependency checks support the baseline, but hosted Storage-policy operator rights are unresolved. Verified backup/recovery evidence and a focused disposable rehearsal of the new atomic/bookkeeping wrapper are also missing. No SQL migration was executed anywhere; no hosted/local database data, permissions, accounts, images or Git state were changed.

## 1. Fresh hosted read-only findings

Confirmed through the existing CLI credential and allowlisted Management API reads:

- Project `earvins-brew-ordering-system`, public reference **`yzcyhxokibfyprpbkrkv`**, ACTIVE_HEALTHY, Singapore `ap-southeast-1`, PostgreSQL **17.11.0.003** (server 17.11).
- No public/private application relations or Earvin's roles; no `private` schema or migration-history table; no Storage buckets or policies returned. No application enum/types found. These comparable checks match Phase 6F: no detected application-schema drift.
- `public` is owned by `pg_database_owner`. The routine `public.rls_auto_enable` was observed; the earlier inventory did not fingerprint routines, so its prior existence/change cannot be established. Do not overwrite it. No source baseline function collides with that name. The prepared guard rejects additional unexpected public routine names.
- Required roles exist; `postgres` advertises CREATEROLE. Auth `id`, `banned_until`, `deleted_at`, `auth.uid()`, `auth.jwt()`, random UUID support, Asia/Manila and `storage.allow_any_operation(text[])` are present. Further catalog checks confirm postgres bucket INSERT, public-schema CREATE and database CREATE rights, **but `pg_has_role('postgres', storage.objects owner, 'USAGE') = false`**. Ordinary PostgreSQL policy DDL requires ownership; provider-specific handling may differ, but was not demonstrated. No new grant or SET ROLE workaround is authorized. Confirm a supported operator path or propose any necessary permission change separately. The proposed bundle now fails before application writes on this unresolved ownership condition.
- `public.rls_auto_enable` is owned by postgres and SECURITY DEFINER; an enabled `ensure_rls` event trigger is also postgres-owned. Other observed DDL event triggers are supabase_admin-owned. No trigger/function was executed or altered during this inspection. The prior disposable Auth/Storage stand-ins do not establish these managed ownership semantics.
- No listed backups; PITR false. Database SSL enforcement remains false; Auth signup remains open, TOTP enabled, site URL local. No settings changed. Transaction pooler/SCRAM metadata is available; this is not an authenticated PostgreSQL TLS test.

This metadata inspection downloaded no customer/account records. Free-plan billing entitlement was not independently established; do not activate paid features. Supabase recommends operator exports/off-site backups for Free projects. Database dumps do not include Storage object bytes. See [official backup guidance](https://supabase.com/docs/guides/platform/backups).

## 2. Exact baseline, in order

| Order | Project-relative source |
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
| 011 | **`deployment/workers/migration-011-production.proposed.sql`**, replacing unapplied original 011 |
| 012 | `supabase/migrations/20261020001200_developer_product_drafts.sql` |
| 013 | `supabase/migrations/20261020001300_customer_catalog_visibility.sql` |

**Excluded / Approval B only:** `deployment/workers/security-014.proposed.sql`, version `20261021001400`; application LOGIN provisioning/membership; narrow production catalog/QR grants; publication workflow. Do not run `db push`, `migration up`, `link`, reset, migration repair, seeds or LOCAL-only scripts from the existing project directory.

Baseline-inherent permissions/RLS and two **NOLOGIN** roles (`earvins_guest_server`, `earvins_maintenance`) are part of A, not new login credentials. Developer/MFA and current banned/deleted/revoked restrictions remain. Owner/Admin product creation/deletion remain restricted. Corrected 011 only conditionally revokes an optional local role; it does not create/grant/require one.

The sources contain no QA catalog, test accounts/orders, LOCAL capability provisioning, table QR rows or uploads. Expected writes are schema/security definitions, one security-settings singleton, one private WebP/1 MiB bucket metadata row and bookkeeping. Products/categories/tables/orders/staff roles stay empty. In particular, 012's legacy publication default cannot publish rows on this empty baseline; all new products default to unavailable drafts. **Do not import/publish a catalog after A alone:** 014's production price-visibility hardening is still separate. Checkout is not activated.

## 3. Proposed local package and exact commands

Prepared, **NOT executed**:

- `deployment/approval-a/baseline-001-013.proposed.sql`
- `deployment/approval-a/manifest.json` — exact per-source SHA-256 values
- `deployment/approval-a/verify-after.sql` — read-only post-check commands
- Generator: `scripts/prepare-approval-a.mjs` (filesystem only; cannot connect to a database)

Bundle SHA-256: `12695ad1a08a2ef3de9b3cda38eddd7d31499dd0f5b1da396ad60513443acf31`.

The wrapper removes only each source's outer BEGIN/COMMIT, keeps body order, and uses one outer transaction plus transaction-scoped advisory lock. It fails on wrong operator/database/version, existing application schema/history/roles, changed Storage baseline or missing dependencies. Standard-shaped `supabase_migrations.schema_migrations` bookkeeping and thirteen full source/checksum-verifiable history entries commit with the schema. The history schema/table has restricted access and RLS. **This bookkeeping/bootstrap is additional execution SQL and must be explicitly included in the later approval.** It introduces no application EXECUTE/login grants.

Local regeneration/inspection only:

```powershell
Set-Location -LiteralPath 'C:\Users\nico\Documents\Earvins-Brew-Website'
node scripts/prepare-approval-a.mjs
Get-FileHash -Algorithm SHA256 -LiteralPath 'deployment/approval-a/baseline-001-013.proposed.sql'
```

Future execution proposal below is **BLOCKED / NOT AUTHORIZED**. Use it only after the wrapper rehearsal, backup evidence and a new explicit Approval A. It uses the fixed project HTTPS Management API and existing operator credential in memory, not a password-bearing command line or service-role browser key. The SQL endpoint is [documented here](https://supabase.com/docs/reference/api/v1-run-a-query); actual operator behavior remains to be verified. Any refusal/error stops the process—do not add grants to make it pass.

```powershell
# DO NOT RUN NOW. Future approved operator session only.
Set-Location -LiteralPath 'C:\Users\nico\Documents\Earvins-Brew-Website'
. ([scriptblock]::Create((Get-Content -LiteralPath 'scripts/inspect-phase6f-hosted.ps1' -Raw)))
$approvedRef = 'yzcyhxokibfyprpbkrkv'
if ($project.id -ne $approvedRef -or $project.name -ne 'earvins-brew-ordering-system' -or $project.region -ne 'ap-southeast-1') { throw 'Wrong project: STOP' }
$bundle = 'deployment/approval-a/baseline-001-013.proposed.sql'
$expectedHash = '12695ad1a08a2ef3de9b3cda38eddd7d31499dd0f5b1da396ad60513443acf31'
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $bundle).Hash.ToLowerInvariant() -ne $expectedHash) { throw 'Package changed: STOP' }
# Operator must independently review the verified backup/recovery receipt and
# fresh empty-schema inventory here. Absence or drift means STOP, not consent.
if ((Read-Host 'Type the approved project reference after all prerequisites pass') -ne $approvedRef) { throw 'Cancelled' }
$managementHeaders = @{Authorization=('Bearer '+[EarvinsReadCredential]::Load())}
try {
  $payload = @{query=(Get-Content -LiteralPath $bundle -Raw);read_only=$false} | ConvertTo-Json -Compress
  Invoke-WebRequest -Uri ('https://api.supabase.com/v1/projects/'+$approvedRef+'/database/query') -Method Post -Headers $managementHeaders -ContentType 'application/json; charset=utf-8' -Body $payload -TimeoutSec 60 | Out-Null
} catch { throw 'Execution failed or commit outcome uncertain: STOP; inspect read-only history before retrying.' }
finally { $managementHeaders.Clear(); $payload=$null }
```

The typed project reference is wrong-target protection, **not authorization**. Read-only preflight does not enable this command. No automatic retry or migration runner was installed.

## 4. Prerequisites, verification and recovery

Before any execution: obtain and hash an encrypted operator-controlled prechange schema/role/Storage-policy/settings backup, record its exclusions, and validate a scoped restore in an isolated disposable environment. Never assume a SQL/schema-only dump covers Auth data, role passwords or physical image bytes. No customer/account export is authorized by this metadata task; request scope explicitly if recovery requires one. The application schema and buckets are empty now, but managed Auth/settings/policies must still be preserved.

Rehearse this new wrapper/bookkeeping transaction with a forced mid-batch failure and lost-response recovery in a disposable environment only, with separate permission for those SQL writes. Reuse the prior 67 baseline assertions rather than another large suite. The previous migration-body and corrected-011 rehearsals passed; they did **not** validate this new wrapper/ledger or actual hosted ownership.

After an approved commit, run `verify-after.sql` as the same approved operator in read-only mode (SQL Editor or the query endpoint with `read_only=true`). Do not grant extra read permissions if a restricted metadata user cannot inspect the protected ledger. It checks:

- Exactly thirteen history rows and matching source SHA-256 values; no 014.
- Exactly **21** public/private application tables, all RLS-enabled.
- Two nonadministrative NOLOGIN roles; guest EXECUTE allowlist is exactly `create_guest_session`, `place_order`, `read_guest_order`.
- Function search paths/ACLs, Developer/MFA and restrictive product/Storage policies against reviewed sources; five exact statuses.
- Private WebP/1 MiB bucket; zero products, orders, tables or staff-role rows; no LOCAL overlay/014 catalog/publication helper.

Real Developer/Owner login/MFA, Storage API and ordering tests require separately approved accounts/permissions/data later; they are not proven by metadata.

On interruption/error: stop all writes. Within the proposed transaction, a statement failure aborts the transaction; normal disconnect before COMMIT rolls it back. A timeout/disconnect during COMMIT has an **unknown outcome** until read-only history/source hashes and object inventory establish it. Never retry blindly or repair history to hide partial application. Check for any lingering operator transaction/lock; do not terminate unrelated sessions.

If all thirteen entries committed, verify and retain them. If none committed and the baseline is unchanged, a retry still needs operator review. Any partial/mismatched history or unexpected objects means stop for investigation. No automatic reset, DROP CASCADE, down-migration, account deletion or old snapshot restore is permitted. Committed recovery should prefer a reviewed forward fix; restoring over later orders can destroy history. Free plan provides no verified PITR/one-click undo here; recovery time/data loss depends on operator backups.

## 5. Approval gate

**BLOCKED today:** supported Storage-policy operator access, backup/restore evidence and new-wrapper atomicity rehearsal remain outstanding. The current package deliberately refuses the observed postgres Storage ownership state. The plan and artifacts are ready for review, not execution. Any operator/guard change must be reviewed and produces a new approval hash. Structural/hash checks and focused generator lint passed; no redundant database/browser/load suite was run.

After those blockers pass, the narrow approval statement would be:

> I approve applying ONLY migrations 001–013 listed in `deployment/approval-a/manifest.json`, using corrected unapplied 011 and the reviewed atomic migration-history bootstrap, package SHA-256 `12695ad1a08a2ef3de9b3cda38eddd7d31499dd0f5b1da396ad60513443acf31`, to Supabase project `yzcyhxokibfyprpbkrkv` (`earvins-brew-ordering-system`) after verified backup/recovery, confirmed supported Storage-policy ownership and fresh preflight. Stop on drift, failure or uncertain commit. I do not approve 014, application logins, accounts, catalog/images/QR initialization, deployment or checkout activation.

**Next approval request:** authorize only a disposable LOCAL wrapper/managed-ownership rehearsal and define/approve the hosted read-only backup/export scope and recovery receipt. First establish the supported hosted Storage-policy operator path through read-only evidence or official provider guidance; do not grant extra rights or issue hosted DDL probes. Do not interpret the conditional future statement above, this report, or Phase 6G as permission for hosted SQL writes. Preserve all LOCAL data; its prior fingerprint limitation remains unchanged.
