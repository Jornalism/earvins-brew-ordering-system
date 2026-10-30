# Phase 5K — LOCAL installation results

Completed 18 October 2026. No hosted operations, deployment, Git writes, account creation, MFA resets or database resets.

## Installed state

Migration `20261018001000_menu_sections.sql` applied locally. Seven broad categories remain unchanged; sixteen detailed menu sections are separate, protected data. Existing 88 menu entries were mapped, 23 products created and the existing Pistachio Croffle restored: 112 published menu entries. Four unresolved identity holds remain separately unpublished. Database totals: 143 products, 116 nonarchived, 27 archived; 143 image metadata records and 143 Storage objects, no orphan objects.

| Section | Products | Available |
| --- | ---: | ---: |
| Pasta | 4 | 0 |
| Cakes | 3 | 0 |
| Croissants / Sandwiches | 6 | 6 |
| Belgian Waffle | 6 | 6 |
| Pastries / Cookies | 19 | 15 |
| Egg Creme Series | 2 | 1 |
| Seasonal Drinks | 2 | 1 |
| Fruit Soda | 7 | 6 |
| Ice Blended | 8 | 1 |
| Non-Coffee | 5 | 2 |
| Iced Coffee | 13 | 11 |
| Hot Coffee | 11 | 9 |
| Signature Coffee | 2 | 0 |
| Meals | 13 | 0 |
| Croffles | 10 | 0 |
| Nachos | 1 | 0 |
| Total | 112 | 58 |

All 23 new products and the restored Pistachio remain unavailable and production-price unapproved. Prices derive from supplied source sheets, not independent owner approval. No unsupported sizes, sweetness or descriptions were invented. Pistachio retains ID `707e94a4-a96c-5b0b-912b-c432270243ce`; its changed presentation was explicitly approved by the user. Old photo remains in the verified backup.

## Images

24 authentic derivatives generated and uploaded using the existing Developer AAL2 session, ordinary authenticated Storage requests, no signed-upload delegation. Downloads matched derivative SHA-256 hashes. Total derivative bytes: 675,272; each WebP is below 1 MiB. Original source hashes unchanged. Mapping, crop coordinates and hashes: `phase-5k-plan.json`. Before/after sheets: `../generated-assets/phase5k/before-after-1.png`, `before-after-2.png`, `before-after-3.png`.

Quality limitations: the 21 sheet crops have limited native resolution; no artificial detail or upscaling was invented. Source price badges obscure portions of two individual meal posters; masking removes annotations without reconstructing hidden food. Croffle source-edge/background remnants merit owner presentation review. Better original individual product photographs are recommended before launch. These candidates remain unavailable pending review.

## Verification

- Migration/security tests: 19 passed, rollback preservation verified. Developer MFA section creation, café-admin assignment, no café-admin section/product creation or permanent deletion; stale, invalid/inactive sections, anonymous, AAL1, banned, deleted and role-revoked operations denied.
- Existing catalog-import SQL security suite: 60 checks passed; rollback fixtures, existing data preserved.
- Installed-menu checkout suite: 17 passed, including authoritative size pricing, ownership, idempotency, malformed selections, unavailable/held/archived products, production unapproved-price rejection, HTTP price/origin/ownership denial. Successful DB orders were rollback fixtures, not permanent orders. No claim of a new complete payment-to-pickup browser simulation in this phase.
- Full candidate import rehearsed and rolled back before installation. Actual import idempotent retry succeeded before section assignment. Later staff/section changes intentionally make old pinned manifests stale; do not blindly replay old import plans.
- All sixteen customer section counts and all sixteen admin section counts matched the database through actual browser interactions. Iced Coffee + search Latte returned seven products. Editor received focus, remained mounted when filter switched, saved Chicken Katsu without production approval, and displayed Product saved.
- Customer and admin measured at 375, 768 and 1440 px: document widths did not exceed viewport. No broken visible customer images. Existing styles, logo and fonts retained. UI checks used the browser connector, not 25 browser instances or a load test.
- Image delivery: three conditional requests returned 304; updated image version/hash mapping verified.
- Final lint and TypeScript checks passed. Production build passed. Local-only credential-boundary check was included in the verification sequence.

Evidence: `phase-5k-security-results.json`, `phase-5k-migration-rehearsal.json`, `phase-5k-import-rehearsal.json`, `phase-5k-installation.json`, `phase-5k-verification.json`, existing `phase-5i-sql-results.json` and `phase-5j-checkout-results.json`.

## Preservation and recovery

Fresh backup pointer: `../tmp/phase5k-backup-current.json`. Full database, role inventory and Storage archive restored and compared in a disposable PG17 container with no network/ports before installation; disposable restore container removed. Backup directory is private and Git-ignored.

All 120 preexisting product IDs preserved. 119 existing products differ only by intended section/version fields; Pistachio has the authorized restoration/photo/price changes. Ten protected table fingerprints match, covering original three orders and snapshots, audit/refunds, queue counters, eight tables, roles, categories and MFA factors. Both Auth user identities and credential fields remain unchanged; only normal Auth updated_at timestamps changed during session refresh. No security triggers were disabled.

Prefer a reviewed forward correction. Before any rollback export new product/image/section mappings and take a fresh backup. Roll application code back first; restoring the prior local catalog function and removing section wrappers/trigger/FK/column/table requires explicit approval and dependency review. Do not automatically restore an entire old database, delete new products, delete image objects or reset queue counters. The verified preinstallation backup preserves original photos and historical data.

## Changed files

Application: `src/lib/menu-sections.ts`, `src/lib/menu.ts`, `src/app/menu/page.tsx`, `src/components/admin/category-filters.tsx`, `src/components/admin/live-admin.tsx`, `src/components/admin/atomic-product-editor.tsx`, `src/lib/admin/server.ts`.

Database: `supabase/migrations/20261018001000_menu_sections.sql`, `supabase/local-only/menu-section-catalog.sql`, `supabase/tests/menu_sections.sql`. Previously applied migrations were not edited.

Tooling: `scripts/backup-complete-menu.mjs`, `scripts/test-menu-sections.mjs`, `scripts/prepare-phase5k.mjs`, `scripts/stage-phase5k.mjs`, `scripts/serve-phase5k.mjs`, `scripts/verify-phase5k.mjs`.

Generated records: the eight phase-5k JSON/Markdown files listed above including this report, regenerated existing SQL/checkout result JSON, 24 WebPs and three before/after previews under `generated-assets/phase5k/`; private backup, staging and installation journal under ignored `tmp/`.

## Owner review and next steps

Confirm actual selling prices/options and product presentation before explicitly approving prices and enabling new items. Existing unresolved Iced Latte, Iced Nutella Latte, Iced Biscoff Latte and nameless identity holds remain unchanged. Existing unavailable PDF entries remain unavailable. Section-definition management is through the protected Developer RPC; normal staff editor assigns existing sections. This phase adds no section-creation dashboard redesign.

Local website: http://127.0.0.1:3002/menu ; admin: http://127.0.0.1:3002/admin/products . Customer Table 5 QR uses the existing database-generated identifier. Public production checkout remains blocked by unchanged approval protections. No hosted readiness or Workers deployment is asserted by these local results.
