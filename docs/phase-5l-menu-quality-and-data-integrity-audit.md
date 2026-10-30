# Phase 5L — Final LOCAL menu quality and data integrity audit

Audit date: 20 October 2026, Asia/Manila. **Database audit passed with quality/publication blockers; current browser audit incomplete because the website is stopped. Not ready for public checkout or deployment.**

## 1. Scope, method and limitations

This is a read-only audit. Only this report was created. No database writes, DDL, temporary tables, migrations, uploads, imports, product edits, orders, Auth changes, server starts, resets, hosted requests, deployment or Git operations were performed. Database queries used explicit READ ONLY transactions; role changes were transaction-local and rolled back. Existing local tooling was imported for its guarded read utilities only; mutating initialization/test entrypoints were not executed. A failed read query was corrected without changing the database.

Evidence reuse: reviewed existing Phase 5J/5K manifests, receipts, security results and source transcription; compared current records and bytes instead of repeating successful mutating tests. Original PDF and five new source-file hashes still match the recorded source evidence. Reinspected all five PDF derivative contact sheets (88 entries), all three Phase 5K before/after sheets (24 entries), all six original photo contact sheets, five new source originals, and relevant exceptional PDF page renders/embedded images. No images were regenerated. Thumbnail/contact-sheet inspection is not a calibrated color test or proof of recipe composition.

Docker Linux and core local Supabase services are running; DB/Auth/Storage report healthy. Optional vector log forwarding is restarting. The website/catalog at http://127.0.0.1:3002/api/catalog refused connection. Under read-only scope it was not restarted. Customer/admin live visual, responsive, cart and editor browser checks therefore cannot be freshly certified; prior Phase 5K browser results are explicitly historical evidence, not today's results.

The actual restricted local application login successfully connected, began a READ ONLY transaction, assumed its intended server role and called private.local_catalog(): 112 real database products returned, not eight mocks. The same read-only connection resolved the existing Table 5 QR to table number 5. All returned IDs/names/base prices/section names/availability matched direct database records. This confirms the backend catalog path; it does not prove a stopped web page is currently rendering that path. The startup script selects local live mode; normal unconfigured startup can still select mock mode and must not be confused with a successful live audit.

## 2. Exact reconciliation

143 total = 108 original records + 12 Phase 5J additions + 23 Phase 5K additions. Pistachio was restored, not inserted.

143 = 27 archived + 116 nonarchived.

116 = 112 customer-published/section-assigned + 4 unpublished unresolved identity holds.

112 = 88 PDF-derived records + 24 five-image-derived candidates = 88 + 23 new records + 1 restored Pistachio. These ID sets are disjoint. There is no mysterious extra duplicate entry in the section total.

| Measure / scope | Current count |
| --- | --- |
| All database products | 143 |
| Archived | 27 |
| Nonarchived | 116 |
| Available, nonarchived | 58 |
| Unavailable, nonarchived | 58 |
| Unavailable across all records (includes 27 archived) | 85 |
| Published customer catalog | 112 |
| Published available | 58 |
| Published unavailable (30 PDF holds + 24 new/restored) | 54 |
| Production-price approved (all records / published) | 0 / 0 |
| Pending approval, nonarchived / published | 116 / 112 |
| Products without section (27 archived + 4 holds) | 31 |
| PDF-derived published identities | 88 |
| Five-new-source identities (23 creations + restored existing ID) | 24 |
| Duplicate product UUIDs / shared section assignments per product | 0 / 0 |
| Duplicate normalized size / sweetness labels within product | 0 / 0 |
| Missing image metadata / missing image objects | 0 / 0 |
| Shared image paths / duplicate installed image SHA-256 groups | 0 / 0 |

All 16 section IDs are stable UUIDs, active, uniquely named/ordered; product FK to menu_sections exists. Seven broad categories remain Coffee, Non-coffee, Pastries, Sandwiches, Pasta, Meals, Add-ons. Sections are merchandising groupings, not replacement broad categories: e.g. hot Matcha is Non-coffee within Hot Coffee, matcha Egg Creme is Non-coffee within Egg Creme Series.

| Detailed section | Published | Available | Unavailable |
| --- | --- | --- | --- |
| Pasta | 4 | 0 | 4 |
| Cakes | 3 | 0 | 3 |
| Croissants / Sandwiches | 6 | 6 | 0 |
| Belgian Waffle | 6 | 6 | 0 |
| Pastries / Cookies | 19 | 15 | 4 |
| Egg Creme Series | 2 | 1 | 1 |
| Seasonal Drinks | 2 | 1 | 1 |
| Fruit Soda | 7 | 6 | 1 |
| Ice Blended | 8 | 1 | 7 |
| Non-Coffee | 5 | 2 | 3 |
| Iced Coffee | 13 | 11 | 2 |
| Hot Coffee | 11 | 9 | 2 |
| Signature Coffee | 2 | 0 | 2 |
| Meals | 13 | 0 | 13 |
| Croffles | 10 | 0 | 10 |
| Nachos | 1 | 0 | 1 |

### Names that repeat, but are not automatically duplicate identities

| Name | Record IDs / disposition | Interpretation |
| --- | --- | --- |
| Banana Bread | 33bb11eb-2728-5df2-8149-1534fd0988ae (archived); 3b82e1c4-f439-5303-bd99-8a3eabf43f2e (Pastries / Cookies) | Historical alternate retained; only one published |
| Banana Walnut Muffin | 5ee77d20-7307-597a-885b-2db339bcecd4 (archived); 61421626-5c2e-584e-8cf4-46b2a540e168 (Pastries / Cookies) | Historical alternate retained; only one published |
| Cold Brew | 99fe8426-0b70-579f-a482-cd2b190de4b8 (archived); 1ef7a313-d2b1-57f4-8d35-00a699b29dbb (Iced Coffee) | Historical alternate retained; only one published |
| Iced Latte | be3e0d03-8381-5e6a-9d8b-5abe6d97bae5 (unpublished hold); 476d25c5-8601-50ef-ab69-bae70e8358d2 (Iced Coffee) | Unresolved alternate held outside customer catalog |
| Spanish Latte | 4f3f934b-2a43-543c-8649-dbad40dbd649 (Iced Coffee); 56ef565d-b05a-5630-b9a5-e6c929b99f61 (Hot Coffee) | Separate hot/iced source entries; retain distinct IDs/options |
| Caramel Macchiato | d75160ac-ae11-5e95-b644-cb304a55ebb4 (Iced Coffee); d4187386-725e-5dbb-876c-776c3b80bbf0 (Hot Coffee) | Separate hot/iced source entries; retain distinct IDs/options |

