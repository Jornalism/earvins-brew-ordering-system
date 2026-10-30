# Phase 3E.1 — local Storage replacement correction

Follow-up investigation: see `signed-upload-security-decision.md`. The installed
redemption endpoint uploads as superuser, so issuance-blocking RLS alone cannot
revoke previously issued tokens. No migration 005 has been applied.

## Result and readiness

Migration `20261015000400_existing_image_replacement.sql` applied successfully
using `npx.cmd --no-install supabase migration up --local`. Migrations 001–003
were not edited. No hosted connection, database reset, frontend/environment
change or Git write occurred.

The original cafe-admin replacement failure is fixed. The expanded final
integration suite reports **45 passed, 1 failed**: the remaining failure is a
newly discovered signed-upload delegation/revocation gap, not the original
AccessDenied failure. Do not treat this as security sign-off for backend work
or hosted validation.

## Precise original cause

Storage API v1.82.1's installed `dist/storage/uploader.js` authorizes upload
requests by exercising `permissionDb.createObject()` or `upsertObject()`, even
when the final request replaces an existing object. Migration 003's permissive
INSERT policy and restrictive INSERT guard both required `is_developer()`.
The cafe admin passed the intended UPDATE policy but failed INSERT/upsert
authorization. Merely adding another permissive policy would not fix the
restrictive guard.

## Migration 004 changes

- Added `private.image_write_staff(text)`, SECURITY DEFINER with an empty fixed
  search path. Execution is granted only to `authenticated`, not PUBLIC, anon,
  service_role or the application server/maintenance roles.
- The helper requires live MFA staff/product-image eligibility and rejects
  banned or soft-deleted Auth users, even with an otherwise unexpired JWT.
- Changed **both** INSERT policies to require that helper plus either developer
  status or an object already existing at that exact bucket/name.
- Changed both UPDATE policies to require the same active-account helper,
  preserving the existing-object WITH CHECK requirement.
- Product creation and metadata-slot creation remain developer-only. Fixed
  product-image paths, private-bucket reads, deletion denials, WebP-only MIME
  restriction and the 1 MiB limit are unchanged.

No staff operation was made to succeed via service-role bypass. The harness
uses local administrative credentials only for disposable Auth provisioning,
role setup/ban tests and cleanup, as before; positive replacement requests use
the real cafe-admin AAL2 JWT.

## Passed integration checks

All original tests pass, including real login/TOTP/JWTs, developer-only product
creation, guest ownership/rate limits and independent-connection queue/race
tests. Added positive and adversarial checks passed for:

- Developer and cafe-admin actual Storage replacement; admin upsert at the
  already-existing fixed image slot.
- Denial of admin initial upload/update/upsert to an empty developer-created
  product image slot.
- Denial of arbitrary paths, copy/move to arbitrary destinations, product/image
  metadata creation, unauthorized upload/replacement and protected deletion.
- Denial with an AAL1 JWT, disabled role, removed role and banned Auth account,
  while retaining the previously issued JWT; unbanning restores intended access.
- Private bucket configuration, size/MIME rejection, read restrictions and
  archived-image denial.
- Helper execution ACL and safe search path; an independent rollback-only broad
  permissive INSERT policy cannot bypass the restrictive arbitrary-path guard.

## Newly discovered blocker: signed uploads outlive role revocation

The new adversarial test obtains a signed upload URL for the existing image
using the MFA cafe-admin account, disables that account's application role,
then attempts replacement via an anonymous client's `uploadToSignedUrl()`.
**The replacement succeeds.** The test fails explicitly with
`SIGNED_UPLOAD_REVOCATION_BYPASS`; the assertion was not weakened or skipped.
No signed URL, token or credential was printed or saved.

The direct authenticated path correctly rechecks role/account status. A signed
upload token instead delegates capability to its holder, and the later signed
upload does not reapply the original staff eligibility in the same way. Newly
allowing the admin INSERT/upsert authorization path also permits issuing these
delegated upload tokens. This violates the intended immediate revocation
property, even though the destination remains the existing product image.

### Proposed follow-up — NOT applied

Prepare a separately reviewed roll-forward migration 005 denying signed-upload
URL issuance through both permissive and restrictive image INSERT guards (and
any associated UPDATE authorization path). The installed server identifies this
operation as `storage.object.sign_upload_url`; the managed helper
`storage.allow_only_operation('object.sign_upload_url')` can distinguish it.
Prefer a verified minimal allowlist of the actual ordinary replacement/upload
operations where practical. Preserve existing-object/product/MFA/account checks.

Block delegated upload-token minting for both cafe admins and developers unless
an explicitly approved, revocation-aware server flow is designed. Extend tests
to both roles and every supported signing route. Do not change credentials or
assume that denying future issuance revokes already-issued tokens: existing
tokens retain their own expiry. Test-only tokens were held in memory and
discarded, and their destination objects/metadata were removed during cleanup.

Migration 004 remains applied **locally only**. No additional policy correction
or credential rotation was applied after discovery; approval is required for
the follow-up before claiming immediate revocation for delegated uploads.

## Other validation and cleanup

- `node --check scripts/test-local-supabase-integration.mjs`: passed.
- ESLint on both changed test scripts: passed.
- Existing PGlite migration/security suite: passed all four migrations and its
  security/queued-retry tests. Its Auth stand-in now includes nullable
  `banned_until`/`deleted_at` columns to match real Auth. PGlite is supplemental;
  the real HTTP/independent-connection tests provide the integration evidence.
- Local migration history contains 001, 002, 003 and 004.
- Independent final metadata check: zero test Auth users, roles, products,
  tables, orders, guest sessions, rate events, image metadata and bucket objects.
- Cleanup used the Storage API for uploaded objects and exact identifiers for
  disposable SQL fixtures. Historical daily counters were retained, not reset.
- Unpaid expiry returned to disabled. Temporary broad test policy/clock changes
  were rollback-only. The optional log-forwarder issue is unchanged.

Before customer-ordering backend implementation, resolve the signed-upload
blocker, review the server-only guest connection/secret management approach and
HTTP cookie/CSRF/abuse controls, and authorize the next implementation phase.
Guest HTTP endpoints, production image byte validation and concurrent real-time
midnight stress tests remain outside the completed checks. Hosted changes still
require explicit separate authorization.
