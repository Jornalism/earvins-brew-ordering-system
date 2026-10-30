# Phase 5T — LOCAL rapid-click, session and error-handling results

21 October 2026, Asia/Manila. Application-level LOCAL changes only. No hosted access, deployment, paid service, credential change, migration/grant change, account creation, catalog import, permanent deletion or Git operation.

## Confirmed causes and before/after evidence

1. **False sign-in fallback:** `LiveAdmin.refresh` previously caught every session-check failure and called `setStaff(null)`. A controlled browser test returned HTTP 503 from `/api/admin/session` after an authenticated fixture loaded: the dashboard disappeared and Staff Sign In appeared. After correction, transient 503/network/429 failures retain the last known dashboard and display the error. Confirmed 401/403 still reject dashboard access. Retaining a rendered dashboard is not authorization: every protected server request continues to validate Auth, active role, MFA and RLS.
2. **React state was not a mutation lock:** three synchronous clicks on one product availability control produced **three** `/api/admin/product` POSTs before the loading-state render. The same test now produces **one** POST; that product's controls are disabled while pending, and unrelated product controls remain enabled. Synchronous admission guards also cover editor save/image/reload, draft creation/recovery, category operations, order actions and table actions.
3. **Generic errors obscured the cause:** the request helper collapsed 429, 503 and network failures into the reported generic message. Structured errors now retain safe status/code/Retry-After information. Transient upstream Auth errors previously became 401 in the server handler; actual-handler tests with isolated SDK doubles now verify 503/429 remain transient errors and do not emit cookie deletion. Unknown upstream fetch failures are 503 rather than a misleading validation rejection.
4. **Thumbnail request amplification:** every product list reload incremented the shared image URL version, invalidating all rendered thumbnail URLs even after a text/availability-only change. Automatic availability refresh no longer changes image URLs. Explicit manual refresh still invalidates images; editor/image saves invalidate the affected product's image version. The browser fixture proves two initial thumbnails remain at two requests after availability refresh. Previously the source invalidated every rendered thumbnail URL; with 24 loaded cards this could add up to 24 image requests per mutation, depending on lazy loading. This is a request-count finding, not a measured production bandwidth saving.

The original user's individual failed request was not captured with its server logs. Therefore 429/503, admission exhaustion or token-refresh reuse cannot be asserted as the specific original incident. The UI races and false sign-in behavior above were directly reproduced. Rate-limit handling was tested with injected statuses; no limit was raised or disabled to pass tests.

## Admin product actions and editing

- Per-product synchronous locks prevent repeated availability/archive/restore submissions. A visible saving notice accompanies pending work. No arbitrary click delay was added.
- Availability and archive/restore now submit `expectedUpdatedAt`. The server requires it and performs the UPDATE with both ID and version predicates: missing versions fail 400, stale versions fail 409. Direct application API requests cannot omit the concurrency guard. Existing atomic save RPCs and database permissions are unchanged.
- On uncertain action failure the catalog is re-read to reconcile displayed state; the mutation is **not** automatically repeated. The error remains visible instead of asserting success from a potentially ambiguous outcome.
- Catalog reads and session reads are single-flight. Cookie-bearing admin helper requests are serialized within the tab, with a 20-second request deadline. This reduces overlapping session refresh and out-of-order response opportunities; it is not a distributed or cross-tab authentication lock.
- Editor save, separate authenticated image replacement and explicit reload share a synchronous editor lock. Failed saves retain entered fields; conflicts explain the need to reload/review. Save feedback only follows the server response. Existing price confirmation and server/database approval safeguards are unchanged.
- Draft save/recovery uses a synchronous lock and the existing request receipt identity. A browser fixture verifies one create request plus one image request for duplicate submission. Real SQL tests verify same-key ID preservation, duplicate identity rejection, protected receipt/image metadata, Developer/MFA permission and private/unavailable/unapproved defaults.
- Category rename/order/create/removal forms have synchronous guards. Existing exact-name and retained-dependency protections remain intact. No existing category was created, renamed or deleted during testing.
- Add Product and Manage Categories are open-only actions; repeated activation cannot toggle away a pending form. Guarded Cancel/Close controls handle closing. Edit buttons cannot remount the currently open editor, preserving its inputs and operation lock until it is closed.

Card actions do not automatically approve prices or publish drafts. Archive remains recoverable; permanent product deletion remains disabled.

## Session and MFA behavior

The browser now distinguishes an unavailable session check from a confirmed authorization rejection. A successful later session check clears its error; network failure does not call logout. All existing cookie attributes and timeouts remain unchanged. Secrets remain server-side and are not copied into browser storage or reports.

Current Auth account status, live role membership and verified AAL2 checks remain on the backend. The real existing Developer session opened protected pages after the final rebuild without a forced sign-out. SQL rollback fixtures verify Owner restrictions, AAL1 denial and banned/deleted/revoked-account denial. No MFA enrollment/reset or account creation was performed.