Six repeated-name groups exist across all records; 2 repeat across the published catalog (Spanish Latte, Caramel Macchiato), both legitimate separate hot/iced entries. No confirmed duplicate sellable identity was found; unresolved alternates remain held. Identity must use UUID, section and source, not name alone.


### Four unresolved, nonarchived holds

| ID | Name | Status |
| --- | --- | --- |
| a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001 | Iced Nutella Latte | Unavailable; unapproved; no section; unpublished; retained ₱1 placeholder |
| be3e0d03-8381-5e6a-9d8b-5abe6d97bae5 | Iced Latte | Unavailable; unapproved; no section; unpublished; retained ₱1 placeholder |
| e887c173-01c8-5d37-8ee8-83770c8fec24 | nameless | Unavailable; unapproved; no section; unpublished; retained ₱1 placeholder |
| f49106e3-72b7-50bd-b7a0-92d6499a8c45 | Iced Biscoff Latte | Unavailable; unapproved; no section; unpublished; retained ₱1 placeholder |

These four IDs and their historical references were not renamed, merged or archived. All 27 archived IDs and all 112 published IDs appear in the appendices below. Restored Pistachio ID: 707e94a4-a96c-5b0b-912b-c432270243ce. The user's explicit presentation approval permits its new crop but is not price approval.

## 3. Prices, sizes and source correctness

Current 112 installed entries match their approved installation targets exactly for product name, broad category, base price, availability, archival state, and active size/sweetness IDs/labels/prices. Independently comparing the 88 current records with the recorded PDF transcription found zero base-price or active-size-price differences. The source PDF SHA-256 is unchanged (4d74c0d4255491bf4108fc66e6d878f3f1816445fcf4a873a8109bd1e2ea57d5); the earlier 15-page visual transcription was reused, with exceptional pages rechecked rather than re-transcribing every page. All five new originals were visually rechecked; printed prices match the 24 installed candidates. Full row evidence follows in Appendix A.

Four source-name differences are intentional staff-name preservation, not silent mistakes: Biscoff Milk → Biscoff Milk Grab (ef637cc2-d7d0-5467-ab81-53d7efe72384); Biscoff Latte → Iced Biscoff Latte with Caramel Drizzle (92f2c077-b2a0-58c1-aacb-24c9c90a0479); Iced Dark Mocha → Iced Dark Mocha with Whipped Cream (9141d87f-4def-51ab-9168-2c58e5c2ffb1); Iced White Mocha → Iced White Mocha with Whipped Cream (f09a166c-650b-5f5a-9f0a-56257a67f35f).

Published menu has 100 active size records, all matching source-supported choices; zero active sweetness choices. All-record totals: 128 active and 26 inactive sizes; historical inactive development choices are retained, not deleted or accidentally offered in the published catalog. New food candidates have no invented options. The four nonarchived ₱1 base-price records are the unpublished identity holds; no published product retains a ₱1 base price. No current price is independently owner-approved.

Owner decisions still needed:

- Peach Mango Soda: PDF prints 8oz ₱50 / 12oz ₱70, unlike six 16oz/22oz sodas. Preserved and unavailable, not silently normalized.
- Iced Caramel Macchiato: embedded page 12 clearly prints 8oz ₱115 / 12oz ₱130. Separate hot version is 8oz ₱100 / 12oz ₱115. Preserved, not merged.
- Cold Brew: PDF names Hazelnut, Vanilla and Almond but model currently offers sizes, not flavors; photo is Vanilla presentation. Owner must decide flavor modeling and image presentation; unavailable until resolved.
- Signature Coffee: Earvin's Brew prints 8oz ₱120 / 12oz ₱130 with Hot/Ice copy; The Super Charged prints 12oz ₱150 / 22oz ₱165. Temperature behavior remains unmodeled, unavailable.
- PDF descriptions include obvious copy anomalies (Milo/Biscoff description overlap, soda/fizzy copy on Ice Blended entries, hot text on an iced item). Source agreement is not endorsement of inaccurate marketing copy. Retain review holds and confirm final copy.
- Original Banana Bread versus chocolate-chip image, Banana Walnut Muffin versus P004 image, and Tiramisu Matcha identity remain owner presentation/identity decisions. No automatic correction was made.
- Five new sheets/posters verify printed candidate names/prices, not current stock, recipe, seating, portion guarantees or official present-day selling prices.

## 4. Photo audit

All 143 records have one mapped image and a present local private Storage object. No shared image paths or byte-identical images across product records were found. All 112 published image byte hashes match the final import manifests and generated derivatives. The other 31 images match their retained original provenance hashes. Private bucket: WebP only, 1,048,576-byte maximum; 143 objects, 7,689,782 bytes total, zero oversized or wrong-MIME objects. Hash checks establish mapping/integrity, not semantic approval of unresolved identities.

Photo grades for the 112 published entries (visual judgment at intended thumbnail size, not production approval): 75 Excellent; 1 Acceptable; 8 Improve; 28 Better source required. Archived/held original photographs were reviewed through the existing six original contact sheets; their technical preservation does not approve their identities for sale.

- Excellent: 75 original-photo entries excluding the poorly scaled hot Cappuccino. Generally sharp food/drink detail, intact original branding and acceptable color/compression at card size. No new or substituted logos found.
- Acceptable: Loaded Nachos. Source/product match and authentic sign preserved; tight crop excludes left price badge and lower promo text but trims the serving. Keep owner review.
- Improve: seven larger PDF crops (four pastas, three cakes) plus Cappuccino. Pasta plates are tightly cropped; cake cut-outs retain brown corner remnants. Cappuccino has excessive empty canvas and looks much smaller than other drinks despite adequate file dimensions.
- Better source: five small PDF crops below 300 px, ten Croffles, eleven rice meals and the two individual meal posters. Do not upscale or hallucinate detail to conceal quality limitations.

### All 12 previously flagged PDF crops

