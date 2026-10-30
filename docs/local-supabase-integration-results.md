# Phase 3E — local Supabase integration results

Historical Phase 3E report. For the applied local migration 004, successful
ordinary image replacement and newly discovered signed-upload revocation
blocker, see `storage-permission-correction-results.md` (Phase 3E.1).

Tested on 2026-10-15 against the disposable local stack only: Supabase CLI
2.121.0, PostgreSQL 17.11 and Storage API v1.82.1. No hosted credentials,
hosted database connections, migration edits, frontend edits or Git writes.

## Result

Final integration run: **36 passed, 1 failed**. The failure is intentionally
retained as a failing assertion rather than hidden as an expected success.
This is not approval to validate or deploy the hosted project.

## Containers

PostgreSQL, Auth, Storage, Kong, Studio, Realtime and Analytics were healthy.
Auth `/auth/v1/health` and Storage `/storage/v1/status` returned HTTP 200 over
loopback after testing. The Data API successfully handled real JWT requests.

The optional `supabase_vector` log-forwarder repeatedly restarts. Its Docker
log source reports connection refused at Docker Desktop's internal address
`192.168.65.254:2375`. This is a Docker-log-source connectivity problem, not
a database migration error. Auth, Storage and database tests proceeded without
it. Do not enable an unauthenticated Docker TCP listener as a workaround.
Recommend separately checking CLI/Docker Desktop integration support or
excluding optional logging services during a future approved local restart.
No container configuration or Windows security settings were changed.

## Real Auth, MFA and Data API

Three disposable accounts were created through the **local** Auth Admin API:
developer, cafe admin and unprivileged. Each logged in with a random password,
received an AAL1 JWT, enrolled TOTP, completed a real challenge/verification,
and received an AAL2 JWT. Passwords, JWTs, OTPs and TOTP secrets stayed in memory.

Verified via real HTTP requests:

- Product creation denied to all accounts at AAL1.
- Developer product creation succeeds at AAL2.
- Cafe-admin and unprivileged creation denied even at AAL2.
- Admin can edit an existing price; unprivileged edits have no effect.
- Admin product deletion and unprivileged role self-promotion denied.
- Forged JWT rejected with HTTP 401; requesting the private API schema rejected
  with HTTP 406.
- Unprivileged users cannot read guest orders or transition their status.

The test role assignments use a local privileged SQL connection. Role checks
themselves use actual Auth-issued JWTs, not fabricated JWT claims.

## Guest ordering: database-level, not end-to-end HTTP

No Next.js guest-session HTTP routes exist yet. Tests call the protected private
database functions as `earvins_guest_server` over Docker-local PostgreSQL
connections; no guest Auth accounts are created. This does **not** validate
cookie issuance, HttpOnly/Secure/SameSite flags, HTTP CSRF/origin checks,
CAPTCHA verification or offline/reconnect behavior.

Validated guest ownership isolation, curated own-order reads, expired-session
rejection, invalid QR rejection, database-calculated pricing, browser RPC denial,
and denial of customer status/queue updates. Unexpected price/total fields are
**rejected**, rather than trusted or silently accepted. Only token hashes are
submitted to the database; generated plaintext guest token buffers are erased.
No plaintext guest tokens are printed or returned by these tested functions.

The 3/minute, 10/hour and two-active-unpaid limits passed. Minute/hour tests use
rollback-only settings overrides to isolate them from unpaid/table/IP limits;
they do not persist looser limits. Concurrent same-key retries create only one
order and one order event and do not consume another new-order allowance.

## Real Storage API

Passed: developer metadata creation, actual WebP upload, authenticated developer
replacement, anonymous-role download of a published image through the private
bucket's policy-controlled download endpoint, denial of the public-bucket URL,
archived-image read denial, denial of new admin object/metadata slots, unauthorized
upload/replacement, admin deletion, invalid declared MIME type and >1 MiB files.

