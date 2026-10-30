# Phase 4B.1 — customer integration preparation

## Scope and readiness

Preparation only. No frontend, credential, reference, migration, database record or service configuration is changed. No hosted connection or Git operation was performed.

The local read-only inspection found **zero categories, products, café tables and orders**. Consequently there are no existing database product UUIDs to map to. `local-catalog-mapping.json` defines exact **proposed** UUIDs, not initialized records. There are seven categories, eight products, six size options and twelve sweetness options (33 unique proposed UUIDs).

The source `src/lib/menu.ts` explicitly says “Demonstration prices and availability, not a production catalog.” The user requested preserving approved prices: every existing numeric value is preserved without reinterpretation. Owner confirmation that this eight-product snapshot is the intended local integration catalog is still required; this document does not turn demo data into approved production data.

## Complete current menu inventory

All amounts below are PHP. Size prices are full unit prices, **not surcharges**.

| Frontend slug | Category | Base price | Sizes and full prices | Sweetness choices | Initial state |
| --- | --- | ---: | --- | --- | --- |
| vietnamese-coffee | Coffee | 120 | 16oz = 120; 22oz = 150 | Original / Less Sweet / Sweeter | Available |
| iced-latte | Coffee | 120 | 16oz = 120; 22oz = 150 | Original / Less Sweet / Sweeter | Available |
| iced-matcha | Non-coffee | 140 | 16oz = 140; 22oz = 150 | Original / Less Sweet / Sweeter | Available |
| ube-milk | Non-coffee | 130 | None | Original / Less Sweet / Sweeter | Sold Out |
| croissant | Pastries | 90 | None | None | Available |
| blueberry-muffin | Pastries | 95 | None | None | Available |
| ham-sandwich | Sandwiches | 150 | None | None | Available |
| tuna-sandwich | Sandwiches | 150 | None | None | Available |

Exact product names, descriptions, image filenames, category IDs, product IDs, size IDs, sweetness IDs, ordering and proposed Storage paths are in the JSON manifest. The product slug remains stable for existing `/product/[id]` URLs; database UUIDs are separate API identifiers.

Category order: Coffee, Non-coffee, Pastries, Sandwiches, Pasta, Meals, Add-ons. The final three have no products. Do not manufacture products, prices or Add-on options from image filenames. Existing descriptions are copied unchanged. All products default to not archived; only Ube Milk is initially sold out.

Identity scheme: UUIDv5 using namespace `ae3de90c-9714-4e7a-8caf-24253fd8ab81`, UTF-8 keys `category:<exact category name>`, `product:<frontend slug>`, `size:<slug>:<exact label>`, and `sweetness:<slug>:<exact label>`. UUIDv5 here is only a stable catalog identifier, never an ownership credential or a table QR identifier. The manifest records every computed value. If any existing slug/label has a different UUID, stop and reconcile rather than create duplicates or rewrite IDs.

### Missing information and inconsistencies

- This is eight demo entries, not an inventory of every product photo. Other products have no approved structured price/options data available in the current frontend; they are excluded.
- Vietnamese Coffee uses `iced vietnamese latte - grab.png`. Confirm the name/photo pairing; no rename or substitution is made.
- Ube Milk has no size options, although other drinks do. Keep it unsized unless the owner supplies actual sizes/prices. Confirm the initial Sold Out state.
- Browser-local admin edits can override the source catalog in `earvins-catalog-demo-v1`, including data-URL images and altered labels/prices. File inspection cannot certify those browser-specific values. Before import, decide whether the source snapshot or an explicitly reviewed browser export is authoritative. Never silently harvest localStorage as approved data.
- The mock table has seats/location fields absent from the database schema. Those fields do not affect ordering; retaining them for future live admin management needs a separately approved schema/design decision.
- The product form limits notes to 250 characters; the API permits 500. Preserve the existing UI's stricter 250-character limit. Quantity 1–99 already matches.
- Cart item identity is a local line UUID. The API response does not expose a stable line UUID/product ID: match ordered snapshots for display, not for editing a submitted order. Submitted orders are immutable for customers.

## Repeatable local catalog initialization proposal (not executed)

