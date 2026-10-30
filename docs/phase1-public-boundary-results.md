# Tuesday launch Phase 1 — public customer / protected staff boundary

24 October 2026, Asia/Manila. **PASS LOCAL IMPLEMENTATION; NOT PRODUCTION READY.**
No hosted Auth/PostgreSQL/Cloudflare operation, real identity/MFA operation, database write,
account/role change, migration, product/table import, Git operation or deployment occurred.
Four historical local orders were not accessed or changed. Original backup/Auth evidence was not edited.
a05 AMBIGUOUS; n402 UNRESOLVED; r404 BLOCKED; checkout remains disabled.

## Implementation

Existing `production-private` behavior stays all-private. The Worker entry now selects an explicit
`production-public` preparation envelope only when separately configured in a later approved release.
The active Wrangler template remains `production-private`, `workers_dev=false`, previews disabled,
routes empty and `EARVINS_PUBLIC_CHECKOUT=disabled`. No deployment/binding/Access configuration changed.

Public allowlist: GET/HEAD menu/home/cart, UUID product/order/status pages, curated catalog/images,
owned-order reads, guest-session reads, static client assets, favicon and exact logo. Only existing
same-origin table-validation and guest-session POSTs are admitted; their original route validation
and restricted database functions still apply. `?table=5` is never QR authorization. Real table QR
UUIDs must resolve through the existing database-generated-token validation path.

Staff pages and `/api/admin/**` always enter the original Access signature/issuer/audience/expiry/
subject/email verifier. The actual Admin handler additionally denies public customer contexts before
constructing an Auth client, then retains pinned Developer identity, live role/account checks, AAL2,
staff RLS probe, same-origin/custom-header CSRF and existing RPC/Storage authorization.

Unknown endpoints and local-preview paths fail closed. Encoded separators/double encoding/malformed
paths are rejected. Public server actions are unavailable. Next image optimization is limited to the
exact local logo/known width/quality combination, never arbitrary protected API or remote URLs.
Safe cross-site top-level document navigation supports QR/link entry; cross-site APIs/writes are denied.

Public dispatch strips Access/internal authorization/forwarded-IP/framework rewrite headers and all
staff cookies. Only the existing guest cookie may reach customer routes; it remains subject to route
token/ownership checks. Verified staff identity and customer abuse hash travel only in module-owned
AsyncLocalStorage, never in a client-selectable context header. Concurrent context-isolation tests pass.

## Checkout remains closed

Worker mutation admission for `/api/guest/orders` returns `PRODUCTION_CHECKOUT_DISABLED` before
dispatch/body parsing/Auth/database access. The existing submit handler independently rejects every
production submission. `productionConfig` accepts only checkout disabled and returns literal false.
Neither public runtime selection, an environment checkout flag, a QR token nor an identity header can
activate ordering. Public mode is a customer-browsing/preparation boundary, not order activation.

## Public customer abuse controls

Use only direct Cloudflare edge metadata: required runtime `request.cf` colo/TLS/protocol plus one
validated CF-Connecting-IP. Canonicalize IPv4/IPv6 and HMAC-SHA256 with the existing server-only key;
the raw address is not dispatched to the app, included in responses, saved in reports or used as a log key.
Public DB/session abuse accounting uses this module-owned hash, not Developer subject or forwarded IP.
Hash is an abuse bucket, never proof of customer/order ownership. Native per-IP and coarse class budgets
complement existing database guest/session/IP/table quotas and HttpOnly cookie/CSRF/idempotency controls.
No SQL grant, policy, workflow function, quota or migration was changed.

Missing/malformed metadata, absent bindings, limiter failures and inconsistent origin/Host fail closed.
Known Worker subrequest markers and the cross-zone Worker sentinel are rejected. No Node-origin,
forwarded-header, service-binding or chained-Worker fallback. Pseudo IPv4 and visitor-IP stripping must
be OFF in the separately reviewed deployment; this phase rejects pseudo/alternate-IP headers rather
than guessing their trust. IPv6 privacy-address changes and shared NAT remain limitations of IP abuse
limits; guest/session/database quotas remain mandatory. HMACs are pseudonymous, not anonymous.

Official contracts reviewed (public documentation only):

- https://developers.cloudflare.com/fundamentals/reference/http-headers/
- https://developers.cloudflare.com/workers/runtime-apis/request/

The provider documents that same-zone Worker subrequests can change the IP header and cross-zone
subrequests use a sentinel address. This motivates the strict direct-ingress-only contract. Actual
deployed headers, custom-domain routing, Access policy scope and pseudo-IP settings still require
separately approved hosted acceptance. Fixtures do not establish provider configuration.

Native limiter budgets remain location-local and are not a distributed global connection budget or
a claim of 100-customer capacity. Existing coarse budgets can intentionally return 429 for shared
cafe traffic; measure real approved workload before launch, never automatically raise quotas.

