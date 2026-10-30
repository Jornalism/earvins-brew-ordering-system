# Phase 6F — Private access and built-auth verification

21 October 2026. **LOCAL implementation and targeted security validation: PASS.** The outstanding built-auth failure is resolved. This is not hosted authentication/TLS certification or permission to deploy. No Phase 6G work was started.

## Exact 403 diagnosis and correction

The failing assertion in `scripts/test-phase6f-private.mjs` sent a signed Access request to **GET `/api/admin/session`**, without a Supabase staff-session cookie. It expected **401 LOGIN_REQUIRED**, not authenticated success.

The request entered `adminRoute`, but its metadata guard in `src/lib/admin/server.ts` rejected it before constructing/calling Supabase Auth: `req.headers.get('host') !== cfg.host`. Sanitized, in-memory diagnostics confirmed Host present/mismatched, URL origin matched, no cross-site metadata and no Origin header. No tokens/cookies/credentials were printed.

Installed Miniflare's `DispatchFetchDispatcher` sends the request through a loopback HTTP transport and supplies `MF-Original-URL`. Its `getUserRequest` restores that URL but rewrites Host only for its configured upstream/trusted proxy path. Thus adding Host in `dispatchFetch` options was insufficient in this harness. This was **correct rejection of inconsistent request metadata**, not rate limiting, failed MFA, lost cookies or a demonstrated Developer-login regression.

**Smallest correction: test only.** Configure the built Miniflare fixture's existing `upstream` option to the fixed synthetic canonical origin. This aligns URL and Host without making an upstream network connection; all outbound fetches remain intercepted. No application source, host validation, CSRF, private-access policy, RLS, rate limit, TLS or MFA check was relaxed. Temporary diagnostic instrumentation was removed; deployed modules are tested unmodified.

After correction, the no-staff-cookie request correctly returns 401 LOGIN_REQUIRED. A separate valid synthetic Developer/AAL2 session returns 200 through the actual built application and real Supabase SSR SDK, using in-memory Auth/REST response fixtures. The Node handler fixture also passes. The user's real Next.js login/session and persistent database were not accessed; there is no evidence this test-only failure affected that real account.

## Targeted results

| Check | Result |
|---|---|
| Private-access/server fixture suite, including actual local workerd | **56 passed** |
| Actual freshly rebuilt vinext application in local workerd | **29 passed** |
| Existing native admission/boundary/fairness suite | **17 passed** |
| Offline production configuration regressions | **52 passed** |
| Lint / TypeScript | **Passed** |
| Isolated Workers build | **Passed**; existing sourcemap/dynamic-import/route-classification warnings |
| Current source-to-package hashes | **83 matched** |

Built checks include signed customer/admin HTML, anonymous rejection (including assets/RSC-related fixture coverage), valid Developer session cookie forwarding, Owner/Admin denial, invalid/expired Access assertions, invalid staff session, role revocation, AAL1 privileged-operation rejection, missing native binding/configuration rejection, and proper cross-origin/custom-header CSRF denial. A valid-origin/MFA-authorized POST to an intentionally nonexistent action reaches the handler's 404, without performing a mutation.

A simulated authorization-service outage returns 503 without Set-Cookie/session deletion; the same valid session succeeds afterward. Built runs made **12 synthetic Auth reads and 10 synthetic role reads**, with zero unrecognized outbound requests, hosted calls, real database connections or writes. These fixtures do not create Auth accounts, verify real hosted signatures, enroll MFA or prove hosted RLS. Applicable prior disposable SQL/MFA/security evidence is reused, not mislabeled as a new live test.

Native rate-limiter tests use a tiny real local workerd quota; denial gives 429/Retry-After without cookie deletion. They are bounded functional checks, not a load test. Production checkout remains rejected before dispatch, including normalized/encoded paths, and inside the submission handler before database access. Existing production price-approval SQL was not changed or applied; no PHP 1 capability was enabled.

## Preserved Phase 6F work and hosted findings

Existing local production wiring remains: signature/issuer/audience/expiry/subject/email-validated Cloudflare Access identity; request-owned server context rather than trusted caller headers; private/no-store responses; production catalog/QR/Storage mapping; secure staff cookies; pinned Developer identity plus live staff/MFA authorization; and restricted TLS database configuration. Production checkout is still code-locked.

Reused earlier Phase 6F READ-ONLY hosted findings (not rechecked in this continuation): ACTIVE_HEALTHY, Singapore/ap-southeast-1, PostgreSQL 17.11; no application tables/Earvin's roles, policies, buckets or migration versions returned; Storage operation helper and Asia/Manila available; TOTP enrollment/verification enabled; signup open; Auth site still local with no redirect allowlist entries; database SSL enforcement false; transaction pooler advertised at port 6543 with SCRAM; zero listed backups and PITR false. Free-plan/account entitlements and actual restricted-login TLS connectivity remain unverified. None of those settings was changed.

## Changed files and remaining approvals

This continuation changed **`scripts/test-phase6f-private.mjs`** and added **this report**. Earlier passing Phase 6F application/configuration changes were preserved. The existing ignored isolated package `tmp/phase6b-package-f1sMak` was rebuilt; no dependencies were installed or deployed. No large browser/load/database suite was repeated.

No LOCAL or hosted database was accessed in this continuation. All products/images, archives/QA drafts, three historical orders, eight QR tables, accounts/MFA and queue counters were left untouched. No new full fingerprint comparison is claimed: Phase 6D's original broad baseline was invalid; its corrected final hashes do not reconstruct that missing baseline. Prior independent historical-order evidence remains separate.

Remaining blockers are external verification/approvals, not the 403:

- **A — migrations:** reviewed hosted backup/restore plan and durable migration history; apply only separately approved missing 001–013 with corrected unapplied 011. Do not push the original folder blindly.
- **B — permissions/data/Auth:** separate approval for 014, least-privilege hosted login, secure Auth setup and allowlisted catalog/image/table initialization. No local accounts/passwords, QA drafts/test orders, local QR identifiers or unapproved selling-price publication may transfer automatically. Actual hosted custom-role/TLS, RLS, MFA, Storage and transaction tests remain necessary after approved provisioning.
- **C — Cloudflare:** actual free entitlement confirmation, approved Access application/policy for the exact Developer identity, 15-minute application sessions, exact issuer/audience/subject and hosted Developer UUID, bindings/secrets and private HTTPS origin. No infrastructure was created. Access assertion revocation is bounded by token expiry; database privileged actions independently recheck live staff state/MFA. Private preview is not public checkout authorization.
- No private deployment, public checkout activation, paid feature, hosted write or subsequent phase is authorized by these passing local tests. Stop here and wait for approval.