1. Approve the exact source snapshot, UUID mapping and initial availability. Run `node scripts/validate-catalog-preparation.mjs` first; it fails on source/mapping drift or missing image files. No production values or network access are involved.
2. Implement a separate explicitly local initializer after approval; it must refuse non-loopback API hosts, verify migration versions 001–005 and show a dry-run diff by default. Do not use the guest login or extend its privileges.
3. Use an authorized developer with real local Auth + verified MFA through existing RLS-protected catalog endpoints. No new accounts are created now. A future account bootstrap requires separate approval. Café-admin and unprivileged credentials must fail product insertion.
4. Preflight all identities before writing. Insert categories first, then products, sizes and sweetness options in manifest order. A product maps `id→databaseId`, `slug→frontendId`, `category_id→categoryId`, `base_price→sourceSnapshot.price`, `is_available→!soldOut`, `is_archived→archived||false`; names/descriptions are verbatim. Options use their manifest UUID, parent UUID, label, full price (sizes only), sort order and active=true.
5. For every entity, look up both UUID and natural key (slug or product+label). Insert only when absent; on a retry read and compare. Existing identical records are a no-op. UUID/key mismatches, name collisions or changed values stop with a reviewable diff. Do **not** overwrite later staff price/availability changes, unarchive products, rotate QR codes or reset counters as a side effect of rerunning initialization. Ordinary price changes are a separate explicit update operation.
6. REST initialization is resumable, not one atomic multi-request transaction. Record completed nonsecret entity IDs/source version in a local journal; a failed run is safely resumed after reconciliation. Never compensate by deleting catalog/history or resetting the database. A transactional bulk-import RPC would require separate migration/security approval, not an elevated guest grant.
7. Preserve current static `/images/products/<actual filename>` URLs for the first customer integration. No image upload is necessary to connect ordering. If Storage-backed editing is included later, generate separate WebP derivatives, verify visual quality and <=1 MiB, then developer-create metadata and upload once to `products/<product UUID>/main.webp`. Keep originals untouched. All eight current assets are PNG/JPEG, not WebP; Blueberry Muffin is 1,247,975 bytes and exceeds the cap before conversion. Do not loosen MIME/size policies or replace originals.
8. Validate anonymous published catalog reads, MFA developer insertion, café-admin update but insert denial, all option prices/relationships, Sold Out behavior, archived/inactive filtering and image reads. Rerun the initializer: zero writes for an unchanged catalog. Test partial-run recovery and mismatch refusal. No automatic seed on Supabase startup.
9. Initializer execution, image conversion/upload, and any local account creation remain unapproved work for the next phase. This phase supplies a locked mapping and offline validator, not an executable catalog writer.

## Current frontend and API integration boundaries

- `CatalogProvider` loads demo data through localStorage; `Menu` filters category/archive state and displays static photos. `CatalogProduct` resolves product slugs; `ProductForm` stores size/sweetness **labels**, product name and client price in cart.
- `OrderProvider` currently assigns queue numbers from browser order count, totals cart prices and changes demo statuses locally. `Cart` calls synchronous `placeOrder` and immediately navigates. `OrderView` finds browser-local orders and recomputes totals. These behaviors must remain untouched until integration is approved.
- Existing backend: POST/GET `/api/guest/session`, POST `/api/guest/orders`, GET `/api/guest/orders/[id]`. Session POST accepts empty JSON with Origin and `X-Earvins-Checkout: 1`; order POST additionally requires session CSRF header and UUID Idempotency-Key.
- Submit `{tableQr, items:[{productId,quantity,sizeOptionId?,sweetnessOptionId?,note?}]}`. Send UUIDs only for products/options; do not send names, unit prices, totals, statuses or queue numbers. Unknown financial fields are rejected.
- Response order contains id, queue_number, business_date, table_number, status, total, currency, unpaid_expires_at, payment_hold_until and text item/customization snapshots. Display returned totals, not local recomputation; format queue with minimum three digits without truncating 1000+. Preserve five statuses, pay-at-counter and counter collection.
- A live catalog read path is **not implemented**. The existing guest login deliberately cannot read catalog tables or resolve QR independently. Existing anon RLS permits published catalog reads and `public.resolve_table_qr`. Proposed next phase: an explicitly loopback-configured anonymous Supabase read client (or same-origin read proxy with that client), separate from the hosted public environment. Do not reuse the current hosted `.env.local` browser utilities or grant new access to the guest login. Any new local configuration file/binding is explicit approved setup, not a fallback.
- Anonymous catalog reads should select explicit public columns, active categories/options and nonarchived products; include unavailable items so Sold Out remains visible. Map the returned UUIDs dynamically, not assume all future products use the proposal namespace.

## Table QR identification plan

Current demo tables are 1–5, default Table 5, stored locally; printed links are `/menu?table=N`. The query/sessionStorage number is untrusted and must not authorize live checkout.

After approval, initialize only confirmed physical tables; use the database-generated random `qr_identifier` default. Do not use deterministic product-ID logic for QR codes. Keep a local table number→row UUID→QR mapping obtained from authorized staff reads. Re-running initialization retains existing QR identifiers and activity state. Seats/location require the separate decision above.

