# Phase 3E.2 — future signed-upload issuance blocked locally

## Scope and result

Migration `20261015000500_block_product_image_upload_delegation.sql` was applied
successfully to LOCAL Supabase only through `migration up --local`. No remote
connections, credential changes, frontend changes, database resets or Git writes.
Migrations 001–004 were not edited. This is **future-issuance remediation**, not
immediate revocation of already-issued capabilities or approval for production.

## Token validation and lifetime evidence

Installed Storage API v1.82.1:

- `dist/config.js` reads `UPLOAD_SIGNED_URL_EXPIRATION_TIME`, falling back to
  `SIGNED_UPLOAD_URL_EXPIRATION_TIME`, otherwise a code default of 60 seconds.
- In the running local container the primary variable is unset and the legacy
  variable is **7200**. This is an expiry duration, not a credential. The inspected
  container started at `2026-10-15T14:52:44.669834822Z`.
- `getSignedUploadURL.js` supplies this server configuration value to
  `signUploadObjectUrl()`. The route accepts no client-selected expiry field.
- A real cafe-admin token issued immediately before applying 005 had
  **`exp - iat = 7200` seconds**, matching the active configuration. Only expiry
  metadata was recorded; the token and full URL stayed in memory.
- That witness expires at **2026-10-15 16:55:46 UTC**.

The maximum lifetime established for issuance through the inspected, unchanged
server configuration is two hours. This does **not** establish an unconditional
historical maximum across other configurations, earlier service instances,
privileged/manual signing or an uninspected hosted project. There is no reviewed
historical configuration/issuance inventory proving all earlier tokens had a
lifetime of at most 7200 seconds. Unknown historical tokens therefore remain a
readiness risk; an arbitrary universal waiting period cannot be certified.

## Migration 005

Adds two **restrictive** RLS policies on `storage.objects`, scoped to authenticated
writes to `earvins-product-images`:

- INSERT WITH CHECK allows only operations `object.upload` and
  `object.upload_update`.
- UPDATE USING / WITH CHECK uses the same allowlist.

The managed `storage.allow_any_operation(text[])` normalizes the server-supplied
`storage.` prefix. Missing/unknown operations fail closed. A migration preflight
aborts if that managed helper is missing. Signed-upload issuance
(`object.sign_upload_url`), copy/move, TUS/S3 and other write operations are not
allowlisted. This intentionally supports only the tested ordinary REST upload
and replacement paths; future Storage upgrades/features require regression tests.

These guards intersect with existing permissive and restrictive policies: they
do not independently grant INSERT or UPDATE. Existing product/path/MFA/account
checks, developer-only creation, staff existing-object-only replacement, deletion
denials, private bucket/read policies, WebP MIME and 1 MiB limits are unchanged.
Other buckets are unaffected. Privileged Storage/service-role operations inherently
bypass caller RLS; no service key may be exposed or used to mint browser upload
capabilities in the approved application design.

## Cutover and waiting period

The local migration completed and issuance denial was checked at a conservative
post-commit cutoff of **2026-10-15 14:55:47.100 UTC**.

If every older issuer used a maximum two-hour lifetime, the conditional drain
deadline, allowing an additional five-minute clock/operational margin, is:

**2026-10-15 17:00:47.100 UTC / 2026-10-16 01:00:47.100 Asia/Manila.**

The safety margin is an operational buffer, not proof of historical expiry or
unbounded clock accuracy. This deadline assumes no privileged issuer continues
creating capabilities and no earlier token had a longer lifetime. Verify those
assumptions and clock health before relying on it. A new environment must measure
its own configuration and record its own post-issuance-block cutoff; do not reuse
this local deadline for hosted Supabase.

**No wait-to-expiry claim is made:** this run did not wait two hours. The actual
pre-migration token was successfully used *after* migration 005 and after role
deactivation. That expected witness proves why a waiting period is required.
The token was then discarded and all destination objects/metadata removed.
Object deletion is not being represented as token revocation.

Because the historical maximum is not fully auditable from current configuration,
production use is **not approved**. Stop before hosted validation/backend rollout
until an existing-token expiry inventory or a non-bypassable service-level
invalidation plan has been reviewed. Credentials were not rotated.

## Tests

Full real local integration suite: **46 passed, 0 failed**. This suite now tests
future issuance denial explicitly; it does not relabel old-token revocation as
passing. That older-token limitation has its own one-time cutover witness.

- New signed-upload URL requests denied for developer, cafe-admin,
  unprivileged and anonymous clients, with both upsert settings.
- Ordinary developer initial upload/replacement and cafe-admin MFA
  replacement/upsert succeed only at permitted slots.
- AAL1, disabled/removed staff roles and banned accounts cannot replace through
  ordinary authenticated requests, including use of an existing signed-in JWT.
- Product creation remains developer-only; arbitrary destinations, empty slots,
  unauthorized upload/replacement/deletion, invalid declared MIME and oversized
  files remain denied; private/published/archived reads remain as designed.
- Guest database ownership/limits and real independent-backend concurrency
  checks passed unchanged; guest HTTP endpoints remain unimplemented.

Additional validation:

- `test-local-upload-token-cutover.mjs --apply-local-005`: passed. It verifies
  the pre-005 token TTL, applies only the pending 005 migration, verifies future
  denial/ordinary success, and records the still-valid old-token limitation.
  The script intentionally refuses to rerun its cutover against a database
  already at 005; it never downgrades or resets the database.
- Real local PostgreSQL rollback-only SQL security suite: passed. Its expected
  Storage SQL DELETE was adapted in memory to the managed Storage deletion
  guard, as in earlier phases.
- SQL tests now simulate server operation context and verify restrictive signing
  and missing-operation denials even with a broad permissive test policy.
- SQL fixture queue assertions are relative to retained counter state rather
  than assuming queue 001 is unused. No historical counter is reset.
- Isolated PGlite suite: all five migrations/security tests passed. Its managed
  operation-helper stand-in is supplemental, not evidence of real HTTP safety.
- Syntax check and ESLint on the three test scripts: passed.

## Cleanup and changes

Independent metadata checks: zero disposable Auth users/roles, products/orders,
guest sessions/rate events, product-image metadata and bucket objects. Cutover
and integration fixtures were removed through exact IDs and the Storage API.
Daily counters remain intact. Temporary SQL/clock changes rolled back and unpaid
expiry remains disabled. Managed service audit traces were not erased.

Files added/updated:

- `supabase/migrations/20261015000500_block_product_image_upload_delegation.sql`
- `scripts/test-local-upload-token-cutover.mjs`
- `scripts/test-local-supabase-integration.mjs`
- `scripts/validate-database-schema.mjs`
- `supabase/tests/schema_security.sql`
- This report and the prior decision report's cross-reference.

Next step: review the historical-token risk and approve a bounded expiry/drain
verification or service-level alternative. Do not infer authorization to deploy,
modify hosted resources, implement guest HTTP handlers or change frontend data.