| Product / ID | Derivative dimensions | Finding |
| --- | --- | --- |
| Spaghetti / ec130dbd-82f6-5f88-b742-8b530d442787 | 508×508 | Usable thumbnail, but plate/corner framing needs improvement; request cleaner original |
| Carbonara / f0431f89-9690-5f9f-a940-747703255f26 | 496×496 | Usable thumbnail, but plate/corner framing needs improvement; request cleaner original |
| Pesto Pasta / 7482b214-742b-5dfc-92e7-3ed8697c7959 | 545×545 | Usable thumbnail, but plate/corner framing needs improvement; request cleaner original |
| Creamy Truffle / cb5b1ab6-059e-52b3-8d07-e818a9010e5b | 496×496 | Usable thumbnail, but plate/corner framing needs improvement; request cleaner original |
| Tiramisu / 4c6f7e96-8933-53d7-8c62-bd6d5d03ccca | 390×390 | Usable thumbnail, but plate/corner framing needs improvement; request cleaner original |
| Biscoff / 3b552860-5e1a-5618-a412-139442e6876d | 409×409 | Usable thumbnail, but plate/corner framing needs improvement; request cleaner original |
| Tiramisu Matcha / f8102dd3-2a3c-5e79-815d-a97a29598020 | 421×421 | Usable thumbnail, but plate/corner framing needs improvement; request cleaner original |
| Pistachio Cookie A La Mode / 58e85ceb-618c-53a8-b11c-e1ec88ff811c | 223×223 | Small/soft source, clipped/torn source border; request individual original |
| Dubai Chewy Chocolate / 908acfa1-7f3e-52ea-a1ff-75bb7cdf3c97 | 186×186 | Small/soft source, clipped/torn source border; request individual original |
| Iced Biscoff Matcha Latte / 940b7a0e-8e95-5429-8df0-96133f372e8d | 245×245 | Small/soft source, clipped/torn source border; request individual original |
| Earvin’s Brew / c962cfc9-5638-5473-8105-ce7662cf998c | 262×262 | Small/soft source, clipped/torn source border; request individual original |
| The Super Charged / 3e4f1a55-1b71-59e6-bb2a-ce30749079e5 | 272×272 | Small/soft source, clipped/torn source border; request individual original |

PDF crop directory: C:/Users/nico/Documents/Earvins-Brew-Website/generated-assets/menu-review/complete-menu/products/<product-id>.webp. Current public-facing image path pattern is /api/catalog-image/<product-id>; Storage mapping is products/<product-id>/main.webp. Before/after/source evidence links below are existing files, not regenerated audit output.

| Existing preview | Coverage |
| --- | --- |
| [PDF derivatives 1](C:/Users/nico/Documents/Earvins-Brew-Website/generated-assets/menu-review/complete-menu/derivatives-1.png) | Pasta, cakes, sandwiches, waffles |
| [PDF derivatives 2](C:/Users/nico/Documents/Earvins-Brew-Website/generated-assets/menu-review/complete-menu/derivatives-2.png) | Pastries, cookies, egg drinks |
| [PDF derivatives 3](C:/Users/nico/Documents/Earvins-Brew-Website/generated-assets/menu-review/complete-menu/derivatives-3.png) | Seasonal, soda, blended drinks |
| [PDF derivatives 4](C:/Users/nico/Documents/Earvins-Brew-Website/generated-assets/menu-review/complete-menu/derivatives-4.png) | Non-coffee, iced and hot coffee |
| [PDF derivatives 5](C:/Users/nico/Documents/Earvins-Brew-Website/generated-assets/menu-review/complete-menu/derivatives-5.png) | Remaining hot and signature coffee |
| [New-source before/after 1](C:/Users/nico/Documents/Earvins-Brew-Website/generated-assets/phase5k/before-after-1.png) | First eight Croffles |
| [New-source before/after 2](C:/Users/nico/Documents/Earvins-Brew-Website/generated-assets/phase5k/before-after-2.png) | Remaining Croffles and first six rice meals |
| [New-source before/after 3](C:/Users/nico/Documents/Earvins-Brew-Website/generated-assets/phase5k/before-after-3.png) | Remaining rice meals, Sausage, Inasal, Nachos |

New derivatives: C:/Users/nico/Documents/Earvins-Brew-Website/generated-assets/phase5k/<product-id>.webp. Full source-to-product/crop-coordinate/hash mapping remains in docs/phase-5k-plan.json. Ten Croffle derivatives have conspicuous rectangular white/transparent corner notches and low native detail; several rice plates/egg edges are cut by masks, with brown corner remnants. Sausage and Inasal derivatives have obvious circular missing areas where source price badges overlapped the dish. Better label-free individual originals are required; removing annotations cannot recover covered food. No fixes were attempted.

The old catalog_review.webpSha256 field is stale for 77 intentionally replaced images (76 Phase 5J existing-product replacements plus restored Pistachio). These bytes match the newer protected import manifests; all 31 unpublished original image hashes still match. This is legacy provenance, not evidence of 77 wrong images. Before transfer tooling uses this field as a current checksum, define/update a versioned authoritative checksum reference through a reviewed process; do not silently overwrite the historical provenance.

## 5. Customer and admin experience audit

Fresh browser audit is BLOCKED: localhost:3002 is not listening. No orders, Add actions, checkout requests, MFA enrollments or product saves were submitted. Existing UI source was inspected and prior verified browser evidence reused only where stated.

Customer source: live CatalogProvider reads /api/catalog, handles loading/reconnect errors and ETags; no mock fallback in LiveCatalogProvider. Menu uses All Products plus exact 16 sections, filters returned menuSection values in memory, and hides archived records. Sold-out products have disabled Add buttons; a valid server-resolved table QR is also required. Existing detail flow remains image-free, uses size IDs/prices and quantity, and notes are preserved by existing order snapshots. Static review and database totals do not substitute for fresh cart/checkout UI tests. Prior Phase 5K: all 16 filters/counts passed, no horizontal overflow at 375/768/1440, 17 checkout checks passed. None was rerun today because they would require a running website and/or writing test orders, even rollback fixtures.

Admin source: catalog uses authenticated Supabase queries, includes real product sizes/sweetness/images/sections, filter uses actual menu_section_id, combines search and archived mode, paginates 24 then Show more; All Products normally includes 116 nonarchived records (including the four unpublished holds), while section filters total 112. Archived mode selects 27 archived records, not extra customer menu products. Editor remains mounted across filter changes; section dropdown assigns existing DB sections. Current code retains Edit, availability, Archive/Restore, explicit complete-price confirmation inside Save and authenticated image replacement. No Add Product button is exposed to café staff; Developer creation remains protected RPC/operator functionality, not an invented new UI. No save, archive or availability action was exercised today.

Current database policies confirm products INSERT only is_developer(), UPDATE is_staff(), no product DELETE policy; section INSERT/UPDATE only developer. Staff guard reads current Auth ban/deletion and active role plus AAL2. All 14 public application tables have RLS enabled. Historical Phase 5K security evidence has 19 section checks; Phase 5I has 60 import checks. These are reused tests, not new mutation tests today. Read-only permission inspection is narrower than retesting all role transitions.

