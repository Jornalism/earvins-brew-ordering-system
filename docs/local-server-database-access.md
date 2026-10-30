# Phase 4A.1 — local least-privilege server database access

## Provisioning result

Created LOGIN `earvins_guest_login_local` in the running Docker-local Supabase
PostgreSQL 17 database. No production migration or hosted provisioning was added.
No hosted connection, `.env.local` change, frontend change, Git write, reset or
checkout HTTP implementation occurred.

The operator script guards the exact local Docker container/project, local
Windows-pipe Docker context, published port, existing five migrations and absence
of a hosted link marker. It refuses existing-role/config overwrite in create
mode. Normal application startup/build/migration commands do not invoke it.

## Actual privileges

- LOGIN; NOINHERIT, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOBYPASSRLS,
  NOREPLICATION; connection limit 8.
- Exactly one membership: `earvins_guest_server`, SET true, INHERIT false,
  ADMIN false. Neither login nor scoped role has administrative attributes.
- Explicit CONNECT to `postgres`; no application table, sequence, persistent
  schema CREATE, function-owner or database-owner privileges were granted.
- Scoped role's reachable application functions remain exactly:
  `private.create_guest_session`, `private.place_order`, `private.read_guest_order`.
- Before SET ROLE the login cannot call those private functions. A future
  bounded server pool must use `BEGIN; SET LOCAL ROLE earvins_guest_server; ...;
  COMMIT/ROLLBACK`, release/reset connections reliably, and parameterize values.
- Default search path `pg_catalog`; statement timeout 5s, lock timeout 2s,
  idle-in-transaction timeout 10s. These defaults are operational safeguards,
  not an immutable defense against a compromised SQL client.

The functions retain their existing fixed-search-path SECURITY DEFINER security
boundary, ownership checks, validation, prices, quotas, idempotency and queue
allocation. No RLS bypass attribute/table ownership was assigned to the login.
Administrative Docker access was used only for provisioning/audit/exact fixtures,
never to handle the positive guest workflow requests under test.

## PUBLIC, schemas and default-privilege audit

Current target-database audit finds no protected relation rights for either the
login or scoped role, no assumable third role and no persistent schema CREATE.
Auth/Storage/Vault and role-password catalog reads, privileged staff functions,
maintenance execution, role escalation and app-role self-assignment were denied.
Cafe-admin/developer are application memberships, not PostgreSQL roles to SET;
the login cannot modify `public.user_roles` to obtain either role.

Important residual PostgreSQL defaults were **not hidden or globally revoked**:

- PUBLIC CONNECT includes other local databases (`template1`, `_supabase`,
  `storage_vectors`), and PUBLIC TEMP permits temporary objects. There is no
  PostgreSQL per-role negative ACL overriding a PUBLIC grant. Ordinary catalog
  functions remain usable; “only three functions” means application workflow
  functions reachable in the intended `postgres` database, not every built-in
  function across the cluster.
- Other-database schema audit found no public persistent-schema CREATE or
  publicly reachable SECURITY DEFINER application function; `storage_vectors`
  exposes ordinary pgvector math/type routines through PUBLIC. This is not an
  absolute database connection fence. A separately approved role-specific
  pg_hba/database-isolation plan is needed if that stronger isolation is required.
- Newly created private functions can receive PostgreSQL's default PUBLIC
  EXECUTE unless the creating migration revokes it. Current functions are
  explicitly restricted. Every future migration must explicitly revoke unwanted
  PUBLIC EXECUTE and rerun the whitelist audit. No broad managed-schema/default
  ACL changes were made automatically.
- Existing Docker publishes port 54322 on all interfaces. The stored application
  URL is loopback-only and scripts reject nonlocal environments, but this is not
  a network-level LAN firewall. Restrict Docker bindings/network exposure in a
  separately reviewed hardening step; never expose this development stack online.

No global PUBLIC/schema/default grants, existing RLS policies, pg_hba rules,
Windows security settings or other database accounts were modified.

## Credentials and file protection

Generated 48 random bytes encoded as a 64-character base64url password. Only a
SCRAM-SHA-256 verifier (32768 iterations, fresh random salt), never the plaintext
password, enters role-provisioning SQL. Credential SQL statement/error logging
is suppressed transaction-locally for that operator operation. No credential or
connection string is printed.

The sole application credential file is `.env.guest-db.local` in the project
root, under server-only variable `EARVINS_GUEST_DATABASE_URL`. There are no
NEXT_PUBLIC_ credentials and `.env.local` is untouched. Its Windows ACL is
protected from inheritance and allows only the current Windows user and SYSTEM.
The empty file was ACL-restricted before writing the secret. `git check-ignore`
confirms it is ignored by existing `.env.*` rules and not tracked. This is a
read-only Git check, not a Git write.

