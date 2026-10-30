# Demo A retired — full-site preparation through Tuesday, October 27, 2026

## Result

Demo A is no longer in the active source, scripts or workflow. Its 10 source/report files, generated pointer and two generated releases were moved recoverably outside the repository to:

`C:\Users\nico\Documents\Earvins-Brew-Demo-A-Archive-20261021`

All 48 preserved files match the archive's original size/SHA-256 manifest. No permanent file deletion, Git reset/checkout/commit/push/config write, production change, hosted Supabase operation or deployment occurred. Phase 6I stays paused; r404 BLOCKED and n402 UNRESOLVED. No backup artifact was accessed or modified in this task.

## Exact active paths removed (moved, not destroyed)

1. demo-a/app.tsx
2. demo-a/model.ts
3. demo-a/style.css
4. demo-a/worker.mjs
5. demo-a/wrangler.json
6. scripts/build-demo-a.mjs
7. scripts/serve-demo-a.mjs
8. scripts/test-demo-a.mjs
9. scripts/check-demo-a-release.mjs
10. docs/demo-a-preparation.md
11. tmp/demo-a-latest.json (generated pointer)
12. tmp/demo-a-release-S80jKp (generated intermediate release files)
13. tmp/demo-a-release-uJZONn (generated tested release files)

The final generated-directory move reported a Windows lock after moving its files. Inspection confirmed ALL 48 manifest files were already at the archive, with zero remaining source files. The known demo preview session was interrupted, and no unrecognized process was terminated. An inert empty generated-directory shell may remain under ignored tmp; it is not a running demo or source/configuration. Nothing was deleted to work around the lock.

New documents: this report and the archive's README. New preservation/test metadata lives only in the outside archive. Normal generated type/build caches were refreshed by validation; no application, package, lockfile, production configuration or existing source change was reverted or hand-edited.

## Uncommitted-work protection

Read-only Git status showed substantial unrelated modified/untracked full-site, Supabase, migration, security and admin work. All 10 Demo A source/report files were untracked. Status inspection required the permitted filesystem context and explicit per-command worktree settings; --no-optional-locks prevented optional index refresh writes, and -c core.bare=false was command-local only. Repository configuration was not repaired or changed.

Before moving, recorded hashes of 416 preexisting source/config/script/report files outside Demo A. They matched immediately afterward; recheck after validation is required and recorded in the completion receipt. Demo A had never been imported by the main app or added to package scripts. Therefore restoring customer behavior required removing the separate demo, not reverting the original application to old Git content.

## Verification

- npm run lint: PASS, no warnings/errors.
- npm run typecheck: PASS.
- npm run build with EARVINS_GUEST_TEST_DIST=1: PASS, preserving the normal .next local build.
- Cache/performance and request-owned connection lifecycle fixtures: 15 PASS, including abort/deadline/admission cleanup.
- Production policy/config fixtures: 52 PASS, checkout disabled.
- Native rate-limit/ingress fixtures: 17 PASS, no checkout writes.
- Private-access/MFA/checkout-lock fixtures: 56 PASS in local workerd. Actual hosted Auth and DB RLS were not retested; built-auth portion not repeated.
- Total focused checks above: **140 PASS**.
- Original full-site read-only browser smoke: PASS at 390, 768 and 1440 px, no overflow/JavaScript errors. Loaded 112 visible local products and 16 menu sections; product size selectors and special-instructions field rendered, cart page opened and staff sign-in rendered. No Demo A banner.
- Local GET /menu, /cart, /admin/products: 200. Anonymous GET /api/admin/session: 401, as intended. A public login shell is not authorization to product-management data.
- No test order, payment, image/product mutation, new account, private staff login or MFA reset was performed. Full authenticated cafe-flow evidence is reused from prior work, not falsely claimed as a fresh E2E test.

Full site: `http://127.0.0.1:3002/menu`; admin: `http://127.0.0.1:3002/admin/products`. The existing full-site server was preserved rather than restarted or reconfigured. Real QR table identification still requires an existing local table QR; the demo's predictable table labels were not transferred into the real system. Credentials remain private.

