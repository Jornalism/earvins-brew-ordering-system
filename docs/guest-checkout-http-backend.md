# Local guest-checkout HTTP backend

Phase 4A.2 implements an opt-in, loopback-only backend. Customer/admin pages and their mock storage remain unchanged. No hosted database connection, migration, new grant, authentication account, or credential-file change is required or performed.

## Launch and API contract

From the project root, run `node scripts/start-local-guest-backend.mjs 3000` (choose an unused port). Use **http://127.0.0.1:3000**, not a different host alias. Stop an existing development server yourself if it owns that port. Normal `npm run dev` does not enable these APIs: missing scoped configuration returns 503.

The operator launcher validates the local Docker stack, migration versions, existing login grants and private file ACL, then injects `.env.guest-db.local` into the child server's environment. It does not rewrite that file or `.env.local`. Docker operator access is used for preflight/test audits only, never for application requests.

| Route | Behavior |
| --- | --- |
| POST `/api/guest/session` | JSON `{}`; establishes a session if there is no cookie; returns a CSRF token and initial expiry. |
| GET `/api/guest/session` | Returns a CSRF token for an existing syntactically valid cookie; does not renew or establish a session. |
| POST `/api/guest/orders` | Validates input, calls protected order workflow, returns the owner's curated order. |
| GET `/api/guest/orders/[id]` | Returns the owner's order only. Foreign and nonexistent orders return the same 404. |

State-changing requests require exact canonical `Origin`, `X-Earvins-Checkout: 1`, and JSON content type. Order submission additionally requires `X-CSRF-Token` from the session response and a UUID `Idempotency-Key` header. Use the same key and identical payload after an uncertain connection result; retain both until the result is known. A changed payload with the same key returns 409.

Order JSON has exactly `tableQr` (UUID) and `items` (1–50 entries). Each item contains `productId` (UUID), `quantity` (integer 1–99), and optional `sizeOptionId`, `sweetnessOptionId` (UUIDs) and `note` (maximum 500 characters). Browser-supplied prices, totals, statuses and queue numbers are rejected. Empty/invalid options and inactive or unknown QR identifiers are checked by the database. Responses never include raw workflow rows, guest token hashes, IP hashes, or privileged database details.

Safe errors include 400 malformed payload, 401 invalid/expired/revoked session, 403 request/CSRF rejection, 404 unavailable order, 405 unsupported method, 409 idempotency conflict, 413 oversized input, 415 unsupported media, 422 invalid order, 429 throttling, and 503 unavailable configuration/database. Limits include a streaming 32 KiB request cap and five-second body deadline. Errors do not log raw database exceptions.

## Sessions, cookies and ownership

Sessions use 32 cryptographically random bytes; only SHA-256 hashes are stored in PostgreSQL. The raw token is sent only in the HttpOnly cookie, never a JSON body or application log. Cookies use SameSite=Lax, Path=/, database expiry and no Domain. HTTPS uses Secure and the `__Host-earvins_guest` name. Explicit loopback HTTP uses `earvins_guest_dev` without Secure for local development only. HTTPS attributes were tested over a real local TLS connection.

Sessions expire after the database's seven-day lifetime and are not automatically extended. Refresh/reconnect preserves cookie ownership. Invalid sessions clear their cookie on submission; the client can then create a new session, but cannot recover an expired session's orders by knowing an order ID or table code. No login/signup is needed.

The session/CSRF metadata endpoint does **not** certify that a syntactically valid cookie is still active in the database. There is no approved standalone session-validation function. Every order submission/read performs database ownership, expiry and revocation checks. No extra grant was added to circumvent this restriction. CSRF tokens are session-derived HMAC values, not independent order-access credentials.

## Database and request isolation

Server modules import `server-only`. Runtime configuration accepts only the dedicated local login, PostgreSQL on 127.0.0.1:54322/postgres, a loopback HTTP(S) application origin, and explicit local-backend opt-in. It never falls back to public hosted Supabase environment variables. Production builds can complete without loading the scoped password; emitted build files are scanned for the test-injected scoped password and IP secret.

The pool has four connections and short connection/query/transaction limits. Each transaction audits effective role flags, protected relation grants, assumable roles and the exact three reachable application functions, then explicitly assumes `earvins_guest_server`. Queries are parameterized. Allowed functions remain `private.create_guest_session`, `private.place_order` and `private.read_guest_order`; there is no direct table access, payment operation, or product-creation capability. Connection failures return opaque 503 responses; interrupted active connections and pool recovery are tested.

Order placement and the curated read occur in one transaction. Existing database logic remains authoritative for prices/options, guest ownership, idempotency, 3/minute and 10/hour new-order quotas, two active unpaid orders, QR activity, atomic Manila-day queue allocation and the five statuses. Idempotent retries do not consume another new-order allowance. Payment confirmation remains staff-only.

