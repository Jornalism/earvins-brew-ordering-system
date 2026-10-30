# Signed-upload revocation: local investigation and stop decision

Historical stop decision. Phase 3E.2 subsequently authorized and applied a
future-issuance-only local migration 005. See `signed-upload-remediation-results.md`
for measured expiry evidence, successful tests and the remaining historical-token
readiness limitation. Previously issued tokens were not immediately revoked.

Date: 2026-10-15. Scope: running LOCAL Supabase only. No hosted credentials,
project connections, schema changes, credential changes or frontend changes.

## Decision

**No migration 005 was created or applied.** RLS can distinguish and deny
future signed-upload delegation, but it cannot revoke already-issued upload
tokens in the installed Storage implementation. A migration claiming to fix
both would be ineffective. Work stopped at the requested architecture gate.
Local migration history remains 001, 002, 003 and 004.

## Evidence from the installed Storage API

The installed Storage API v1.82.1 contains these code paths:

1. `dist/http/routes/object/getSignedUploadURL.js` marks generation as
   `storage.object.sign_upload_url` and calls `signUploadObjectUrl()`.
2. `dist/storage/object.js`, `signUploadObjectUrl()`, checks
   `uploader.canUpload()` under the requesting identity, then signs a token
   containing owner, destination URL, upsert flag, upload scope and expiry.
3. `dist/http/routes/object/uploadSignedObject.js` handles the later PUT as
   `storage.object.upload_signed`. It calls `verifyObjectSignature()` to check
   the signature, scope, object path and expiry.
4. It then explicitly calls
   `request.storage.asSuperUser().from(bucketName).uploadFromRequest(...)`.
   The original staff role/MFA/account state is not re-authorized there.

The database's `storage.allow_only_operation()` and `allow_any_operation()` can
distinguish generation from ordinary `object.upload` and `object.upload_update`.
Therefore denying **issuance** through operation-specific restrictive RLS is
technically feasible. This does not make RLS apply to a later superuser upload.
An additional RLS deny on `object.upload_signed` would not close that bypass.

Do not assume a generic documented token lifetime matches this installed
version/configuration. Any expiry/drain procedure must verify the effective
local/hosted signing configuration and maximum expiry of issued tokens.

## Reproduction using real local APIs

The existing integration harness was rerun without changing any policy:

1. Log in as a disposable cafe admin and complete real TOTP MFA.
2. Obtain a signed upload URL for the existing permitted product image.
3. Commit `user_roles.is_active=false` for that account.
4. Use an anonymous client and the previously issued token to replace the image.
5. The replacement succeeds; the test deliberately fails with
   `SIGNED_UPLOAD_REVOCATION_BYPASS`.

No token, password, signing key or full signed URL was logged or saved. Direct
JWT uploads after role disabling/removal or an Auth account ban are correctly
denied; the failure is specifically delegated bearer-token reuse.

## Validation results

Full real local integration suite: **45 passed, 1 failed**. The single failure
is the signed-upload reuse test above. Ordinary cafe-admin/developer replacement,
MFA requirements, disabled/revoked/banned direct requests, developer-only product
creation, arbitrary-path/empty-slot denials, unauthorized upload/deletion, private
reads, WebP MIME and 1 MiB limits all passed. Guest database security and
independent-connection concurrency checks also passed as before.

Existing isolated SQL/PGlite security tests passed all four migrations and the
security/queued-idempotency suite. They do not model the HTTP signed-token
redemption path and cannot establish its safety.

Independent cleanup checks found zero disposable Auth users, roles, products,
orders, guest sessions, rate-limit events, image metadata or bucket objects.
Uploaded objects were cleaned through the local Storage API. Queue counters
were not reset. Managed Auth/service audit logs were not erased.

## Proposed safe architecture and rollout — approval required

### Future delegation

Prepare a reviewed migration 005 that retains all current product/path/account
restrictions and limits authenticated image writes to a verified allowlist of
ordinary upload/replacement operations. Block upload signing for both staff
and developers through restrictive policies; include resumable/TUS/S3 signing
or alternate delegation routes in the review. Do not rely on a hidden button
or only the Next.js application refusing to call the signing API.

Verify generation denial for every relevant role, positive ordinary replacement,
and no new arbitrary-path/product/metadata creation rights. This is explicitly
**future-issuance prevention**, not existing-token revocation.

### Outstanding previously issued tokens

Before declaring immediate revocation safe, choose one reviewed strategy:

- After blocking all new issuance, wait through the verified maximum lifetime
  of previously issued tokens, then prove recorded test tokens are expired and
  cannot upload. This has a known interim exposure window and is not immediate
  invalidation. Do not claim otherwise.
- If immediate invalidation is required, enforce it at the actual Storage
  service/origin or a non-bypassable gateway: disable signed-upload redemption,
  or change redemption to recheck live ownership/MFA/role/account status. A
  proxy on the Next.js route alone is insufficient while clients can call the
  underlying Supabase signed-upload endpoint directly. Hosted Supabase may not
  offer the required route-level control; confirm feasibility before committing
  to that design.

Signing-key rotation could invalidate tokens but affects other consumers and
credentials; it is explicitly outside this authorization and was not attempted.

### Normal application uploads

Use an authenticated server-mediated replacement endpoint, not delegated upload
URLs. Validate identity, MFA, current role/account status, existing product/path,
size and actual image content for each request, then use the normal authenticated
Storage replacement operation with the user's JWT so RLS remains a second
enforcement layer. Do not expose service-role keys or use unrestricted privileged
uploads as a shortcut. Review in-flight request semantics separately: account
revocation cannot retroactively cancel a write already authorized/committed.

Retain private reads, existing-object-only staff replacement, developer-only
creation, deletion denial and file restrictions. Do not implement this endpoint
or replace frontend mock data until the next backend phase is approved.

## Next approval needed

Approve an issuance-blocking migration together with an explicit existing-token
expiry/drain plan, or approve investigation of service-level redemption control
if immediate invalidation is mandatory. Until then, the signed-upload risk
remains and no hosted validation or customer-ordering backend implementation
should be treated as authorized by this investigation.