Use proposed `/menu?qr=<database-generated UUID>`. Resolve it through existing anon `resolve_table_qr`, which returns the active table number, then show that server-derived number in the unchanged indicator. Missing/invalid/deactivated QR: preserve browsing if desired but disable checkout and ask the customer to rescan or speak to staff. Do not silently fall back to Table 5 or convert arbitrary `?table=5` into a valid QR. Store the selected QR as table context only, never guest ownership proof. Confirm QR activity again on submission; rotation invalidates old codes for new orders, not the guest's historical orders.

Authorized MFA staff use the existing rotation function, without supplying arbitrary identifiers. QR print/download must use the actual environment's canonical origin plus QR, not numeric-only links; admin wiring is a separate approval because this phase does not change admin UI. A localhost/127.0.0.1 QR cannot be used by customers' phones; no LAN exposure or tunnel is enabled here.

## Frontend state plan after approval

1. Keep mock mode default and isolated from an opt-in local integration adapter. Use different storage keys; never auto-submit old demo carts/orders. Keep existing layout, logo/fonts/colors and image placement (Menu only).
2. Load catalog and validate QR before enabling checkout. Use existing loading/error areas; retain cached display data only as stale estimates, not order authority. Disable unavailable products/options and reconcile stale carts before placing an order. Default option selections map to that product's active option UUID.
3. Bootstrap the HttpOnly session lazily on intentional checkout; obtain CSRF into memory. Never store guest tokens in localStorage, URLs or response bodies. An existing-cookie session response gives CSRF metadata, not proof of nonexpired DB ownership; protected order operations remain authoritative.
4. Disable duplicate clicks, persist a nonsecret pending submission envelope (UUID idempotency key, exact payload and creation time) before the request, and retain it across refresh/offline reconnect. Notes are personal data: limit browser retention, clear resolved envelopes, document shared-device behavior.
5. Clear the cart and navigate only after a confirmed owner order response. Retry an uncertain network result with the same key and unchanged payload, using bounded backoff/Retry-After. Never rotate the key simply because of a timeout, a 503, refresh or app restart.
6. 400/413/415: correct input. 422/unavailable: refresh catalog and request review. 409: stop and reconcile the pending envelope. 429: show existing-message area with retry guidance; do not auto-create sessions to evade quotas. A changed cart after an uncertain submission must not silently become a new order.
7. 401/expired/revoked session: retain cart for review, explain ownership expiry, clear CSRF and offer a new session for a genuinely new order. An uncertain old submission cannot be proven absent after ownership loss: direct the customer to counter staff before resubmitting. Never recover an order through QR/UUID alone.
8. Order GET 404 deliberately covers foreign/missing/expired access. Display a neutral unavailable-order message and counter guidance, never enumerate order IDs or disclose ownership differences. Transient 503/offline retains the last successful snapshot with a stale/reconnecting label.
9. Start with owner-authenticated polling, e.g. every 15 seconds only while visible; pause offline/hidden/terminal, add jitter/backoff and manual retry. Avoid one-second polling and public Realtime subscriptions. Approval still needed for the cadence/free quotas.
10. Show Pending Payment and the explicit counter-payment instruction after success. Use returned unpaid expiry/hold timestamps for informational messaging; the browser must not cancel orders itself. A countdown does not prove the maintenance worker actually cancelled an order. Keep preparing/pickup/completed/cancelled wording and counter collection unchanged.
11. Verify 375/390/768/1024/1440 layouts, no new product pictures on customization/cart/order pages, checkout failure/reconnect/refresh/multi-tab retries, expired/revoked ownership, unavailable price/option changes and staff-only payment transitions. Existing admin remains mock-only, so staff payment updates for a local integration demo require existing authorized test/operator workflow—not a customer status button.

## Local database port hardening

Observed publication: `0.0.0.0:54322` and `[::]:54322`. Database files reside in the named volume `supabase_db_Earvins-Brew-Website`, mounted at `/var/lib/postgresql/data`. The installed CLI start help has no supported host-bind flag; changing `[db].port` changes a port, not its bind address.

Restricting the publication to `127.0.0.1:54322:5432` is technically possible without deleting the named volume, but port mappings require container recreation. Before an approved maintenance window: inventory all service ports/network/volume mounts, create and verify a local backup with restricted ACL (and appropriate role data), record counter/order counts, confirm a supported CLI/Docker Desktop binding mechanism for this version, stop cleanly **without volume deletion**, recreate against the same volume, then verify migrations/data/counters and rerun connectivity/login/HTTP tests. Never run reset, stop --no-backup, volume prune/remove, or hand-recreate managed containers with guessed flags. Do not globally change Docker defaults or Windows firewall/security settings without separate approval. If a supported CLI-managed loopback recreation cannot be established, stop and present options; do not promise a ready-to-run hardening command.

