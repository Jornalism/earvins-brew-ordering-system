# Phase 6I — Windows-native preparation: BLOCKED, not executed

## Current gate — prerequisites PASS; native backup execution awaits approval

User explicitly accepts retaining the unused bundled postgres.exe/initdb.exe/stackbuilder.exe. They must not be executed, modified or deleted. This resolves the component-acceptance caveat, not by removing files or weakening checks.

Fresh offline recheck: V: maps to VeraCryptVolumeV, NTFS, expected 1,073,475,584-byte volume; free space 1,055,744,000 bytes exceeds the 256 MiB minimum. Root, BackupConfig and DatabaseBackups retain protected nico/SYSTEM/Administrators-only FullControl ACLs, no reparse points. All three verified 17.11 client hashes and CA hash/validity period still match. No client or unused binary was executed during this recheck; no database connection occurred. AES/backing-path location remain previously user-confirmed.

**Ready for separate approval of this exact scope:**

1. Prepare/review a new one-use native launcher offline, pinned to verified pg_dump/pg_restore paths. Fresh destination `V:\DatabaseBackups\phase6i-native-n401` and process-only temporary directory under `V:\BackupConfig`; refuse existing run/marker, unsafe paths, insufficient capacity, changed hashes/permissions or unexpected hosted state. Never reuse b319/c842 authorization or markers.
2. Bounded read-only pre/post inspections of the exact approved hosted project. Only public-schema definitions, relevant named-role flags/membership, approved nonsecret Storage bucket/policy metadata, extension/essential nonsecret database metadata and migration-history presence/absence. Privately inspect definitions for sensitive material and stop on unexpected objects/dependencies/drift.
3. **One native pg_dump attempt**, schema-only/public-only/custom archive, writing directly to `V:\DatabaseBackups\phase6i-native-n401\public-schema.dump`. Dashboard-confirmed Session Pooler host, port 5432, database postgres, full routing username; verify-full, unchanged CA, TLS 1.2 minimum, bounded connect/lock/statement timeouts, read-only transaction defaults. Existing password enters only through hidden interactive console prompt. No password files, environment secrets, command-line password, recording or automatic retry. Single-use marker is consumed before invocation, including failures/interruption.
4. Local archive inspection with pg_restore **without a database target**: TOC listing and review-SQL extraction only, all artifacts/logs/temp on V:. No restore SQL execution. Verify allowlist/exclusions, completeness/warnings, SHA-256, size, file permissions and source pre/post fingerprints; save a secret-free receipt. Partial/failed archives remain clearly incomplete; stop rather than retry.

Exclude application/order/product/customer rows; Auth users/sessions/identities/MFA; passwords/API keys/Vault contents; Storage objects/bytes; unrelated schema definitions and arbitrary role settings. No hosted writes/grants/accounts/migrations, passwords resets, Git/deployment/checkout activation, server/StackBuilder execution or isolated restore. Native hosted TLS and archive integrity are **not yet tested**; readiness is conditional on the actual run passing, not a claim of backup/recovery success.

Nothing in this section authorizes execution. Next approval requested: one fresh n401 native metadata-only backup run plus the scoped checks above. Restore and any additional export require separate approval.

## Current offline verification — clients PASS; component caveat

All three explicit paths below ran `--version`, exit 0, reporting PostgreSQL **17.11**:

| Executable | SHA-256 |
|---|---|
| `C:\Program Files\PostgreSQL\17\bin\pg_dump.exe` | `eaa2d00935e0dd55a6ad7aa2f106d013dcb4e793b7e7d2c6df64bf5b60fbdcd7` |
| `C:\Program Files\PostgreSQL\17\bin\pg_restore.exe` | `b91271bd574183dadd17b7dc996dd793805de3eab676e7f9991a067360edf4ce` |
| `C:\Program Files\PostgreSQL\17\bin\psql.exe` | `c290c7f0a3335f290f8c18011a1e5afa03ee3cdd628697a5f3e767e5f1d3d10d` |

The individual client EXEs are unsigned. Trust rests on the verified official EDB installation package, not individual Authenticode signatures or names/version text alone. Original installer signature remains Valid and its recorded SHA-256 is unchanged. Installed clients are Administrators-owned; SYSTEM/Administrators have FullControl while Users/application packages have read/execute. Recorded file hashes are baseline fingerprints, not vendor-published per-file hash comparisons. Native hosted TLS/backup has not been tested.