## Prioritized roadmap — full website, not another demo

**P0 — Wednesday October 21: stabilize the known working local system.** This task retires Demo A and rechecks the original site. Keep the full-site server/configuration and existing data. Verify the owner's current staff login/MFA privately and record remaining functional defects. Do not reset MFA or create accounts merely to test. Keep a local full-site presentation fallback; it is not a second fake ordering implementation.

**P1 — Thursday October 22: presentation acceptance checklist and exact scope decision.** Manually verify one controlled customer-to-admin order, QR table identification, options/totals, payment confirmation, ready/pickup/completion, price editing and historical-price preservation. Any new disposable LOCAL order or controlled mutation needs its own agreed test scope; preserve the three historical orders. Confirm original photos, 16 sections and held/archived products. Obtain owner confirmation of selling prices/options; do not treat development/PDF prices as approved. Decide whether Tuesday needs a private hosted full site or a reliable local full-feature presentation. No security shortcuts are implied by the deadline.

**P2 — Friday October 23: production prerequisites, parallel preparation only.** Review the existing 001–013 production manifest/corrected 011 and separate proposed 014, least-privilege hosted login, verified TLS/pooler path, Auth/MFA/Storage/catalog/table permissions and account-private deployment configuration. Reuse passing tests. The backup/recovery prerequisite is still blocked; Phase 6I remains paused until the user separately chooses/approves its next safe path. Do not automatically restart restore work. Without an approved recovery route, hosted migrations are NO-GO. Existing reports are historical evidence, not fresh hosted verification.

**P3 — Saturday October 24: hosted baseline/provisioning ONLY if separately approved prerequisites pass.** Separate approvals for read-only preflight/recovery assurance, exact baseline migration execution, 014/permissions/restricted login, hosted Developer provisioning and allowlisted catalog/images/eight hosted tables. Do not copy local passwords, accounts, QR identifiers, QA drafts, orders or queue counters. Do not publish unapproved prices. If prerequisites are unresolved, continue local hardening/presentation rehearsal instead; do not compress safety gates into one blanket permission.

**P4 — Sunday October 25: private full-site Cloudflare deployment ONLY after separate approval.** Use the existing production package/private-access design, not the archived Demo A Worker. Confirm Free entitlements, exact account/origin, secret bindings, deployed-host QR design, Access/Developer/MFA boundaries, distributed request limits and public checkout lock. A private deployment can preview the full application but does not automatically permit hosted order creation; the production code currently locks checkout. Any controlled hosted order-test capability needs a separate reviewed proposal, not reuse of the local PHP 1 bypass or silent activation.

**P5 — Monday October 26: freeze and rehearse.** Bounded real Android/iPhone HTTPS checks if a hosted site has passed the prior gates; otherwise rehearse the existing full local system on the presentation computer. Confirm login/MFA, exact URLs, table QRs and network/power readiness. Keep a user-approved nonsecret screen recording/screenshots as contingency if desired. Avoid last-minute migrations, large load tests, catalog replacement or credentials changes. Local 127.0.0.1 QR URLs are not remotely reachable from phones; do not weaken loopback security for convenience without review.

**Tuesday October 27: present the approved stable scope.** No unreviewed launch changes. Explain pay/collect-at-counter workflow and which backend is actually running. Public production checkout remains disabled unless owner-approved prices, hosted security/end-to-end checks and explicit activation approval all exist. A presentation deadline is not launch approval.

## Current deployment blockers / next action

Local full website is operational; online production readiness is NOT claimed. Still required: an approved recovery path (paused), hosted baseline/014 and least-privilege provisioning approvals, hosted TLS/Auth/MFA/RLS/Storage tests, confirmed catalog/prices/publication, hosted QR identifiers/domain, Cloudflare account/private-access/secrets approvals and bounded real-device tests. No bypass of any blocker is authorized.

Next user decision: confirm the Tuesday presentation target and authorize only the next bounded full-site acceptance test/preparation stage. Demo A is retired; its archived deployment instructions are historical, not permission to publish it.
