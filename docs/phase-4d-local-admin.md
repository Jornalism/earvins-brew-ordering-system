# Phase 4D — LOCAL staff authorization and functional dashboard

Local implementation, 2026-10-16 (Asia/Manila). No hosted Supabase operations, credential changes, deployment, Git writes, database reset or reference edits.

## Migration 007

`20261016000700_staff_account_state.sql` was applied with `supabase migration up --local` after validating the Docker target and absence of a hosted link. Migrations 001–006 were not edited. Only `private.is_staff()` is replaced; CREATE OR REPLACE preserves its owner and execution ACL. No grants, RLS policies, schema exposure or privileged login permissions were added.

Authorization now requires a verified AAL2 JWT, current active developer/cafe-admin membership, a non-anonymous Auth user, `deleted_at IS NULL` and no active `banned_until` restriction. Current account state is queried in PostgreSQL, not trusted from JWT metadata. `is_developer`, paid cancellation/refund predicates, table/product/option/order RLS, order workflow RPCs and image authorization already depend on this shared function. Their narrower checks remain intact.

The expanded real Supabase suite reuses **existing** MFA access tokens after each ban, soft deletion and role revocation. Both roles are denied product edits/creation, private order reads, payment/status transitions, counter holds, refunds and ordinary Storage upload/replacement. Account state is restored between tests and active access is verified again. This is not merely a test that new logins fail.

## Application architecture

The existing runtime launcher remains:

```powershell
node scripts/start-local-customer-ordering.mjs 3002
```

Open `/admin/products` or `/admin/orders` on that origin. The same private LOCAL opt-in selects the functional dashboard. Normal non-opted-in mock tests retain the original admin providers and pages. Existing logo, fonts, brand colors, cream navigation and card/row CSS are reused.

`src/lib/admin/server.ts` and `/api/admin/[...path]` form a server-only backend-for-frontend. Every request creates its own Supabase SSR client against the fixed loopback API using the local anon key and the staff member's own Auth session. No service-role or database-owner access is used by application requests. The existing guest database login gains no permissions.

Auth routes: `login`, `session`, `enroll`, `verify`, `logout`. Auth access/refresh tokens are never returned to browser JavaScript. Enrollment returns the user's own QR for authenticator setup; this intentionally contains the enrollment secret and must not be logged/shared. There is no signup or account-management interface. Account provisioning/role assignment remains an operator responsibility.

Cookies are HttpOnly, SameSite=Strict, host-only, path `/`, Secure over configured HTTPS, with `__Host-` names on HTTPS. The explicit loopback HTTP development exception is retained. The cookie adapter overrides the SSR SDK's default long cookie age to eight hours; refresh rotates session cookies and renews that idle window. Supabase access-token expiry/refresh and verified `getUser()` checks remain authoritative; cookie age alone is not authorization. Logout revokes the current refresh session and clears its cookies. Stolen access JWTs may retain cryptographic validity until expiry; account/role revocation is enforced on every privileged database request by 007, not by claiming JWT signatures are instantly revoked.

State-changing requests require exact configured Host/Origin and `X-Earvins-Admin: 1`; no cross-origin credentials/CORS permissions are granted. JSON bodies are streamed with bounds/timeouts (32 KiB normally, bounded base64 WebP payload for images). Invalid requests and database errors yield opaque messages. Local ingress/auth-attempt throttles remain process-local, not production-wide rate limiting.

MFA is required for all privileged API operations. A staff-only `cafe_tables` SELECT probes live RLS for privileged sessions without adding a public authorization RPC. It fails closed if all configured tables disappear. Role and MFA checks do not replace RLS: the authenticated staff JWT is used for each subsequent database/Storage operation, including races with revocation. The UI rechecks the session on focus/reconnection and every 30 seconds; requests are denied immediately even before a stale UI disappears.