**Limitation:** an actual multi-tab refresh-token rotation at token expiry was not reproduced using the user's secrets. This phase does not claim it was the cause or that every cross-tab/cross-isolate refresh race is eliminated. Supabase SSR retains its request-specific clients and cookie-update mechanism; no privileged refresh proxy or relaxed Auth settings were introduced. See [Supabase SSR advanced guide](https://supabase.com/docs/guides/auth/server-side/advanced-guide), [session reuse rules](https://supabase.com/docs/guides/auth/sessions) and [retryable Auth errors](https://supabase.com/docs/guides/troubleshooting/auth-error-503-authretryablefetcherror-51b88c). Further genuinely observed rotation failures need sanitized diagnosis, not MFA bypass.

## Customer cart and checkout

- Quantity controls use functional updates, so three same-frame increments produce quantity four, bounded to 1–99.
- Existing ProductForm synchronous Add guard and QR readiness protection remain. Duplicate submit events produce one cart line. Separately returning to a product and intentionally adding again remains a separate line, as before; no merge semantics were invented.
- A provider-level admission ref blocks repeated checkout calls before a queued browser lock can be admitted. The existing cross-tab Web Lock, persisted pending payload and idempotency key remain authoritative for one attempt.
- An uncertain request preserves the cart, exact pending body and key. Refresh followed by an explicit retry reused the same key in the browser test. No fresh-key automatic submission was added. Genuine new cart changes still generate a new draft key.
- Successful checkout atomically stores an opaque last-confirmed order ID with the cleared cart. The empty-cart view can link back to that receipt. This pointer is not proof of ownership; order retrieval still requires the guest session. No private receipt body or credentials are persisted by this addition.
- Customer requests have a 15-second deadline unless the caller already supplies an abort signal. A timed-out checkout can still complete server-side; that is why the pending attempt is retained and retries remain idempotent.

Real restricted-login rollback tests verify authoritative 22oz pricing, same-key order/queue reuse, ownership isolation, malformed/foreign options, client-price rejection, table QR validation, archived/held/unavailable rejection and production unapproved-price denial. All successful test orders and counter changes were rolled back. No committed HTTP test order was created, so no destructive order cleanup was required.

## Tracking, orders and tables

- Guest order reads are single-flight per order ID. Tracking retains its existing visible/online checks, terminal-status stop, bounded backoff and timely Preparing/Ready polling. Wake events now respect the retry deadline even after a blocked response.
- Browser fixtures verify Completed/Cancelled stop polling, receipt refresh re-reads once, and a 30-second Retry-After suppresses repeated focus requests until recovery to Ready for Pickup.
- Admin polling avoids overlapping poll launches and discards old read generations. Order mutations use synchronous admission and retain database expected-status transition RPCs. The browser fixture's repeated Confirm Payment → Mark Ready → Complete Order actions send one mutation per stage, then appear in history.
- Table creation and per-table activation/rotation use guarded controls and reconcile on uncertainty. No automatic retry of QR rotation, cancellation or refunds was added. Existing QR tokens were not rotated/deactivated; all eight remain unchanged.

No online payments, extra statuses, queue generation in the browser, or changes to historical order snapshots were introduced. Actual financial/refund/cancellation writes against existing orders were deliberately not performed. Fixture success is not evidence of a newly executed real-money or complete committed HTTP café transaction.

## Validation results and scope

| Check | Result |
| --- | --- |
| Before-fix browser reproduction | Two intended failures: three POSTs from three clicks; dashboard lost on session 503 |
| Responsive reliability browser matrix | 100 cases, 20 per viewport: 320, 390, 768, 1024, 1440px; sequential, not a load test |
| Final open-only/remount refinement | Three focused 390px editor/category/draft cases passed after the last UI guard change; the unchanged matrix was not counted again |
| Isolated request/error/actual-route tests | 24 passed; zero network calls and zero automatic write retries |
| Existing checkout/database integration | 17 passed; successful orders are rollback-only |
| Migration 013 SQL security | 24 passed, rollback-only |
| Developer draft/Owner/MFA SQL security | 41 passed, rollback-only; no new Auth accounts |
| Connection lifecycle | 6 isolated and 6 real restricted-connection checks passed; no retained application connections |
| Anonymous privacy | 28 passed |
| LOCAL Auth/Storage/service checks | 12 passed |
| Next.js + workerd runtime smoke | 12 passed |
| Existing LOCAL Workers cart/QR browser regression | 2 mobile cases passed; browsing/cart only, no orders |
| Lint / TypeScript / Next.js production build | Passed |
| Final isolated vinext build | Passed; existing nonfatal source-map/static-classification warnings |