**Failed: cafe-admin replacement of an existing image returns `AccessDenied`.**
The installed Storage uploader's `authorizeUpload()` tests `createObject()` or
`upsertObject()` before committing the upload, including existing-object
replacement. Migration 003 only permits developer INSERT, so an admin's otherwise
permitted UPDATE cannot pass the real API's INSERT/upsert authorization path.
Direct SQL UPDATE tests alone did not reveal this compatibility issue.

### Proposed correction — not applied

Prepare a new reviewed migration adjusting both permissive and restrictive
Storage INSERT policies to allow either:

1. An MFA developer creating a valid product image slot, or
2. MFA staff replacing an object that **already exists**, in the exact fixed
   `products/<product UUID>/main.webp` slot of an existing product/image record.

Keep product INSERT developer-only, image-metadata slot creation developer-only,
fixed-path checks, existing-object UPDATE checks and customer/admin deletion
denials. Test fresh-path creation, rename/copy/upsert and race attempts before
accepting this proposal. Do not simply grant unrestricted INSERT to cafe admins.
No policy, function or migration correction has been applied.

File-type tests check declared MIME enforcement, not malicious file content or
image decoding safety. Production upload handling should also validate image
bytes and encode/normalize safe WebP images.

## Independent PostgreSQL connections

- Eight simultaneous retries with the same guest/idempotency key: one order.
- Eight simultaneous distinct guests: unique date/queue pairs.
- Six distinct tables/IPs/guests: six verified distinct backend PIDs and six
  unique queues, avoiding a shared table lock as the only serialization point.
- Concurrent product price update and checkout: coherent stored price/total.
- Payment wins while expiry skips a locked row: order becomes Preparing.
- Expiry wins and holds its row lock: concurrent payment receives stale-state
  SQLSTATE 40001; order remains Cancelled with no payment confirmation.

Midnight allocation was checked using the real allocator and a deterministic,
rollback-only clock override at 15:59:59 and 16:00:00 UTC (Manila midnight).
Both dates start at 001 and the preceding date is retained. The production
clock function was restored by rollback and checked afterward. This is not a
wall-clock midnight load test across independent sessions; that remains a
separate stress-test limitation.

## Cleanup and safety

All created Auth accounts, application roles, products/categories/options,
tables, orders/items/history/refunds, guest sessions, rate-limit events and image
metadata were removed by exact identifiers. Uploaded bytes were removed through
the **local Storage API**, not by deleting Storage SQL metadata.

The first run exposed a harness cleanup omission for session events with null
guest IDs. The 12 identified events were removed using exact IDs and timestamps;
the harness now tracks its random IP hashes to remove and verify these events.
Final independent counts: zero Auth users, products, orders, guest sessions,
request events, test tables/categories, image metadata and bucket objects.

Unpaid expiry returned to disabled, the queue clock uses `clock_timestamp()` and
replication mode is `origin`. Fixture-history deletion uses session-local replica
mode on a Docker-local privileged test connection only; no application permission
or trigger definition is changed. Allocated queue counters and sequence values
are intentionally not rewound, avoiding reuse of committed test queue numbers.
Managed service audit logs may retain normal traces of disposable test activity;
they are not application accounts or image objects and were not erased.

## Re-running

From the project root, with the local stack already running:

```powershell
node scripts/test-local-supabase-integration.mjs
```

The harness accepts no remote URL, never reads `.env.local`, verifies a local
Windows-pipe Docker context and a loopback API URL, and captures local CLI status
credentials in memory without printing them. It uses existing dependencies and
Docker's `psql`, with one process/connection per concurrent operation. It does not
start/reset the stack, link projects or apply migrations. Current exit code is 1
because the cafe-admin image-replacement assertion genuinely fails.

## Before hosted validation

Obtain approval for the Storage policy correction and regression-test it locally.
Implement/test secure guest HTTP handlers separately when authorized. Complete
concurrent midnight-boundary stress testing and broader abuse/CAPTCHA/HTTP tests.
Investigate the optional log-forwarder separately; it is not blocking core tests.
Hosted validation still requires explicit authorization and hosted-specific
backup/preflight review. No frontend mock-data replacement is implied.