Supabase reference: [MFA integration guidance](https://supabase.com/docs/guides/auth/auth-mfa). Browser code uses only same-origin admin APIs, not a browser Supabase client with accessible refresh tokens.

## Connected features

- Existing product search, name/description/category/base-price edits, availability, archive/restore and image thumbnails.
- Product save uses an optional `updated_at` precondition to reject stale form edits. Availability/archive actions update only their intended fields.
- Size and sweetness options save individually using their real IDs; removal is deactivation, not deletion. New options are explicitly entered by staff, not fabricated from missing menu evidence. Image and option changes are independent saves; a later failure is reported and current records are refetched, not represented as one atomic multi-resource save.
- Explicit owner-price approval is separate from Save and requires confirmation/reason and the reviewed revision/base price. Base/size edits invalidate approval in the database. Existing order snapshots remain unchanged. The separate restricted LOCAL checkout capability continues accepting the approved local test catalog without approving its placeholder prices.
- Authenticated image replacement overwrites only the fixed existing product object slot. WebP/1 MiB/private bucket/path/role/MFA/deletion policies remain. No signed-upload delegation is used. Original reference files are never changed. Customer reads use the existing no-store local proxy.
- Real active queue, terminal history, Manila date filtering, quantities/options/notes, database totals, status audit history, payment confirmation, ready/completed transitions, unpaid counter holds and reasoned cancellation.
- Paid cancellation/refund controls follow current staff capabilities. Refund recording explicitly documents a manual counter refund; no online refund/payment is processed. The protected database workflow remains authoritative about legal transitions and audit actors.
- Eight actual table records and secure QR identifiers are displayed; database-generated creation, deactivation/reactivation and authorized rotation use existing grants/RPCs. QR download/print are explicitly LOCAL test URLs, with no seating-capacity assumptions or ownership implication.

Developer-only product INSERT remains enforced and covered by real JWT tests. The café interface still has no Add Product or permanent-delete action. A separate developer product-creation UI was not introduced; approved developer catalog provisioning remains the creation path.

## Validation

- 56 real local Supabase checks passed, including seven added account-state checks; all seven migrations and isolated SQL security/price/history/refund tests passed.
- Real admin browser workflow passed at 375, 390, 768, 1024 and 1440px: email/password, MFA enforcement, real price edit/approval/invalidation, customer menu price, real guest order, staff payment→ready→completed, customer status refresh, historical totals, same-byte image replacement, availability/archive/restore, refresh/reconnect, account-state revocation and logout.
- Disposable test accounts are deleted. The test product's original price/placeholder state is restored, test orders/guests removed, images remain byte-identical, and queue counters are not rewound.
- 33 restricted-login checks, 14 local-capability checks, 31 guest HTTP checks, the production price-approval suite and 20 real customer browser cases passed after 007. Existing mock/UI regression: 66 passed, four intentionally skipped redundant full-image sweeps. The real admin flow passed all five viewports again after cookie-lifetime and server-filtered history pagination changes. A final desktop smoke covers the option-draft reset correction.
- Lint, typecheck, production build and credential/build-boundary audit passed. Supabase integration exercises real Auth/Storage/independent PostgreSQL connections; the separately reported PGlite tests remain isolated and do not claim independent connection concurrency.

## Remaining limitations before café/production use

1. No persistent staff account was created. Disposable LOCAL accounts were used and deleted. Choose the real local staff identities and provision their roles securely before manual staff testing; never distribute fixture credentials or bootstrap roles from the browser.
2. This is loopback-only development. The database's existing all-interface port exposure still needs approved hardening before LAN use. Physical phones cannot use `127.0.0.1` links to this PC.
3. Original provisional identity/price/option reviews remain outstanding. Approval in a synthetic test is not approval of the real café price list. Local test products remain unapproved placeholders after cleanup.
4. Queue/history API requests are paginated in 500-row batches, with server-side status and Manila business-date filters. The local UI assembles batches, deduplicates IDs and asks for a narrower date if a view exceeds 50,000 records rather than silently truncating history. For production-scale history, add a staff-controlled incremental pagination interface instead of assembling so many rows in a local view. No older records are deleted.
5. UI polling is not Realtime. Admin session probes are 30 seconds; queue/status refresh is 10 seconds. Production shared ingress protection and deployment authentication/cookie review are still required.
6. Migration 005 blocks future signed-upload issuance, but old delegated upload tokens can bypass caller RLS at redemption. Migration 007 does **not** revoke them. The previously inspected issuer lifetime was 7,200 seconds, not proof of every historical issuer's lifetime. Keep the existing token-inventory/drain limitation from `signed-upload-remediation-results.md`; do not claim immediate universal Storage token revocation.
7. Hosted resources remain unchanged and are not approved for production use by these local tests.

## Changed files

- `supabase/migrations/20261016000700_staff_account_state.sql`
- `scripts/test-local-supabase-integration.mjs`
- `src/lib/admin/server.ts`
- `src/app/api/admin/[...path]/route.ts`
- `src/components/admin/live-admin.tsx`
- `src/app/admin/layout.tsx`
- `src/lib/guest/security.ts` (optional bounded JSON size; guest default unchanged)
- `tests-local/admin-live.admin.ts`
- `playwright.local-admin.config.ts`
- This report.

Generated `.next`, type caches and ignored browser screenshots are validation artifacts, not source or credential changes.

Final local verification: migration 007 recorded once; 108 products, 108 images, eight tables; all 108 prices restored to PHP 1/unapproved/placeholders, all available and unarchived; zero test orders and zero disposable `admin-ui-…` accounts remain. Queue counters were preserved. The final build was restarted on loopback port 3002. Staff pages present the login gate, privileged APIs return 401 without a session, and the public local catalog still returns 108 products.
