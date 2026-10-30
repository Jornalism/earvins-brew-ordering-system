# Phase 5N — LOCAL navigation and guarded category management

## Outcome

Customer and admin navigation now share responsive UUID-based detailed-section filters. All Products plus the 16 installed sections work. Mobile shows a compact selection with View all categories / Show fewer; the selected section stays visible when collapsed. Tablet/desktop wrap labels without clipping. Original branding, photographs and product/order workflows remain unchanged.

Developer can add and edit detailed sections using the existing migration 010 path. Owner/Admin does not receive structural controls. Developer Add Product is visibly paused with an explanation: atomic section assignment, protected local publication registration and retry receipts need a separate approved security change. No new products or product-delete permissions were introduced.

## Approved migration 011 and removal

`20261020001100_guarded_menu_section_removal.sql` was rehearsed, applied to LOCAL Supabase only, and tested. Existing migrations 001–010 were not edited. The invoker removal RPC requires current active Developer/AAL2 authorization, exact name, expected version, transaction-local context, a parent row lock and dependency checks. Narrow DELETE RLS and triggers prevent direct requests from bypassing confirmation. Active/archived product references and retained JSON/audit/configuration dependencies block removal. A protected audit tombstone records actor and deleted section; deleted identifiers cannot be reused. Product DELETE privileges remain absent.

The user-created disposable section `sheshh` was removed through the verified Developer UI. Final database checks: 16 sections, zero remaining rows for its UUID, one audit event. Pasta removal displayed the expected warning for its four products; no removal request was made for Pasta. Incorrect confirmation text kept the final button disabled. Missing images never make a referenced category empty.

The deletion cannot be undone through the normal dashboard. Its audit record and the verified private pre-removal backup remain recoverable operator evidence; no automatic restore was performed.

## Validation

- Catalog/Developer/Owner/section SQL checks: **86 passed**, rollback fixtures only.
- Migration 011 checks: **19 passed** in rehearsal and **19 passed** after application. Includes anonymous/AAL1/Owner, banned/deleted/revoked Developer denial, stale version, exact name, archived/no-image products, retained references, audit forgery and permanent product-delete denial.
- Two independent PostgreSQL connection lock checks passed: assignment blocks removal and removal blocks assignment, with bounded lock timeouts and rollback.
- Checkout regression: **17 passed**, including server-calculated size prices, ownership, idempotency, QR/options and production approval protection. Historical order fixtures rolled back.
- Lint, TypeScript checking and production build passed. The latest build is running at http://127.0.0.1:3002.
- Authenticated browser checks matched all 16 section counts on customer/admin. Iced Coffee + Latte search returned seven products; keyboard category activation, expand/collapse and selected-item retention worked. Product Edit opened and focused without saving a test change. Occupied display-order and duplicate-name errors were visible.
- Both surfaces checked at **375, 390, 768, 1024, 1280 and 1440px**: no page overflow, clipped category labels or sub-44px category targets. Customer visible images loaded. Physical-device touch was not independently tested; mouse/keyboard and responsive DOM checks were used.
- Browser Owner login was not tested with a new permanent account; Owner restrictions were exercised through rollback SQL role fixtures and server/UI guards.

## Preservation and backup

A fresh private backup was restored into an isolated disposable PostgreSQL environment: 58 table fingerprints and Storage bytes compared successfully. That restore container was removed; the original database was not reset.

After the actual section removal, 18 protected table fingerprints exactly matched the pre-removal backup, including **143 products, 143 product-image records, three original orders, eight café tables, queue counters, options, order snapshots, user roles, MFA factors, local manifests and Storage object metadata**. See `phase-5n-removal-verification.json`. Security-suite byte hashing also confirmed original Storage files unchanged. Normal authenticated-session activity is not described as byte-identical Auth session history.

## Remaining approval boundaries

1. Developer Add Product requires the separately proposed atomic creation/section/publication workflow. No fake successful creation form was added.
2. Permanent product deletion remains unavailable; Archive remains the normal removal action.
3. Newly added empty sections appear in admin. Customer navigation derives sections from authorized published catalog rows. The existing anonymous section policy calls a staff helper without anon EXECUTE; no broad grant was added. A minimal active-section read policy needs separate approval if empty sections must appear to customers.
4. Current exact-name database uniqueness does not provide case-insensitive concurrent uniqueness. UI/API reject case-insensitive duplicates, but a separate constraint review is required for direct concurrent RPC guarantees.
5. Production launch still needs owner price/options confirmation and the previously documented hosted/deployment security work. No hosted access, deployment, credential changes, account creation, original asset edits or Git writes occurred.

## Files created or changed

Application: `src/components/section-navigation.tsx`, `src/components/admin/category-filters.tsx`, `src/components/admin/section-manager.tsx`, `src/components/admin/live-admin.tsx`, `src/components/catalog-provider.tsx`, `src/lib/menu-sections.ts`, `src/lib/guest/catalog.ts`, `src/lib/admin/server.ts`, `src/app/menu/page.tsx`, `src/app/globals.css`, `src/app/admin/admin.css`.

Database/tests/tooling: migration 011 above; `supabase/tests/menu_section_removal.sql`, `supabase/tests/phase5n_sections.sql`, `supabase/tests/menu_sections.sql`, `scripts/test-phase5n.mjs`, `scripts/test-section-removal.mjs`, `scripts/test-section-removal-locks.mjs`, `scripts/verify-phase5n-removal.mjs`, `scripts/backup-complete-menu.mjs`.

Evidence: this report, `phase-5n-security-proposal.md`, `phase-5n-security-results.json`, `phase-5n-removal-rehearsal.json`, `phase-5n-removal-tests.json`, `phase-5n-removal-locks.json`, `phase-5n-removal-verification.json`; regenerated `phase-5j-checkout-results.json`. Private backup remains under Git-ignored `tmp/`; no secrets are included in reports.

Next action: review the working LOCAL category controls. Approve the separate atomic Add Product proposal only if that feature should proceed.