## 6. Security and deployment blockers

1. **Owner approval gate:** zero approved prices; public production checkout must remain disabled. The 58 available products intentionally work only through the explicitly authorized local-test channel. Production approval must never be inferred from availability. Current order-item price trigger is enabled and delegates to local_order_item_price, which requires approval OR the restricted local-login capability, a local-test order marker and protected manifest match. anon/authenticated/production guest role cannot execute local_catalog. Production migration directory contains no local login/capability provisioning. Current artifact boundary scan PASSED: no local DB password in build artifacts, no server config in browser chunks, no local provisioning in deployment traces. Do not deploy the local-only trigger/function overlay.
2. **Publication gap:** direct anon-role SELECT can read 116 nonarchived products, including all four unsectioned identity holds (none available). The local customer API correctly exposes only the 112 allowlisted entries, but product RLS and image-readable predicate do not encode that publication distinction. Private bucket does not mean all authenticated/anon-key object reads are forbidden. Before hosted transfer, approve a durable publication field/policy and intended preview-image permissions, or explicitly accept public visibility of held metadata. This is not payment/status authorization bypass and does not make holds orderable.
3. **Image quality:** repair notches/masks only from authentic originals; request better photographs for obscured meal posters, Croffles and small PDF crops. Keep unavailable/owner-review holds. Do not replace images during this audit.
4. **Local database exposure:** Docker publishes PostgreSQL 54322 on 0.0.0.0 and ::, not loopback. This does not prove internet reachability (firewall/network not tested), but local hardening remains outstanding. Separate approved, non-destructive binding procedure needed; no network changes made.
5. **Hosted compatibility not certified:** current catalog/image/admin endpoints are deliberately local-gated and use loopback Supabase configuration. They cannot be deployed unchanged by copying local environment/privileges. Hosted preflight, least-privilege pooler/TLS setup, distributed request controls, production image publication and activation controls still require separately approved work. No hosted inspection occurred here.
6. **Browser verification incomplete:** after an approved normal server start, rerun read-only customer/admin visual/filter/editor checks; defer order-submission regression until separately authorized. No claim of today's page responsiveness or checkout success.
7. **Source modeling:** resolve Cold Brew flavors, signature temperature, unusual sizes, four identity holds and description copy before sale. PDF/source-sheet match alone is not owner confirmation.

## 7. Business data preservation

Ten current full-table fingerprints match the verified Phase 5K preinstallation backup: orders (3), order_items (7), order_item_customizations (12), order_status_history (10), order_refunds (0), daily_queue_counters (4 rows), cafe_tables (8), user_roles (1), categories (7), auth.mfa_factors (2). Queue rows were compared byte-for-byte, not reset or recomputed. Zero duplicate (business_date, queue_number) pairs. All eight tables remain active. QR identifiers were included in the private full-row comparison and were not printed or regenerated.

Both Auth users retain the same IDs and all credential/account fields compared with the backup; only normal updated_at differs. MFA factor rows are byte-for-byte identical. No authentication sessions were created or renewed by this audit.

Original order IDs (no customer information):

- 61c1b260-a3e0-462a-a106-bf899b7a9d03
- 9ca59fe5-353a-4f0b-8a9e-019d0c5f0629
- c97ef513-5635-4b3c-9145-ef2f440fdd07

All 120 pre-Phase-5K product IDs were extracted from the backup COPY stream in memory and compared with current IDs: 120 preserved, zero missing, exactly 23 new. No database restore or temporary table was used. No images were missing, uploaded, restored or deleted during this audit. Original PDF and five new source images still have expected hashes. Existing private backup restoration was verified in Phase 5K; this audit checked its fingerprints rather than creating/restoring another database. A fresh backup should still be taken at the later authorized hosted-transition stage.

## 8. Validation status and exact next stage

Fresh PASSES: local health, real restricted-login READ ONLY catalog (112), Table 5 read-only resolution, 112 manifest field/option comparisons, 88 PDF transcription price/size comparisons, 112 current derivative hashes, 31 retained original-image hashes, 143 image objects/unique paths, original source hashes, exact section assignments, no option duplicates, RLS/price-trigger inspection, ten preservation fingerprints, Auth/MFA private comparison and artifact credential/local-capability boundary scan.

BLOCKED / NOT EXECUTED: current browser filters, responsive rendering, UI editor opening, image HTTP caching and cart/checkout calculation. Historical 375/768/1440 checks and image 304 tests are reused evidence only. Lint/typecheck/build were not repeated: this phase changes documentation only and prior Phase 5K passes remain recorded; no changed application code is being certified by a new build. SQL/security mutation suites were not rerun, because even rollback inserts violate this audit's no-write scope.

Recommended next stage: (1) user-authorized normal local website restart and read-only UI completion; (2) owner review of the explicit product/size/copy/photo holds below; (3) separately approve targeted image cleanup and production publication-policy design; (4) verify hosted-readiness and least-privilege production configuration without importing local-only capabilities; (5) obtain separate approval for hosted migrations/transfer/private deployment. Do not launch checkout simply by toggling availability on unapproved prices.

Only file created: docs/phase-5l-menu-quality-and-data-integrity-audit.md. No data or code corrections have been applied. Stop for review.

## Appendix A. All 112 published product IDs and evidence

Each row has one product ID and exactly one section. Price column is PHP base price; active size prices are full unit prices, not surcharges. A = locally available but production-unapproved; Hold = unavailable and production-unapproved. Photo grade is technical, not identity/owner approval. Image mapping for every row: products/<ID>/main.webp (private bucket); local derivative locations are given in section 4. New-source rows reference exact filenames in phase-5k-plan.json.

