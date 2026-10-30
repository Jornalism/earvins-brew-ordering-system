# LOCAL drink options correction

> Historical one-product stage below is superseded by the explicit 2026-10-17 ALL-drinks development decision. All 39 Coffee and 22 Non-coffee products now receive the local defaults. See `all-drink-options-implementation.md` and the regenerated `drink-options-review.md` for current configuration. Earlier source-evidence limitations remain relevant only to owner confirmation before production, not to whether local defaults are enabled.

## Cause and approved scope

The customer form, cart model, database option tables and staff editor already supported size and sweetness choices. All 61 initialized drinks (39 Coffee, 22 Non-coffee) had empty option tables, so the form correctly omitted those sections. No new database privilege or migration was needed.

On 2026-10-17 the user approved mapping **Iced Vietnamese Latte** (`vietnamese-coffee`, product `2ae30bc6-9ab6-52e3-bdc4-8c96b7f947d8`) to the design's Vietnamese Coffee **for LOCAL testing only**:

- Size: 16oz and 22oz, both full unit prices of ₱1.00.
- Sweetness: Original, Less Sweet, Sweeter.
- No new description, production price or recipe approval.

The 38 other Coffee and 22 Non-coffee products remain unconfigured. Blended Coffee Jelly has no source-supported choice list. Historical Iced Matcha has a 22oz/Original example, not evidence of a complete option list or confirmed current identity. Do not propagate Vietnamese choices to these drinks.

See `drink-options-review.md` for all 61 names and evidence, and `drink-options-review.json` for stable IDs and inactive per-product review drafts. These are generated review artifacts, not an import or an official menu. Save owner decisions separately before regenerating them.

## Configuration and security

`node scripts/configure-local-vietnamese-options.mjs --plan` previews changes. Explicit `--apply` uses an isolated disposable LOCAL developer account with real verified TOTP MFA and the existing authenticated option policies. Operator/Auth-admin access only bootstraps and removes that disposable actor. Catalog writes do not use service-role access, fake JWT claims or database-owner privileges. It refuses conflicting labels, inactive rows or different prices instead of overwriting them; repeated successful execution inserts nothing.

Only the approved product's two size and three sweetness rows are initialized. All actual catalog base prices remain unchanged. Price-approval triggers remain active; the product is still an unapproved test placeholder. Existing production checkout still rejects unapproved prices. No migration, credential file, original reference or security grant is changed.

## Staff editing

Sign in locally and verify MFA, open Product Management, find a product and select Edit. Under Size options or Sweetness preferences, add/edit a label and save that option individually. Size prices are **full unit prices, not surcharges**. Active controls determine which choices customers see. Keep LOCAL test size prices at ₱1 unless performing an explicitly isolated pricing test. Saving a price change invalidates approval; do not declare placeholder prices to be approved real selling prices.

Confirm each drink's identity, actual size choices, sweetness recipes, required/default choices and real prices before configuring it as an official offering. Empty drafts do not imply every drink offers both groups.

The customer form retains its original radio layout, notes, quantity and image-free presentation. A stale cart choice that is no longer offered now blocks saving until the customer selects a valid current choice. Server-side option ownership and pricing validation remain authoritative.

## Validation coverage

- LOCAL initializer and zero-change retry plan.
- Real MFA café-admin editor adds sizes/sweetness and edits/deactivates a size on a disposable fixture.
- Real customer selection, cart refresh, checkout, order refresh and database snapshot assertions at 375px, 768px and 1440px.
- Browser-only synthetic second-size price tests recalculation without changing actual ₱1 menu prices.
- Rollback-only SQL verifies café-admin option writes, size-dependent database pricing, approval invalidation and preservation of historical option labels/prices after edits.
- Existing customer reconnection, idempotent retry, cross-origin, QR and multi-tab checkout regression tests.
- Existing schema/security tests, build credential-boundary audit, lint, type checking and production build.

Browser fixture orders/accounts/products are removed by exact identifiers; historical daily queue counters are retained. In-memory schema tests serialize connections and are not evidence of independent concurrent PostgreSQL writers.

### Results, 2026-10-17

Lint, type checking, production build, schema/security validation, LOCAL rollback-only price/option tests, zero-insert retry plan and built-artifact credential audit passed. All 108 initialized products retained ₱1 base prices and unapproved placeholder flags. Disposable option initializer/test account and product counts were zero after cleanup.

Customer tests passed 6/6 at 375px and 6/6 at 768px. All six desktop cases also passed on a fresh-server rerun; the preceding aggregate run had one transient status-refresh failure (17/18 passed). No rate limit or application authorization was weakened to obtain the rerun. Initial new-test failures were accessible-name selector mismatches and were corrected to include the size radio's price text. Screenshot inspection at 375px, 768px and 1440px found no horizontal overflow or overlapping option controls. The real-MFA café-admin option-editor browser test passed 1/1.
