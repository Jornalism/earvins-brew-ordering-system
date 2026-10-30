# ALL drink options — LOCAL development configuration

## Explicit developer decision, 2026-10-17

All Coffee and Non-coffee products, including archived products, use 16oz and 22oz at ₱1 each, plus Original, Less Sweet and Sweeter with zero additional sweetness charge. This supersedes the earlier Vietnamese-only local restriction. It is not source-verified production recipe or owner-price approval.

## Initialization

Run `node scripts/configure-local-drink-options.mjs --plan`, then explicitly `--apply`. The preflight includes active/unavailable/archived products and stops on any approved prices, non-placeholder/base-price conflicts, unexpected labels, inactive conflicting choices, different size prices or duplicates. It never overwrites records. Existing matching IDs are reused; missing choices are inserted in atomic per-table batches. A partial run is retryable, but conflicting edits require review rather than automatic replacement.

The installer verifies the local Docker/database/migration target and hardcodes the loopback Auth/API origin. It bootstraps a disposable local developer and verifies real TOTP MFA. All option inserts use the ordinary authenticated staff JWT and existing RLS; operator/Auth-admin access only creates/removes that disposable actor. No new migration, permission grant or production bypass is introduced. Credentials stay in memory, are not logged, and configuration files are untouched.

Before/after snapshots verify historical orders/items/customizations/status history, unrelated products/options, and image metadata remain unchanged. Product IDs, names, categories, availability, archived flags and base prices are preserved. Existing option rows are unchanged. Price-revision invalidation from inserting sizes is intentional; all real product prices remain unapproved placeholders.

## Current result

39 Coffee + 22 Non-coffee = 61 configured products (no archived drinks currently exist). The installer added 120 size rows and 180 sweetness rows, reusing the existing Vietnamese rows. Totals: 122 size rows and 183 sweetness rows across drinks. Retry plan: zero inserts. See `local-all-drink-options-result.json` for the verified result and `drink-options-review.md`/`.json` for every product.

## Customer and staff behavior

The existing radio layout is unchanged. Both groups are required when choices exist, with valid first choices selected initially. Current selections are validated before saving; removed/stale choices cannot silently save without re-selection. The server/database requires active option IDs belonging to the selected product. Missing, inactive, foreign or malformed IDs are rejected. Browser-supplied prices/totals are not accepted; full size prices and zero sweetness charges are calculated in PostgreSQL.

Cart storage retains selected IDs/labels, quantity and notes. Order snapshots preserve charged prices and customization labels across subsequent menu changes. Authenticated MFA staff retain individual editing of price, full size prices, labels, active choices, and product availability through the unchanged Admin editor. Price changes invalidate previous approval. The ordinary production checkout path continues rejecting unapproved/placeholder prices. Never approve these testing defaults as real selling prices without owner review.

Archived products receive configured choices but remain excluded from the customer menu. Pastries, Sandwiches, Pasta, Meals and Add-ons are outside initialization scope. Original pictures/logos and approved CSS/layout remain untouched.

## Validation

The customer suite includes exhaustive rendering of all 61 actual drink detail pages, real Coffee/Non-coffee cart/checkout/database snapshots, HTTP missing/foreign-option and client-price rejection, refresh/reconnect/idempotency, totals and three responsive viewports. The staff test uses real local Auth/MFA, edits disposable options, places a two-drink customer order, and verifies both selected sizes/sweetness in the real Admin queue. Fixture cleanup targets exact IDs and retains daily queue counters. Existing rollback-only price/security tests and in-memory schema tests remain in use; in-memory serialization is not independent PostgreSQL concurrency evidence.

### Results, 2026-10-17

- Initialization and zero-change retry passed: 61 products, 122 size rows, 183 sweetness rows; no conflicts or duplicates.
- All 108 initialized products retain ₱1 base prices and unapproved placeholder flags. Historical/unrelated-category/image snapshot checks passed.
- Customer browser suite: 7 passed at 375px, 7 passed at 768px, 8 passed at 1440px. Two intentional skips avoid repeating the exhaustive 61-page walk at smaller widths; representative Coffee and Non-coffee flows run at every width. All 61 pages were visually exercised on desktop.
- Real-MFA staff editing plus customer-to-Admin chosen-option display: 1 passed. The new customer refresh test initially reloaded before cart navigation completed; its test synchronization was corrected and all reruns passed without relaxing application security.
- Existing HTTP security suite: 31 passed, 0 failed, including production placeholder rejection, ownership, CSRF, idempotency, limits, revocation and secure HTTPS cookies.
- Rollback-only PostgreSQL price/option/history tests and in-memory schema/security tests passed.
- Lint, type checking, production build and built-artifact credential/local-only capability audit passed.

The normal LOCAL site was restarted on `http://127.0.0.1:3002`. No hosted connection, migration, deployment, credential change or Git write operation was performed. No remaining blocker exists for local testing; actual café prices/recipes still require owner confirmation before production use.