No relevant Windows PostgreSQL service or PostgreSQL/pgAdmin/StackBuilder process was found. No default data directory or PG_VERSION cluster marker exists under the installation root. No pgAdmin executable/directory or dedicated StackBuilder directory was found. Installation summary identifies Command Line Tools only, with no server/data-directory/service/pgAdmin/StackBuilder section. Installation registry contains Branding and CLT_Version rather than server configuration; only the SQL Shell shortcut was observed. Existing Linux Supabase was not accessed. This is not a full-disk claim about all database files.

**Caveat:** the installed payload contains `bin\postgres.exe`, `bin\initdb.exe` and `bin\stackbuilder.exe` (StackBuilder 4.2.2, 437,880 bytes). Therefore literal absence of server/StackBuilder binaries cannot be certified, despite no server configuration or observed running process. Nothing was removed or launched to resolve this. Confirm acceptance of unused bundled files or separately approve remediation before marking the strict component requirement fully satisfied.

Native availability/version prerequisites PASS; overall strict component audit PARTIAL. No database connection, export, restore, migration, password/account change, Git operation or deployment occurred. Resolve the caveat before advancing; any fresh native metadata-only backup still needs explicit approval and renewed scope/volume/TLS preflight. Earlier missing-client and installer-pending entries below are historical.

## Installer verification / approved client-only setup in progress

Downloaded `C:\Users\nico\Downloads\postgresql-17.11-5-windows-x64.exe`, 413,001,200 bytes. Authenticode status Valid, signer EnterpriseDB Corporation, signer thumbprint `7BEDD1269FCCF7A5D95F18274750B79893C06C70`, trusted DigiCert timestamp present. SHA-256 `612c7f5400a003aaffa0372cb273eed52278f93c680ab911eb9cb2229e329072`. No browser origin stream was available; independent official-source verification followed the PostgreSQL-linked EDB 17.11 Windows table entry, fileid 1260614, via HTTPS HEAD to `https://get.enterprisedb.com/postgresql/postgresql-17.11-5-windows-x64.exe`, HTTP 200, matching filename and content length. Integrity is supported by the valid Authenticode signed-content check; the local SHA-256 is a fingerprint, not a comparison to a separately published vendor hash.

User explicitly approved Command Line Tools ONLY. Existing x64 VC runtime v14.50.35719.00 is installed, no Windows PostgreSQL service existed and the target installation directory was absent. Launch requested only after a fresh hash/signature check, with documented EDB flags: `--mode win32 --enable-components commandlinetools --disable-components server,pgAdmin,stackbuilder --install_runtimes 0 --prefix "C:\Program Files\PostgreSQL\17"`. User must confirm appropriate UAC publisher and component selection; stop on database/password/port/server prompts. No additional runtime installation is enabled.

Completion and native executable versions remain PENDING private manual wizard completion; no database connections, exports/restores, Git operations or deployment occurred. Following completion, verify the three explicit native executable paths, versions/package provenance and absence of a new server service using offline checks only. Earlier absence findings below describe the pre-install baseline.

## Offline results

No native pg_dump.exe, pg_restore.exe or psql.exe found on PATH, standard PostgreSQL/pgAdmin installation locations, common PostgreSQL package-manager locations, PostgreSQL-named Downloads folders or relevant installation registry records. This was a focused search, not a full-disk search. No executable candidate exists in the checked locations, so native paths, versions and authenticity remain UNVERIFIED.

V: check PASS: VeraCrypt device mapping, NTFS, expected 1,073,475,584-byte volume, 1,055,744,000 bytes free. Root and both backup folders retain protected ACLs allowing only nico, SYSTEM and Administrators. CA file SHA-256 unchanged: `700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7`. AES/backing-file location remain user-confirmed. No hosted connection, export, restore, install, Git operation or cloud change ran. Previous b319 artifacts remain unchanged.

## Installation recommendation — separate approval required