## Validation

| Suite | Result | Scope |
| --- | --- | --- |
| New public boundary | 70 PASS | Real handlers with inert Auth/PG fixtures; public routes, header isolation, identity/role/MFA, QR, CSRF, peer validation and errors |
| New public Worker boundary | 22 PASS | Actual local workerd, signed synthetic Access/JWKS, native rate bindings, zero external traffic |
| Fresh built public application | 19 PASS | Actual vinext app: anonymous pages, protected admin, no-cookie session, malformed QR body, checkout lock and preview/optimizer denials |
| Existing private boundary | 56 PASS | Existing Access/MFA/role/security behavior, synthetic upstream only |
| Fresh built private application | 29 PASS | Actual app + synthetic SSR Auth/role fixtures; AAL1/Owner/revocation/cross-origin denials retained |
| Native rate-limit regressions | 17 PASS | Local native binding/fairness/admission; no hosted resources |
| Production configuration | 52 PASS | Offline configuration/closed-policy tests |
| Connection lifecycle | 7 PASS | Mocked request-owned pools, cleanup/abort/deadline and unexpected grants |
| Lint / nonincremental no-emit typecheck | PASS | Current source |
| Isolated Next.js webpack build | PASS | Fresh stage; no running build overwritten |
| Isolated vinext Workers build | PASS | Current staged source; no deployment |

272 distinct counted checks. Repeated runs of a suite are not added again. No real hosted Auth,
MFA, PostgreSQL, table, catalog or customer order was used. No physical Android/iPhone run is claimed.
Real production RLS/Storage/TLS acceptance remains pending. Existing database policies were preserved,
not newly certified by inert tests.

The initial Node fixture accidentally combined differently cased IP headers; its header construction
was corrected to use Headers.set, leaving strict duplicate-IP rejection intact. Miniflare loopback was
sandbox-blocked, then run with approved local tool access. Its fixed upstream mapping restores URL
AND Host to the synthetic canonical origin, matching the existing private suite; application Host
validation was not relaxed. No real network credential or Auth attempt was retried.

Build stage: `tmp/phase6b-package-YaewME`, created fresh using pinned already-installed adapter
dependencies. No install or remote dependency lookup. Next build warned about workspace-root inference;
vinext retains existing nonfatal sourcemap/dynamic-import/static-route-classification warnings.
Neither warning is proof of production compatibility. Next output and Worker output are different
artifacts; the ordinary `.next` directory and existing running server were not replaced.

Reproduce locally (no hosted operations):

```powershell
node scripts/test-public-boundary.mjs
node scripts/test-public-boundary-workers.mjs tmp/phase6b-package-YaewME
node scripts/test-phase6f-private.mjs tmp/phase6b-package-YaewME
node scripts/test-phase6d-burst.mjs
node scripts/test-phase6b-config.mjs
node --test scripts/test-request-database.mjs
```

## Exact source changes

Added:

- `src/lib/deployment/public-boundary.ts`
- `scripts/test-public-boundary.mjs`
- `scripts/test-public-boundary-workers.mjs`
- `docs/phase1-public-boundary-results.md`

Modified:

- `src/lib/deployment/worker-handler.ts`
- `src/lib/deployment/request-context.ts`
- `src/lib/deployment/production-config.ts`
- `src/lib/guest/security.ts`
- `src/lib/admin/server.ts`
- `deployment/workers/entry.mjs`
- `scripts/test-phase6f-private.mjs` (externalize the new Node builtin in the existing local bundler fixture only)

Generated: fresh ignored build stage and tool caches only. No `.env`, package/lockfile, migration,
Wrangler configuration, existing product/image/table/order, original backup or consumed Auth marker changed.

## Remaining launch blockers and next approval

Real Developer AAL2 recovery remains unfinished. Public TEMP/large-object exception disposition, an
actually tested real-data recovery route, owner price approvals, hosted draft/images/table bootstrap,
fresh HTTPS QRs, server-only secrets, deployed Workers TLS/quotas, real-device E2E and explicit checkout
activation approval are still mandatory. No private-bootstrap exception is extended to public production.
Current canonical-origin contract still permits workers.dev only; a custom-domain change needs separate review.

For future public deployment: scope Cloudflare Access to staff pages/APIs while keeping direct application
verification there; do not globally remove Access or switch the default production-private template now.
No public order can be authorized by this report or the new code.

Next smallest independently approved technical action: finish preparation/validation of the independent
identification receipt-issuance procedure for the already tested Developer recovery package. Do not self-mint
a live receipt or perform sign-in/factor identification under this Phase 1 approval. Any live identification,
removal, enrollment and verification remain separately approved operations with renewed risk acceptance.
In parallel the owner can confirm actual launch prices and choose the protected recovery environment.
