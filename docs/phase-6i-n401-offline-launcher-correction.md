# Phase 6I — n401 offline diagnosis; corrected n402 preparation

**Offline verification PASS: 33 checks. No hosted connections, SQL queries, pg_dump/psql/pg_restore executions, exports or restores.** n402 execution still requires separate approval and fresh scoped preinspection. n401 remains closed; its launcher, failure records and metadata were not changed or reused for a live attempt.

## Exact cause

n401 sent the intended flags through `CALL` into another `.cmd` file. CMD's batch-argument rules treat an unquoted equals sign as an argument separator. Instrumented, offline-only reproduction passed the first three checks, then showed the fourth argument as `--schema`, followed by `public`, rather than the checker's expected single `--schema=public`. The audit exited at that comparison (diagnostic exit 14). Later equals-style flags would suffer the same mismatch.

This was a **false rejection by the batch-file audit**, not evidence of a bad database username, malformed TLS configuration or Supabase authentication issue. The live path's direct native executable invocation uses native Windows argv handling, not batch `%1` tokenization. No actual n401 pg_dump attempt occurred. n401 was not rerun to diagnose it: separate offline-only reproduction files copied only its nonsecret argument construction.

## Correction and files

New temporary preparation files:

- `C:\Users\nico\AppData\Local\Temp\earvins-phase6i-n402-native.cmd`
- `C:\Users\nico\AppData\Local\Temp\earvins-phase6i-n402-arguments.mjs`
- `C:\Users\nico\AppData\Local\Temp\test-earvins-phase6i-n402-offline.mjs`

The offline branch invokes existing native Node.exe directly, **not CALL to another batch file**. Node has a Valid OpenJS Foundation signature; the checker is a pure argv validator with no network, database or filesystem-write functionality. It sees the same ten intended argv entries as the native pg_dump invocation, including intact equals-style options. Live mode invokes only the verified pg_dump path; Node is not part of database authentication.

New launcher SHA-256: `9cb8e4952441de641ce6bd327578874f17f624250163718e76946e2b1c619a9d`.

## Preserved safeguards

- Exact Session Pooler host, **5432**, postgres database and full routing username.
- verify-full, existing checked CA, TLS 1.2 minimum; explicit gssencmode=disable ensures GSS encryption cannot replace the intended certificate-verified TLS transport. No plaintext or weaker-TLS fallback.
- Public-schema-only/schema-only/custom archive, strict names, hidden native password prompt, read-only transaction defaults and bounded timeouts.
- Output/logs under `V:\DatabaseBackups\phase6i-native-n402`; TEMP/TMP and nonexistent passfile/service-file paths under `V:\BackupConfig\phase6i-native-n402-temp`. No password value in argv/environment/files. Native CMD console prompt behavior avoids the earlier PowerShell publisher issue.
- Default invocation refuses execution. Live mode requires a distinct invocation after explicit approval and fresh n402 preinspection records; it rejects failure receipts, existing outputs or working directory.
- Atomic directory lock `V:\BackupConfig\phase6i-native-n402.started` is acquired before client invocation, never removed automatically. Failure or interruption consumes that attempt. Only one pg_dump invocation exists, with no retry loop/jump. Unexpected diagnostics stop the run. No archive is marked verified before later offline/postchecks.
- Original scope exclusions unchanged: no application/customer/product/order rows, Auth users/sessions/MFA, credentials/API keys/Vault contents, Storage objects/bytes or unrelated schema definitions. Existing historical data and records untouched.

## Evidence and limits

33 offline checks passed: actual CMD-to-native argv replay; default approval refusal; thirteen unsafe argument mutations rejected, including weaker TLS, wrong username/port/CA/schema, plaintext output path and password value; static single-invocation/lock-order/temp/environment guards; real Windows mkdir first-acquisition/second-denial behavior in a new empty test-owned V: fixture. Only that empty fixture was removed, nonrecursively. An initial test harness combined mkdir/quoted path incorrectly; splitting its CMD command arguments fixed the harness, and final lock checks passed. This was not a live export or retry.

Four existing n401 artifact SHA-256 values were checked before/after and remained identical. n401's failure receipt remains; its absent live marker was not fabricated/reset. No n402 output directory or live marker was created. NTFS and restricted-folder ACLs rechecked locally. This does not substitute for a fresh mount/CA/client/scope check immediately before a separately approved backup. No hosted metadata was refreshed during this offline task.

Ready only to request **one NEW n402 Windows-native metadata-only backup attempt**, with the exact restricted scope, private password entry and encrypted-only output plus bounded read-only pre/post and local integrity checks. Do not use n401 again. Restore and additional exports remain separately gated. No Git operation, deployment, account/role/password change or checkout activation occurred.