This filename is deliberately **not automatically loaded by Next.js**. Phase 4A
must explicitly load it in server-only development tooling or inject its variable
into the server process, validate the loopback URL/identity and never fall back to
the hosted public configuration. No loader, HTTP routes or database driver were
added in this phase. Local PostgreSQL TLS is off; these credentials are for the
trusted local development environment only, not remote/production connections.

## Tests and results

- Successful TCP connection using the actual new LOGIN and stored password.
  An incorrect random password was rejected (SQLSTATE 28P01).
- Testing uses Docker Desktop's published host port through
  `host.docker.internal:54322`, exercising SCRAM rather than the container's
  trusted `127.0.0.1` rule. Future app configuration uses `127.0.0.1:54322` on
  Windows. Two independent sessions had distinct backend PIDs and the expected
  `session_user` identity.
- **33 login integration checks passed, 0 failed:** all three allowed functions,
  authoritative pricing, owner isolation, concurrent idempotent retries and
  protected order SELECT/INSERT/UPDATE/DELETE denials; product creation,
  payment/queue changes, sensitive schemas and privileged role assumptions denied.
- Existing full local integration suite: **46 passed, 0 failed**.
- Existing isolated migration/SQL security suite: all five migrations and its
  guest/security/queued-retry checks passed. This remains supplemental to real
  connection tests, not a substitute for them.
- Script syntax and ESLint checks passed.
- Exact disposable fixture cleanup verified: no test Auth users, products,
  orders, sessions, rate events or images remain. The new login/config intentionally
  remain available; historical queue counters were not reset.

Initial provisioning failed closed during a libpq error-classification check;
the new role was temporarily set NOLOGIN, then audited and resumed after fixing
the harness. ACL verification also uncovered inherited PowerShell 7 module-path
incompatibility in the Windows PowerShell child, not a loose file ACL; child-only
module-path handling was fixed and strict ACL verification now passes. No global
PowerShell settings or credentials were changed to resolve either issue.

## Operator commands and lifecycle

Run from the project root. No command prints credentials:

```powershell
node scripts/provision-local-guest-login.mjs --verify
node scripts/test-local-guest-login.mjs
```

`--create` was used once; it intentionally refuses an existing role or file.
`--resume` audits and re-enables an interrupted provision/rotation with existing
membership; it is not a way to bypass intentional membership revocation.

### Rotation

Stop the future backend first to drain its pool. With explicit operator intent:

```powershell
node scripts/provision-local-guest-login.mjs --rotate
```

The script validates local guards, ACL and permissions, disables new logins,
terminates existing sessions for this exact login, generates a new password and
verifier, updates only that role's verifier and protected config, fsyncs it, then
re-enables and checks actual authentication/privileges. Failures after state
changes leave the login disabled. No backup plaintext credential file is made.
Restart the backend with freshly loaded configuration; rerun verification and
login tests. Treat configuration-write failure as an operator recovery event,
not grounds to bypass ACLs or switch to an administrator connection.

### Revocation

Stop the backend, then with explicit operator intent:

```powershell
node scripts/provision-local-guest-login.mjs --revoke
```

This sets NOLOGIN, terminates existing sessions for the login and revokes its
guest-role membership. NOLOGIN alone does not end an existing session, so session
termination matters. The ignored config remains ACL-protected but unusable;
retain/remove it only through a reviewed recovery/cleanup process. Re-enabling
an intentionally revoked login requires fresh review of membership and secret
rotation, not casual `--resume`.

Rotation/revocation modes were implemented and syntax/lint checked but **not
executed** in this phase; they are explicit lifecycle operations, not routine
application behavior or migration hooks.

## Remaining work before Phase 4A

The missing least-privilege login prerequisite is resolved for local development.
Next implement explicit server-only configuration loading, a bounded PostgreSQL
pool/driver with parameterized queries, secure guest cookies, CSRF/origin checks,
trusted IP/HMAC handling, shared ingress limits and automated HTTP ownership/
idempotency tests. No backend HTTP endpoints exist yet and frontend mocks remain.
PUBLIC/network hardening and old signed-upload-token expiry evidence remain
separate release-readiness concerns; no hosted/production approval is implied.

Files: `scripts/local-guest-db-tools.mjs`,
`scripts/provision-local-guest-login.mjs`, `scripts/test-local-guest-login.mjs`,
this documentation, and the Git-ignored `.env.guest-db.local` secret file.