### Pasta

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Carbonara / f0431f89-9690-5f9f-a940-747703255f26 | ₱130.00 | None documented | Hold | PDF p1 | Improve |
| Creamy Truffle / cb5b1ab6-059e-52b3-8d07-e818a9010e5b | ₱190.00 | None documented | Hold | PDF p1 | Improve |
| Pesto Pasta / 7482b214-742b-5dfc-92e7-3ed8697c7959 | ₱150.00 | None documented | Hold | PDF p1 | Improve |
| Spaghetti / ec130dbd-82f6-5f88-b742-8b530d442787 | ₱100.00 | None documented | Hold | PDF p1 | Improve |
### Cakes

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Biscoff / 3b552860-5e1a-5618-a412-139442e6876d | ₱150.00 | None documented | Hold | PDF p2 | Improve |
| Tiramisu / 4c6f7e96-8933-53d7-8c62-bd6d5d03ccca | ₱120.00 | None documented | Hold | PDF p2 | Improve |
| Tiramisu Matcha / f8102dd3-2a3c-5e79-815d-a97a29598020 | ₱120.00 | None documented | Hold | PDF p2 | Improve |
### Croissants / Sandwiches

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Bacon & Cheese Croissant / dc69e67e-1485-5032-8078-06a0de88e0dc | ₱90.00 | None documented | A | PDF p3 | Excellent |
| Butter Croissant / 02900c7a-bfa7-54a0-952b-5a0eb78c3473 | ₱70.00 | None documented | A | PDF p3 | Excellent |
| Clubhouse / f418818d-9235-5c78-8a23-05f91dcf328a | ₱195.00 | None documented | A | PDF p3 | Excellent |
| Ham & Cheese Croissant / b15e69e3-6c70-51d6-ab07-c24be65f676d | ₱90.00 | None documented | A | PDF p3 | Excellent |
| Tuna Croissant / c58af6e8-4c45-506a-8750-3a9e2ca29227 | ₱90.00 | None documented | A | PDF p3 | Excellent |
| Tuna Sandwich / f6ee38fc-e97a-54f8-902a-91fa77aecd22 | ₱80.00 | None documented | A | PDF p3 | Excellent |
### Belgian Waffle

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Banana Walnut Waffle / 5703110e-c0e3-5237-88cf-57e86a5e242f | ₱110.00 | None documented | A | PDF p4 | Excellent |
| Biscoff Waffle / 44cc9120-d288-5064-ad3c-88f46aae49fc | ₱120.00 | None documented | A | PDF p4 | Excellent |
| Caramel Waffle / 18210a0e-a90e-55cd-8c1e-34c7023fa652 | ₱110.00 | None documented | A | PDF p4 | Excellent |
| Chocolate Chip Waffle / 3053d9cb-d800-5b7a-b6cc-456cc5ca5363 | ₱110.00 | None documented | A | PDF p4 | Excellent |
| Classic Waffle / 83bebe4f-3d66-5a6a-97a8-9803f4476874 | ₱100.00 | None documented | A | PDF p4 | Excellent |
| Nutella Waffle / 39124a1b-dee3-5ed8-a715-8d6da11a44f4 | ₱120.00 | None documented | A | PDF p4 | Excellent |
### Pastries / Cookies

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Banana Bread / 3b82e1c4-f439-5303-bd99-8a3eabf43f2e | ₱70.00 | None documented | Hold | PDF p5 | Excellent |
| Banana Walnut Muffin / 61421626-5c2e-584e-8cf4-46b2a540e168 | ₱70.00 | None documented | Hold | PDF p5 | Excellent |
| Bibingka / 9ac62468-c769-53f1-ad14-cad467e33da0 | ₱70.00 | None documented | A | PDF p5 | Excellent |
| Biscoff Cookie / 8c94637c-6da9-587f-b428-aa9200b5ab95 | ₱90.00 | None documented | A | PDF p7 | Excellent |
| Cheese Roll / eb624e04-d97e-58f0-b8d3-484eded882cc | ₱60.00 | None documented | A | PDF p5 | Excellent |
| Choco Muffin / bcd376c9-684b-5aa7-9988-d3d31fa11375 | ₱60.00 | None documented | A | PDF p5 | Excellent |
| Cinnamon Roll / 63a67de9-a7d8-53f1-ad08-4c6b6089df54 | ₱70.00 | None documented | A | PDF p5 | Excellent |
| Cookie A La Mode / adafb36f-6c3d-56d7-a123-e808ded4281d | ₱90.00 | None documented | A | PDF p5 | Excellent |
| Dubai Chewy Chocolate / 908acfa1-7f3e-52ea-a1ff-75bb7cdf3c97 | ₱120.00 | None documented | Hold | PDF p7 | Better source |
| Ensaymada / 114eb57a-9616-53bf-b995-6081377e5b91 | ₱70.00 | None documented | A | PDF p5 | Excellent |
| Matcha Cookie / 47260f63-3fac-56fe-bcab-4d73fcec78b0 | ₱80.00 | None documented | A | PDF p7 | Excellent |
| Nutella Cookie / 4cd9e27e-d1d7-5602-9e35-364d2559a104 | ₱90.00 | None documented | A | PDF p7 | Excellent |
| Pain Au Chocolat / 853b43ea-33ab-5b59-8c10-283a105821c7 | ₱60.00 | None documented | A | PDF p5 | Excellent |
| Pistachio Cookie / ee2f5d5e-354e-5016-8439-cc5d284751b8 | ₱105.00 | None documented | A | PDF p7 | Excellent |
| Pistachio Cookie A La Mode / 58e85ceb-618c-53a8-b11c-e1ec88ff811c | ₱120.00 | None documented | Hold | PDF p5 | Better source |
| Red Velvet Cookies / ea46b70d-d07f-558c-a856-ac3463dfa559 | ₱60.00 | None documented | A | PDF p5 | Excellent |
| Smore’s Cookie / 21a8bd7a-fee7-591b-9cb7-8d0b6e2954f3 | ₱90.00 | None documented | A | PDF p7 | Excellent |
| Ube White Choco / 0679f6ac-1c99-55eb-8f4e-3bf356fb527b | ₱90.00 | None documented | A | PDF p7 | Excellent |
| White Choco Cookies / 178b61b6-3d12-5ef1-b092-460fba6caf5e | ₱60.00 | None documented | A | PDF p5 | Excellent |
### Egg Creme Series

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Matcha Egg Creme / fa152e68-a90d-5257-84a8-958b4a43da5f | ₱100.00 | 16oz ₱100.00; 22oz ₱120.00 | A | PDF p6 | Excellent |
| Vietnamese Egg Coffee / a822905e-4947-5fb8-bde0-f2a98d3eda64 | ₱80.00 | 16oz ₱80.00; 22oz ₱100.00 | Hold | PDF p6 | Excellent |
### Seasonal Drinks

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Ube Latte / 5834cb3b-95ff-5060-9bb0-6fc906802f10 | ₱100.00 | 16oz ₱100.00; 22oz ₱120.00 | Hold | PDF p8 | Excellent |
| Ube Milk / 4957b26b-d384-53eb-b806-915283508beb | ₱80.00 | 16oz ₱80.00; 22oz ₱100.00 | A | PDF p8 | Excellent |
### Fruit Soda

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Blueberry Soda / 66053a74-f246-562e-b42c-7d71c854b58f | ₱50.00 | 16oz ₱50.00; 22oz ₱70.00 | A | PDF p9 | Excellent |
| Green Apple Soda / d2ae8eac-ab73-5326-ab7f-914859a6f106 | ₱50.00 | 16oz ₱50.00; 22oz ₱70.00 | A | PDF p9 | Excellent |
| Lemon Fruit Soda / 625a47a0-5a04-5415-9c81-567063aa9ea1 | ₱50.00 | 16oz ₱50.00; 22oz ₱70.00 | A | PDF p9 | Excellent |
| Lychee Soda / a196159c-5af5-528c-a811-775ab2b3f6a4 | ₱50.00 | 16oz ₱50.00; 22oz ₱70.00 | A | PDF p9 | Excellent |
| Mango Soda / bc89c586-7a31-511e-a564-e0747960dd92 | ₱50.00 | 16oz ₱50.00; 22oz ₱70.00 | A | PDF p9 | Excellent |
| Peach Mango Soda / aeca5523-4714-5b2e-91e2-2d2655e055d3 | ₱50.00 | 8oz ₱50.00; 12oz ₱70.00 | Hold | PDF p9 | Excellent |
| Strawberry Soda / b87b8acd-ed1f-5b9c-8397-c1e27643bd28 | ₱50.00 | 16oz ₱50.00; 22oz ₱70.00 | A | PDF p9 | Excellent |
### Ice Blended

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Blueberry Yogurt Frost / f4bf46e7-062b-5c0a-8b9d-595c8820bbe9 | ₱120.00 | 16oz ₱120.00; 22oz ₱140.00 | Hold | PDF p10 | Excellent |
| Cookies & Cream Frost / 1d7481c0-8506-5794-8277-feb064a42310 | ₱120.00 | 16oz ₱120.00; 22oz ₱140.00 | Hold | PDF p10 | Excellent |
| Dark Mocha Frost / 2f47df16-bfb4-50b9-8668-d57fcc7ba5cc | ₱120.00 | 16oz ₱120.00; 22oz ₱140.00 | Hold | PDF p10 | Excellent |
| Java Chip Frost / d0b83871-2c87-5c3c-88be-700b92a18259 | ₱120.00 | 16oz ₱120.00; 22oz ₱140.00 | Hold | PDF p10 | Excellent |
| Matcha Frost / 1a8c301c-3adc-587b-8b4a-c5c020e3b621 | ₱115.00 | 16oz ₱115.00; 22oz ₱130.00 | Hold | PDF p10 | Excellent |
| Mixed Berries Yogurt Frost / 5736d6fa-8f1f-550e-baaa-1ef77fe8232d | ₱120.00 | 16oz ₱120.00; 22oz ₱140.00 | Hold | PDF p10 | Excellent |
| Nutty Choco Frost / 1f653470-df05-5fa4-90c3-b270c9487049 | ₱120.00 | 16oz ₱120.00; 22oz ₱140.00 | A | PDF p10 | Excellent |
| Strawberries & Cream Frost / 0f980f99-8c9b-532e-a5c6-aa319498297c | ₱120.00 | 16oz ₱120.00; 22oz ₱140.00 | Hold | PDF p10 | Excellent |
### Non-Coffee

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Biscoff Milk Grab / ef637cc2-d7d0-5467-ab81-53d7efe72384 | ₱110.00 | 16oz ₱110.00; 22oz ₱120.00 | A | PDF p11 | Excellent |
| Iced Biscoff Matcha Latte / 940b7a0e-8e95-5429-8df0-96133f372e8d | ₱120.00 | 16oz ₱120.00; 22oz ₱140.00 | Hold | PDF p11 | Better source |
| Iced Matcha Latte / e6970f60-383f-5247-9129-6f1bba4289ce | ₱110.00 | 16oz ₱110.00; 22oz ₱120.00 | Hold | PDF p11 | Excellent |
| Milo Dinosaur / 3ea559cf-54e8-5b89-a9cb-21fecf282dc9 | ₱90.00 | 16oz ₱90.00; 22oz ₱100.00 | Hold | PDF p11 | Excellent |
| Strawberries & Matcha Latte / 887c699f-1e7a-574e-8d72-b4840ec137f7 | ₱115.00 | 16oz ₱115.00; 22oz ₱130.00 | A | PDF p11 | Excellent |
### Iced Coffee

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Caramel Macchiato / d75160ac-ae11-5e95-b644-cb304a55ebb4 | ₱115.00 | 8oz ₱115.00; 12oz ₱130.00 | Hold | PDF p12 | Excellent |
| Cold Brew / 1ef7a313-d2b1-57f4-8d35-00a699b29dbb | ₱95.00 | 16oz ₱95.00; 22oz ₱105.00 | Hold | PDF p13 | Excellent |
| Iced Americano / d3b4f94f-44a4-5dc4-a63a-f099cd4b2c21 | ₱90.00 | 16oz ₱90.00; 22oz ₱100.00 | A | PDF p13 | Excellent |
| Iced Biscoff Latte with Caramel Drizzle / 92f2c077-b2a0-58c1-aacb-24c9c90a0479 | ₱120.00 | 16oz ₱120.00; 22oz ₱140.00 | A | PDF p12 | Excellent |
| Iced Cappuccino / fe0dc64a-dc70-5c87-bfb7-85c5a774e80d | ₱105.00 | 16oz ₱105.00; 22oz ₱115.00 | A | PDF p13 | Excellent |
| Iced Dark Mocha with Whipped Cream / 9141d87f-4def-51ab-9168-2c58e5c2ffb1 | ₱115.00 | 16oz ₱115.00; 22oz ₱130.00 | A | PDF p13 | Excellent |
| Iced Hazelnut Latte / 75deef4e-8e7b-5a40-a626-0c0ee4978372 | ₱115.00 | 16oz ₱115.00; 22oz ₱130.00 | A | PDF p12 | Excellent |
| Iced Latte / 476d25c5-8601-50ef-ab69-bae70e8358d2 | ₱110.00 | 16oz ₱110.00; 22oz ₱120.00 | A | PDF p13 | Excellent |
| Iced Seasalt Latte / 7068c125-6187-5350-891f-8443e27107ad | ₱115.00 | 16oz ₱115.00; 22oz ₱130.00 | A | PDF p12 | Excellent |
| Iced Vietnamese Latte / 2ae30bc6-9ab6-52e3-bdc4-8c96b7f947d8 | ₱115.00 | 16oz ₱115.00; 22oz ₱130.00 | A | PDF p12 | Excellent |
| Iced White Mocha with Whipped Cream / f09a166c-650b-5f5a-9f0a-56257a67f35f | ₱115.00 | 16oz ₱115.00; 22oz ₱130.00 | A | PDF p13 | Excellent |
| Nutella Latte / a804510d-7534-5b34-86de-a296f18b9521 | ₱120.00 | 16oz ₱120.00; 22oz ₱140.00 | A | PDF p12 | Excellent |
| Spanish Latte / 4f3f934b-2a43-543c-8649-dbad40dbd649 | ₱115.00 | 16oz ₱115.00; 22oz ₱130.00 | A | PDF p12 | Excellent |
### Hot Coffee

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Americano / 295c8234-5ad4-5661-b428-3a20c6152969 | ₱105.00 | 8oz ₱105.00; 12oz ₱120.00 | Hold | PDF p14 | Excellent |
| Cappuccino / 43236afc-76f9-5b98-b054-8b078e24d97d | ₱110.00 | 8oz ₱110.00; 12oz ₱125.00 | A | PDF p14 | Improve |
| Caramel Macchiato / d4187386-725e-5dbb-876c-776c3b80bbf0 | ₱100.00 | 8oz ₱100.00; 12oz ₱115.00 | A | PDF p14 | Excellent |
| Dark Mocha / 68c6d5a2-1256-516a-936d-00c7027b5843 | ₱100.00 | 8oz ₱100.00; 12oz ₱115.00 | A | PDF p14 | Excellent |
| Hazelnut Latte / 1ac6dbaf-54f9-54b3-b8bb-258c3e36f152 | ₱100.00 | 8oz ₱100.00; 12oz ₱115.00 | A | PDF p14 | Excellent |
| Latte / b066327f-0090-56d2-b9c8-354e9c9ded5f | ₱90.00 | 8oz ₱90.00; 12oz ₱100.00 | A | PDF p14 | Excellent |
| Matcha Latte / 3889ff5f-d9cb-5cc1-858b-fc120f04b77e | ₱90.00 | 8oz ₱90.00; 12oz ₱110.00 | Hold | PDF p14 | Excellent |
| Sea Salt Latte / 0e1d57c4-7392-59d4-940e-6d55267222f2 | ₱100.00 | 8oz ₱100.00; 12oz ₱115.00 | A | PDF p14 | Excellent |
| Spanish Latte / 56ef565d-b05a-5630-b9a5-e6c929b99f61 | ₱100.00 | 8oz ₱100.00; 12oz ₱115.00 | A | PDF p14 | Excellent |
| Vietnamese Latte / e88e0ae3-1cd6-516b-bcfa-014c54c4edca | ₱100.00 | 8oz ₱100.00; 12oz ₱115.00 | A | PDF p14 | Excellent |
| White Mocha / 3c13ec5d-2835-55b6-aac9-ae68b2e9e3cd | ₱100.00 | 8oz ₱100.00; 12oz ₱115.00 | A | PDF p14 | Excellent |
### Signature Coffee

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Earvin’s Brew / c962cfc9-5638-5473-8105-ce7662cf998c | ₱120.00 | 8oz ₱120.00; 12oz ₱130.00 | Hold | PDF p15 | Better source |
| The Super Charged / 3e4f1a55-1b71-59e6-bb2a-ce30749079e5 | ₱150.00 | 12oz ₱150.00; 22oz ₱165.00 | Hold | PDF p15 | Better source |
### Meals

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Chicken Katsu & Egg / 2fb92697-ddf5-5c81-86a0-2fc827c68a70 | ₱129.00 | None documented | Hold | Rice Meals.jpg | Better source |
| Daing na Bangus & Egg / 80056f8e-3207-5133-8e7b-f7590b710c50 | ₱129.00 | None documented | Hold | Rice Meals.jpg | Better source |
| EJ's Inasal Meal / 76aa23c8-db23-5e4d-8323-de93836b5fad | ₱129.00 | None documented | Hold | Ej's Inasal Meal.jpg | Better source |
| Embutido & Egg / 5a0d9709-2f3b-5886-83a0-431f1a1c986d | ₱99.00 | None documented | Hold | Rice Meals.jpg | Better source |
| Ham & Egg / 76aab082-1dbd-54aa-85c4-661f6092e689 | ₱99.00 | None documented | Hold | Rice Meals.jpg | Better source |
| Hotdog & Egg / 3de0afc1-b21b-5b44-81f1-649625f0c015 | ₱99.00 | None documented | Hold | Rice Meals.jpg | Better source |
| Longganisa & Egg / 22f3b7c0-46cb-5a3a-82e1-4ce9acbee003 | ₱99.00 | None documented | Hold | Rice Meals.jpg | Better source |
| Sausage Meal / 1ff9d393-e6cf-5e36-870b-7a54b03cc982 | ₱119.00 | None documented | Hold | Sausage Meal.jpg | Better source |
| Sisig & Egg / 16560a09-4900-5ac3-84d4-3730342de4c7 | ₱119.00 | None documented | Hold | Rice Meals.jpg | Better source |
| Spam & Egg / f67f8a65-b31b-594c-8e21-67686c0f3450 | ₱119.00 | None documented | Hold | Rice Meals.jpg | Better source |
| Tapa & Egg / e485d6bd-5eac-5e8e-800c-ef771a85c4ef | ₱129.00 | None documented | Hold | Rice Meals.jpg | Better source |
| Thick Bacon & Egg / ca3d1fbb-9338-59ca-8830-cb4b2c6b9441 | ₱119.00 | None documented | Hold | Rice Meals.jpg | Better source |
| Tocino & Egg / 06d829c4-6a65-54af-88c1-44efc4c51fc1 | ₱99.00 | None documented | Hold | Rice Meals.jpg | Better source |
### Croffles

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Biscoff Croffle / f9387999-3975-5674-8557-9e605979eb4e | ₱120.00 | None documented | Hold | croffle.jpg | Better source |
| Blueberry Croffle / e1b07ec5-7f70-5bd8-8fbe-b99f89dc4da3 | ₱120.00 | None documented | Hold | croffle.jpg | Better source |
| Chocolate Croffle / 2514a230-ad18-5384-8893-1e1594af57dc | ₱110.00 | None documented | Hold | croffle.jpg | Better source |
| Classic Croffle / fc9de43c-0819-5b89-8a80-e1a735bfe63a | ₱80.00 | None documented | Hold | croffle.jpg | Better source |
| Cookies N Cream Croffle / 486dc298-642e-5342-8380-4316a7e9a67e | ₱120.00 | None documented | Hold | croffle.jpg | Better source |
| Matcha Croffle / 088704d3-5df5-5909-84be-1d808cc0048d | ₱110.00 | None documented | Hold | croffle.jpg | Better source |
| Nutella Croffle / ac37b113-8dee-5a3c-8338-d39b00ca90e5 | ₱120.00 | None documented | Hold | croffle.jpg | Better source |
| Pistachio Croffle / 707e94a4-a96c-5b0b-912b-c432270243ce | ₱120.00 | None documented | Hold | croffle.jpg | Better source |
| Strawberry Croffle / 00b3c178-8f3b-5574-8587-f7ef2dcc9eae | ₱120.00 | None documented | Hold | croffle.jpg | Better source |
| Sugar Croffle / dae58e8e-1e06-544f-8f89-dddca57f6165 | ₱90.00 | None documented | Hold | croffle.jpg | Better source |
### Nachos

