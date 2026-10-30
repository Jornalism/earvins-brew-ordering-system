# LOCAL migration 008: atomic existing-product editing

## Scope and root causes

The original Edit handler populated a form above the product cards without bringing it into view or focusing it. First/middle/last-card browser tests now verify that the mounted editor scrolls into view and focuses Product name. It preserves the original admin classes, logo, typography, colors and responsive layout.

Previously, size options saved independently and changed the product version while the product editor retained its old `updated_at`. The next details save could therefore conflict. The new editor stages details and both option groups, sends a single save, and replaces its draft with the returned current database version. Images remain an explicitly separate authenticated Storage replacement; Storage and PostgreSQL cannot share one transaction.

## Migration and security

`20261017000800_atomic_product_save.sql` adds only:

- `public.save_existing_product(...)`, a SECURITY INVOKER RPC with empty search path and execution restricted to authenticated accounts. It does not create products, grant table access, change existing RLS policies, or permit deletion.
- A narrowly scoped internal trigger that advances a product's version after sweetness changes. Existing size changes already advance that version. The helper has no callable grants to application roles.

The RPC checks the current database-backed `private.is_staff()` predicate (verified MFA, active developer/café-admin role, non-anonymous Auth user, not deleted/banned), locks the existing product, rejects a stale expected timestamp, validates all fields/options and returns the saved product with current version and option identifiers. A full existing option set is required: omitted or foreign option IDs conflict, never delete or reassign historical choices. New choices are inserted with new IDs; existing IDs are retained. Disable existing options instead of deleting them.

All writes retain normal authenticated RLS and column permissions. Creation remains developer-only; permanent deletion remains prohibited. Safe validation/conflict errors roll back the entire RPC. Concurrent same-version requests produce one success and one conflict. The API enforces the existing same-origin/custom-header/cookie/MFA restrictions and returns safe messages, never raw database details.

## Price workflow

Save product normally saves without granting new production approval. A price/size edit still invalidates approval through migration 006. An unchecked confirmation does not silently approve ₱1 or any other price. An already approved unchanged price set need not lose approval solely because a description changes.

Within the editor, staff may explicitly confirm that the base price AND all active size prices shown are actual selling prices, then enter a confirmation reason. The client sends an exact `{base_price,sizes:{label:price}}` set. The locked transaction compares that set against the final stored active prices, then invokes the existing restricted approval mechanism at its current revision. Incomplete, stale or mismatched confirmation rolls back the save. PHP 1 can only become approved via this deliberate complete-set action, never by availability or merely saving. Ordinary production checkout still rejects unapproved placeholders; the pre-existing restricted local-only ordering capability remains separate.

Price status/development labels and the separate Approve prices button are removed from normal cards. Useful card details, availability, Edit, Archive/Restore and the existing image remain. Validation errors appear inside the editor; save success is announced. Reload product explicitly discards a stale draft after staff confirmation, rather than silently overwriting concurrent work.

## Customer special instructions

The single optional multiline field is labelled `Special instructions (optional)` and uses these examples:

| Category | Example |
|---|---|
| Coffee | E.g. Less ice, no straw, etc. |
| Non-coffee | E.g. No ice, no straw, etc. |
| Pastries | E.g. Warm it up, cut in half, etc. |
| Sandwiches | E.g. Toasted, cut in half, etc. |
| Pasta | E.g. No cheese, sauce on the side, etc. |
| Meals | E.g. Sauce on the side, etc. |
| Add-ons | E.g. Any special requests? |

These are requests, not guaranteed services or new required food choices. Notes use the existing cart/order snapshots and Admin display. Product-detail pages remain image-free; menu photos, quantity, total and checkout design are unchanged.

## Local application and validation

`node scripts/apply-local-atomic-product-save.mjs` verifies the local Docker context/container, absent hosted link, expected migration set, migration 007 prerequisite and loopback Supabase API before invoking `migration up --local`. It does not link, push, reset, alter credentials or contact hosted Supabase. It runs the rollback-only `supabase/tests/atomic_product_save.sql` afterward.

The in-memory schema harness also loads migration 008 and the new tests. Real browser tests use disposable local MFA accounts and restore the exact selected unapproved ₱1 drink fields/options after testing. Image tests replace the Storage copy with its identical original bytes. Test orders are removed by exact identifiers; historical daily queue counters remain. Existing customer history is not reset. Original reference image files are untouched.

Hosted deployment requires separate approval and review; none is authorized here. Before production, configure actual owner-confirmed prices/recipes and a production staff deployment rather than shipping local-only configuration.

## Results, 2026-10-17

- Migration 008 is recorded on LOCAL Supabase; no hosted operation occurred.
- Local PostgreSQL rollback-only atomic save tests, original price-approval tests and the eight-migration in-memory schema/security suite passed. In-memory serialized writers are not independent concurrency evidence.
- Real authenticated HTTP concurrent same-version saves yielded one success and one conflict; this was included in each of the three editor viewport tests.
- Customer browser suite: 8 passed at 375px, 8 passed at 768px, 9 passed at 1440px. The two intentional skips avoid repeating the exhaustive 61-drink walk at smaller widths. Category examples, optional single textarea, image-free details, notes, real checkout, ownership, reconnect and idempotency were covered.
- Comprehensive atomic editor browser test passed at 375px, 768px and 1440px. Covered first/middle/last Edit focus/scroll, name/base/size-price changes, unchecked saves, complete price confirmation, stale/invalid/concurrent requests, image replacement, availability, archive/restore, customer menu updates, historical prices, notes in Admin and existing JWT ban/deletion/revocation denial.
- Both existing Admin regressions passed, including the full counter payment/pickup workflow. A history assertion initially matched other preserved Completed orders; it was corrected to select the test's queue only. An initial new-test attempt needed an explicit wait for the asynchronously loaded cards. No application permission or rate limit was relaxed.
- Existing guest HTTP security suite: 31 passed, zero failed.
- Lint, typecheck, production build and built-artifact credential-boundary audit passed.
- Local site restarted on `http://127.0.0.1:3002`. Temporary editor data/accounts were cleaned up; all 108 catalog base prices remain ₱1 and unapproved. Pre-existing placeholder flags outside the exact test snapshots were not rewritten. Historical queue counters and pre-existing orders were retained.

No remaining local implementation blocker. Owner price/recipe confirmation and separately approved hosted deployment remain future work. Supabase Storage image replacement remains a separate authenticated operation, not part of the SQL transaction; old signed-upload-token expiry limitations from earlier phases are not changed by this migration.

## Files

- `supabase/migrations/20261017000800_atomic_product_save.sql`
- `supabase/tests/atomic_product_save.sql`
- `scripts/apply-local-atomic-product-save.mjs`, `scripts/validate-database-schema.mjs`
- `src/components/admin/atomic-product-editor.tsx`, `src/components/admin/live-admin.tsx`
- `src/lib/admin/server.ts`
- `src/lib/special-instructions.ts`, `src/components/product-form.tsx`
- `tests-local/product-editing.admin.ts`, `playwright.local-product-editing.config.ts`
- Updated `tests-local/admin-live.admin.ts`, `tests-local/customer-ordering.spec.ts`, `tests/customer.spec.ts`
- This report and generated local browser screenshots/reports.