The saved final matrix is `docs/phase-5t-browser-results.json`; request tests are `phase-5t-errors.json`. Earlier 65/85-case passes were intermediate evidence, not added to the final matrix count. Browser admin mutations/session failures and guest checkout/tracking responses are intercepted fixtures: they test actual UI logic without bypassing the deployed server or changing database data. Real read-only menu/table browsing and separate SQL tests complement them. Mouse/synchronous activation, keyboard focus/category access and repeated submit behavior were exercised; the matrix uses desktop Edge with viewport overrides, **not real touch hardware or every mobile browser**.

The old checkout script initially failed because its pinned “unavailable” product is now available after staff edits. Its transaction rolled back. The test now selects a currently unavailable product, and its production login uses the Windows loopback TCP port rather than the intentionally blocked `host.docker.internal` path. Neither correction changes the catalog or weakens authentication. Early test harness ESM loading and a locator collision with Next.js's empty internal alert announcer were corrected; they were not application regressions.

### Real authenticated browser inspection

The existing Developer/MFA session was inspected through the in-app browser: product editor opened and focused correctly, then was cancelled without saving; Add Product and category management opened/cancelled without writes; Order Queue loaded, all three original terminal orders appeared in Order History, and all eight QR cards displayed. Product Management was left open. The real customer menu's Iced Coffee/Non-Coffee/Pasta switching retained the user's existing **two-item cart**; no items were added/removed in that real shared browser context. Pasta photographs loaded and no page overflow was observed there.

Mutation/failure stress cases were executed in separate browser fixtures, not against those real products/orders. No real image replacement was performed in this phase; the draft UI test uses an authentic existing derivative but intercepts upload, and SQL tests exercise its authorization. No proof of production Workers CPU, memory, global session synchronization, hosted quotas or actual mobile hardware is claimed.

## Preservation and network

The initial Phase 5S verifier correctly detected intervening staff product edits; those edits were not overwritten or attributed to this task. A fresh Phase 5T baseline was then recorded before database regression tests. Final verification compares 21 protected relation fingerprints, physical Storage hashes, credential hashes and existing volume mounts against that baseline.

- 145 products and 145 image records/files preserved, including every archived product and both QA drafts.
- Three original orders, line/customization/history/refund records and historical queue counters unchanged.
- Eight table records/QR identifiers, accounts, MFA, roles, sections and four identity holds unchanged.
- All 13 migration records unchanged; no migration or grant added.
- All five Supabase published ports remain loopback-only in Docker and Windows; bounded non-loopback probes remain denied.
- Credential files unchanged. No source photos/logos modified and no uploaded files or permanent test data remain to clean up.

Evidence: `phase-5t-preservation-before.json`, `phase-5t-preservation-after.json`; private baseline under ignored `tmp/phase5t-preservation-baseline.json`. No baseline was rewritten to hide a mismatch. Existing Phase 5R/5P/5J/5S evidence files were refreshed by their applicable checkers.

## Exact changed files

Application modifications:

- `src/components/admin/live-admin.tsx`
- `src/components/admin/atomic-product-editor.tsx`
- `src/components/admin/create-product-draft.tsx`
- `src/components/admin/section-manager.tsx`
- `src/lib/admin/server.ts`
- `src/components/ui.tsx`
- `src/components/order-provider.tsx`
- `src/components/order-view.tsx`
- `src/lib/live-customer.ts`
- `src/app/cart/page.tsx`

New reusable application utilities:

- `src/lib/admin/client-request.ts`
- `src/lib/admin/upstream-error.ts`
- `src/lib/use-action-guard.ts`

Tests/tooling:

- Modified `scripts/test-installed-menu-checkout.mjs`
- Added `scripts/test-phase5t-errors.mjs`
- Added `scripts/phase5t-preservation.mjs`
- Added `playwright.reliability.config.ts`
- Added `tests-reliability/admin.spec.ts`
- Added `tests-reliability/customer.spec.ts`
- Added `tests-reliability/tracking.spec.ts`
- Added this report, `docs/phase-5t-browser-results.json`, `docs/phase-5t-errors.json` and the before/after preservation JSON files.

Disposable Workers source copies/build output were refreshed in the established Temp experiment; no credentials were copied. No dependency, reference asset, stylesheet, 16-section navigation design or Supabase configuration file was changed. The main site runs at <http://127.0.0.1:3002/menu> and <http://127.0.0.1:3002/admin/products>.

## Remaining limitations before deployment

The reproduced repeated-click and false-sign-in defects are fixed and regression-tested locally. This is not a blanket production-readiness certification. Still requiring separately scoped validation: real cross-tab Auth token-expiry/rotation, genuine second-role human login, a reviewed disposable committed HTTP order/cleanup rehearsal if desired, real touch devices, hosted least-privilege configuration, distributed request protection and Workers Free CPU/memory/Images behavior. No public ordering or deployment is enabled by these local results. No security limit was increased, and no uncertain non-idempotent mutation is automatically retried.