Docker's loopback publication behavior is documented in [port publishing](https://docs.docker.com/engine/network/port-publishing/). No binding/restart change was made. Existing Docker-based login tests use `host.docker.internal:54322`; that path may stop working after loopback-only publication and must be adapted/retested without widening exposure. Other Supabase ports also need a separate exposure audit.

## Future free Cloudflare Workers compatibility (research only)

As checked October 16, 2026; no adapter installed or remote connection made:

- Current [Cloudflare Next.js guidance](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) recommends **vinext** for Next.js 16, and retains an OpenNext path for existing integrations. This project has neither adapter. A current-version compatibility spike must build and preview the actual routes, middleware/cookies, image handling, fonts, static assets and tests under workerd; a passing Node Next build is not a Workers certification. Do not silently migrate frameworks now.
- [PostgreSQL/Hyperdrive guidance](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/) requires Node compatibility and request-scoped clients. The current global Node pg Pool, local file-reading launcher, Docker tooling and loopback-only configuration are not deployable unchanged. Future hosted connectivity needs a separately approved restricted hosted login, TLS, server-side secret/binding configuration and transaction-scoped SET LOCAL ROLE tested under pooling. Never reuse the local password or service-role/database-owner credentials. A Worker cannot connect to this PC's 127.0.0.1.
- Disable Hyperdrive query caching for auth/permission/order workflow connections; fresh authorization and read-after-write matter. [Cloudflare caching documentation](https://developers.cloudflare.com/hyperdrive/concepts/query-caching/) recommends a cache-disabled binding for those reads. Test role/session reset and revocation under connection reuse; do not assume a cached catalog and order permission checks have identical freshness needs.
- [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/) currently include 100,000 requests/day, 10 ms CPU/request, 128 MB memory and six simultaneous outgoing connections. [Hyperdrive Free](https://developers.cloudflare.com/hyperdrive/platform/pricing/) includes 100,000 database queries/day, failing further operations when exceeded. Polling and the current per-transaction catalog privilege audit consume budget; measure actual queries/CPU and concurrency rather than promise free capacity. Keep free-only configurations and stop on capacity limits, not enable paid overage. Supabase free quotas/availability need a separate predeployment budget check.
- The current in-memory limiter is per-process, and its loopback IP hash deliberately represents all local requests. Neither is production abuse protection. [Workers Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) is location-local and eventually consistent, so use it only as an outer protective layer. Retain database-backed exact guest quotas/unpaid limits, plan shared atomic request-attempt/session-creation controls, a stable server HMAC secret, verified Cloudflare ingress-IP handling and optional challenges. Do not block everyone on shared café Wi-Fi or trust arbitrary forwarded headers.
- Keep HTTPS Secure/HttpOnly/SameSite cookies, same-origin browser APIs and uncached private responses. Adapt canonical host validation to explicitly approved production hosts only. Hosted provisioning/migrations/deployment remain outside this phase.

## Security risks and decisions requiring approval

1. Confirm the eight-product price/description/photo/availability snapshot versus any browser edits; approve missing product data separately. No invented catalog entries.
2. Confirm physical table list (proposed 1–5 only if real), secure QR link format, legacy numeric-link behavior and whether seats/location need persistence.
3. Approve the local published-catalog/QR read-client configuration and developer/MFA bootstrap/initializer workflow. The guest login must retain exactly its existing three functions.
4. Approve transient/offline copy, session-expiry recovery, unpaid-expiry messaging/maintenance safeguards, pending-payload retention and polling interval without changing the established design.
5. Plan supported loopback publication and backups before container recreation; do not broaden backend exposure for phone testing.
6. Resolve previously issued Storage signed-upload expiry risk from Phase 3E before production use. Ordinary authenticated replacement and newly blocked issuance do not revoke old capabilities.
7. PUBLIC TEMP/database CONNECT and future default function grants, dependency advisories from Phase 4A.2, shared throttling, real admin authentication/payment integration, guest retention/cleanup scheduling and operational monitoring remain production gates. No new privileges or policy weakening is proposed here.

**Conclusion:** mapping/preparation is ready for review. Replacing mock data is **not yet ready to enable**: approve catalog and table facts, initialize locally, add the separate local catalog/QR read path and validate the integration adapter first. No automatic switch to real ordering is made.

## Validation and files

New only: `docs/local-catalog-mapping.json`, `scripts/validate-catalog-preparation.mjs`, this document. The offline validator compares the complete source snapshot, checks all 33 UUIDs/option parents/order, prices, seven categories, five statuses and actual image filenames. Local SQL and Docker inspection are read-only. No HTTP/SQL fixture writer was run in this preparation phase.