Host, Origin, Fetch Metadata when present, CSRF, cookie validation and absence of permissive CORS prevent cross-origin credential use. Responses are private/no-store, vary on Cookie/Origin, and include same-origin resource and no-referrer policies. Forwarded IP headers are deliberately not trusted.

## Validation results

- HTTP suite: **30 passed, 0 failed**, covering real cookies/TLS, CSRF, origins, malformed/oversized inputs, ownership, QR validation, authoritative pricing, idempotency, quotas, expiration/revocation, independent concurrent requests, database authentication failure, active connection loss/recovery, and build-secret scanning.
- Existing Supabase integration suite: **46 passed, 0 failed**, including Auth/MFA, Storage, role restrictions and independent PostgreSQL concurrency. Payment/expiry test synchronization now waits for the intended PostgreSQL lock holder rather than assuming a fixed startup delay.
- Restricted-login suite: **33 passed, 0 failed**.
- Isolated migration/SQL security validation: passed all five migrations and security assertions. PGlite concurrency is serialized; independent-writer coverage comes from the PostgreSQL/HTTP suites, not PGlite.
- Production build: passed with separate `.next-guest-tests` output. Lint/typecheck are run separately as final checks.
- Test fixtures, uploaded objects and temporary TLS files are cleaned up; temporary quota changes are restored. Historical queue counters are not reset. No customer/admin browser visual changes were made or claimed.

Commands: `node scripts/test-local-guest-http.mjs` requires a prior isolated build (`$env:EARVINS_GUEST_TEST_DIST='1'; npm.cmd run build` in a dedicated PowerShell session). Other checks: `node scripts/test-local-supabase-integration.mjs`, `node scripts/test-local-guest-login.mjs`, `node scripts/validate-database-schema.mjs`, `npm.cmd run lint`, `npm.cmd run typecheck`. HTTP testing requires free ports 3100–3102 and the installed Git OpenSSL executable for its temporary TLS certificate.

## Exposure and remaining production gates

The Next.js launcher binds 127.0.0.1. Docker currently publishes database port 54322 on **0.0.0.0 and ::**, not loopback only. Actual LAN reachability also depends on firewall/network configuration; no security settings were changed. The installed CLI start command exposes no supported host-binding switch. Do not manually mutate the running container or guess CLI flags. Before wider use, plan a volume-preserving container recreation using supported loopback publication (127.0.0.1:54322:5432), verify all Supabase service mappings, then recheck the ports and connectivity. No recreation/reset was performed. See [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/).

This is **not production-ready configuration**. The in-process ingress cap (180 requests/minute globally, 60/minute/token, bounded 2,048-entry map) is single-instance only. With no trusted peer-IP API on this local route, IP identity deliberately represents the shared loopback peer; the launcher generates its HMAC secret per process. Production needs a trusted proxy/IP contract, persistent server secret, shared request-attempt/session-creation throttling, abuse challenges and Wi-Fi-safe policies. Database-backed order quotas remain active independently. Do not expose this local server publicly.

PUBLIC currently leaves PostgreSQL built-ins, TEMP and other database CONNECT privileges; it does not expose protected application tables or additional guest workflow functions. Future functions/default grants require a fresh audit; runtime checks fail closed if reachable application functions expand. This implementation makes no new database grants.

Dependency audit found zero production-dependency advisories and five high-severity development lint-chain advisories. No forced dependency upgrades were made. Resolve/re-audit those before production sign-off.

Previously issued Storage signed-upload capabilities remain subject to the earlier documented expiry risk; this backend neither issues nor revokes them. No production approval is implied.

Connecting the frontend requires separate approval, catalog/table initialization and an explicit mapping from current mock slug/string identifiers to database product/option UUIDs and securely generated table QR identifiers. The current mock catalog is not silently seeded or wired. Hosted migrations, production secrets/configuration, deployment, retention and operational review remain separate phases.

## File inventory

New: `src/lib/guest/{config,database,security,checkout}.ts`; `src/app/api/guest/session/route.ts`; `src/app/api/guest/orders/route.ts`; `src/app/api/guest/orders/[id]/route.ts`; `scripts/start-local-guest-backend.mjs`; `scripts/test-local-guest-http.mjs`; `next.config.ts`; this document.

Updated: `package.json` and lockfile (pg and its TypeScript types), `.gitignore` and `eslint.config.mjs` (isolated generated output), `tsconfig.json` and generated `next-env.d.ts` (Next.js route types), `scripts/test-local-supabase-integration.mjs` (deterministic payment/expiry test synchronization). No UI, mock catalog, original reference, credential, or migration file was changed.