Use the [PostgreSQL Windows page](https://www.postgresql.org/download/windows/), which links to the free EDB installer and binary ZIP. Choose maintained Windows x64 PostgreSQL **17** command-line tools, preferably at least the verified hosted minor version. Do not use third-party repackaged binaries or paid subscriptions.

After explicit approval only: obtain the official package; verify distribution origin and Authenticode publisher/status before executing it, plus any publisher-provided checksum. A self-calculated checksum alone is not authenticity evidence. Never automatically unblock an installer or approve a trust warning.

In Select Components, choose **Command Line Tools only**; deselect PostgreSQL Server, pgAdmin and Stack Builder. [EDB lists pg_dump/pg_restore/psql in that component](https://www.enterprisedb.com/docs/supported-open-source/postgresql/installing/windows/). If server/service creation, a database password or a listening port is required, stop and review. Never enter the hosted password into the installer. No system PATH change is needed: use explicit executable paths. The anticipated `C:\Program Files\PostgreSQL\17\bin` path does not currently exist.

After installation: verify paths, protected installation ACLs, package/binary hashes, signatures where supplied, bundled DLL provenance and each tool's offline `--version`. Unsigned components need a trusted package provenance chain; names/version text alone do not establish trust. No installation/download was performed here.

## Reviewed workflow contract — not a runnable export launcher

1. Recheck exact native tools/dependencies, V: identity/ACL/space and valid CA. Create a fresh uniquely named run directory under `V:\DatabaseBackups` and atomically consume a one-attempt marker before dumping. Do not reuse b319 or reset old markers. No retries.
2. Use native CMD, avoiding the bundled PowerShell module issue. Set child-process TEMP/TMP to a restricted V: directory. Clear inherited PG connection/service/password overrides without printing values. Set read-only transaction defaults and bounded timeouts. Point PGPASSFILE to a checked nonexistent V: path; never create a password file or set PGPASSWORD.
3. Refresh the separately approved fixed-scope hosted preinspection. Expect the approved public definitions only; privately inspect definitions for secrets, unexpected objects/dependencies and drift. Store approved nonsecret inventory on V:. Previous preflight results are not current hosted evidence.
4. Reviewed pg_dump flags: `--schema-only --schema=public --format=custom --strict-names --password --lock-wait-timeout=10s`, with an explicit archive `--file` under the new V: run. Connection: approved Session Pooler host, port **5432**, database postgres, username `postgres.yzcyhxokibfyprpbkrkv`, **verify-full**, verified CA, TLS 1.2 minimum, connect timeout and read-only defaults. The existing password is entered only at the hidden native prompt, never in argv/history/scripts/environment/logs. No weaker TLS fallback.
5. Direct archive/inventory/log/TOC/review SQL outputs to V: only; no PowerShell archive pipeline or C: staging. Review warnings privately; any warning, permission/scope/capacity/authentication/TLS failure stops the run, retaining clearly marked incomplete encrypted files. No automatic retries.
6. Native pg_restore `--list` and `--file` can inspect an archive offline, with all output on V: and **no --dbname or target connection**. This is not a restore. Verify schema-only TOC, exclusions, definition safety, SHA-256, size, completeness and approved pre/post metadata fingerprints. Exit zero alone is not integrity PASS. Actual restore needs separate approval.

Scope exclusions remain mandatory: application/customer/product/order rows; Auth users/sessions/MFA; passwords/API keys/Vault contents; Storage objects/bytes; unrelated managed schema definitions; arbitrary role settings. No pg_dumpall, role replay, account/password changes, hosted writes or checkout activation.

Application-controlled temporary files and outputs must be ordinary non-reparse descendants of protected V: folders. Installation files may reside in Program Files but must not receive database output. Custom archive compression is not encryption; VeraCrypt provides at-rest protection when dismounted. OS paging/hibernation/crash reporting and endpoint capture were not audited or disabled, so no forensic guarantee about process-memory persistence is claimed. Broader OS security changes require separate approval.

## Stop/approval gate

Security readiness remains BLOCKED because a trusted native client is unavailable. Next request: approve acquiring/installing only official PostgreSQL 17 command-line tools, with no server/service creation. Then verify the concrete clients offline and prepare the final pinned-path launcher. A fresh single export attempt requires another explicit approval. No installation, connection, export or restore is authorized by this preparation report.
