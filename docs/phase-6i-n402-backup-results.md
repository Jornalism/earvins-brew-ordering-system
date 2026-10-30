# Phase 6I n402 — backup retained; verification stopped

Overall result: **FAIL / verification incomplete**. One approved native pg_dump attempt completed successfully; no additional export or restore was performed.

## Passing checks

- Fresh VeraCrypt V: device, NTFS, restricted root/backup ACLs, sufficient space, pinned PostgreSQL 17.11 clients and CA certificate checks passed. AES and backing-container location remain user-confirmed facts.
- Fresh read-only hosted preflight passed against the expected project. The public schema had no relations/data, one previously reviewed `rls_auto_enable()` function, and the expected nonsecret metadata. Its definition matched the reviewed source. No excluded data was encountered in preflight.
- The approved n402 launcher enforced verify-full with the pinned CA and the Dashboard-confirmed Session Pooler configuration. The user entered the password privately in the native console. No password was captured by the assistant.
- pg_dump exit 0; stdout/stderr files empty. Exactly one export attempt; the consumed marker remains intact.
- Archive: `V:\DatabaseBackups\phase6i-native-n402\public-schema.dump`, **6,605 bytes**.
- SHA-256: `F44A7A800E9960763B02544E539EBAAA5EF1F36F2F03CCE8B954D935D84C8BC2`.
- PGDMP header and offline pg_restore listing passed. The selected TOC contains only the public schema/comment/ACL, the reviewed function, and public default privileges; no table-data, Auth, Storage-object or Vault entries appeared. This is not a complete payload-integrity or exclusion verification.

## Stop condition and exact cause

The subsequent **offline SQL extraction for inspection**, not a restore into a database, was invoked using `--file=(Join-Path ...)` directly in a PowerShell native-command argument. PowerShell did not form the intended single output-file argument. pg_restore rejected the invocation with “too many command-line arguments.” This is an inspection-command construction error, not evidence of a failed export or corrupt archive.

Per the explicit stop-on-integrity-check-failure condition, no corrected inspection was attempted and no hosted postflight was run. Full payload inspection, exclusions certification and before/after hosted metadata comparison remain incomplete. The original dump receipt correctly remains provisional (`AWAITING_OFFLINE_INTEGRITY_AND_POSTCHECK`), not PASS.

All backup and inspection artifacts remain under the encrypted V: run directory; no extracted database SQL was printed. Nothing was deleted. No hosted writes, migrations, role/account/password changes, Git operations, deployment or checkout activation occurred.

## Next approval needed

Request separate approval to correct and rerun **offline verification of this existing archive only** (precompute the output path, pass `--file` and its value as separate native arguments), followed by the previously intended read-only hosted postflight if offline checks pass. Do not rerun pg_dump or reset the n402 marker. A restore remains separately gated and is not authorized by this report.