| Product / ID | Base | Active size prices | State | Source | Photo |
| --- | --- | --- | --- | --- | --- |
| Loaded Nachos / cf97554d-db58-5d44-8b5d-70e21c6d8a77 | ₱220.00 | None documented | Hold | Loaded Nachos.jpg | Acceptable |

## Appendix B. All 31 unpublished records

Archived records are historical catalog entries, not pending deletions. Four nonarchived identity holds remain outside the customer allowlist. Each retained image uses products/<ID>/main.webp and matched its original stored provenance SHA-256. Original source photo contact sheets 1–6 remain under generated-assets/menu-review/ and were visually reviewed; presentation variants are not approved distinct sellable products.

| Product / ID | Disposition |
| --- | --- |
| Banana Bread / 33bb11eb-2728-5df2-8149-1534fd0988ae | Archived; unavailable; unapproved |
| Banana Walnut Muffin / 5ee77d20-7307-597a-885b-2db339bcecd4 | Archived; unavailable; unapproved |
| Blended Coffee Jelly / 6616d2ae-a2f1-535f-866b-dda62ec05bbf | Archived; unavailable; unapproved |
| Blueberry Muffin / 37723044-a5b6-5f22-b024-66ebe13ad567 | Archived; unavailable; unapproved |
| Chocolate Chip Cookie / 3c800bba-6e18-52ef-a796-5a7719842954 | Archived; unavailable; unapproved |
| Chocolate Chip Muffin / 0929be57-0394-5eff-9758-945c5ceb89a3 | Archived; unavailable; unapproved |
| Cold Brew / 99fe8426-0b70-579f-a482-cd2b190de4b8 | Archived; unavailable; unapproved |
| Cucumber Soda / 22b57b4c-87d6-5fa7-8290-36b3bfc9a595 | Archived; unavailable; unapproved |
| Double Chocolate Cookie — photo P028 (presentation review) / 90d3af9f-720c-5ee7-9cec-aad3026d5562 | Archived; unavailable; unapproved |
| Double Chocolate Cookie — photo P029 (presentation review) / dc396669-5c7f-5214-bd37-3d86f2633e17 | Archived; unavailable; unapproved |
| Double Chocolate Muffin / 0a995bc3-5333-52b0-9847-ee68d19a9900 | Archived; unavailable; unapproved |
| Dubai Brownie — photo P031 (presentation review) / f97f3a78-b39e-531c-9f5e-2c5b2ff768b6 | Archived; unavailable; unapproved |
| Dubai Brownie — photo P032 (presentation review) / 0b3b5495-67c9-5efd-8acd-c786c22db91f | Archived; unavailable; unapproved |
| Grilled Cheese / aa1f211c-bff5-5db5-9ee5-de429ab71c67 | Archived; unavailable; unapproved |
| Grilled Ham and Cheese / 0d41054d-578b-5991-9b59-c1b3e513d9ac | Archived; unavailable; unapproved |
| Iced Biscoff Latte / f49106e3-72b7-50bd-b7a0-92d6499a8c45 | Identity hold; nonarchived; unavailable; unapproved |
| Iced Biscoff Latte — photo P054 (presentation review) / 49ff108d-dd14-5657-b93e-3e4b171c13c2 | Archived; unavailable; unapproved |
| Iced Cappuccino — photo P057 (presentation review) / c36ac7f1-d6f3-5cb6-b7d4-0040fb08f4db | Archived; unavailable; unapproved |
| Iced Caramel Macchiato — photo P059 (presentation review) / 69c4bb5a-2e35-56b3-a268-6d4c25fbbbdb | Archived; unavailable; unapproved |
| Iced Coffee Jelly / 64a2c83c-c3d1-5f19-9303-765b3a24893b | Archived; unavailable; unapproved |
| Iced Dark Mocha — photo P061 (presentation review) / 574bfb9c-911f-5e7d-b4ea-5c5354275414 | Archived; unavailable; unapproved |
| Iced Latte / be3e0d03-8381-5e6a-9d8b-5abe6d97bae5 | Identity hold; nonarchived; unavailable; unapproved |
| Iced Nutella Latte / a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001 | Identity hold; nonarchived; unavailable; unapproved |
| Iced Nutella Latte — photo P069 (presentation review) / 424209d6-4699-5aaf-8d0e-7b99a1bafc47 | Archived; unavailable; unapproved |
| Matcha Cake / a07f59be-3816-5e02-9a84-78281b65f684 | Archived; unavailable; unapproved |
| nameless / e887c173-01c8-5d37-8ee8-83770c8fec24 | Identity hold; nonarchived; unavailable; unapproved |
| Pistachio Cake / 0b4aa158-903e-5150-a37f-93a7329439eb | Archived; unavailable; unapproved |
| Red Muffin / b326f8cf-ed43-51a8-81f0-61c6fa34e0d7 | Archived; unavailable; unapproved |
| Red Velvet Muffin — identity review / 36d61296-a258-51ae-a891-0993618ee3fa | Archived; unavailable; unapproved |
| Strawberry Muffin / 3a33799e-bb40-5da8-9340-91daeaa3d91d | Archived; unavailable; unapproved |
| Vietnamese Coconut Latte / 6d978e25-dd49-5c93-8d54-0170508efc95 | Archived; unavailable; unapproved |

