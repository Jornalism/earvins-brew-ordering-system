# Phase 4B.2 - real-menu source analysis and local preparation

> Historical review, superseded by Phase 4B.3 in `docs/complete-menu-source-review.md`. The primary folder is the complete menu image collection per owner clarification. The active proposal now has 96 candidates, two excluded previous candidates and three unassigned photos; the prior 98 count below is retained for audit, not current catalog approval.

## Outcome and limits

**98 review candidates, not 98 verified current menu products.** The supplied material does not establish an official complete priced cafe menu. No product/table records were created, no images uploaded, no frontend connected and no new database grants or migrations applied.

The candidate catalog is deliberately blocked from import. Every approved price remains null. Missing values are unknown, not zero, free, unavailable or an invented default. Visible design values are recorded as observations pending owner approval. Product names mostly derive from filenames plus visual inspection, not printed product-name labels on the photos.

## Source discovery and visual review

Recursively inspected:

- Project `references/`, including `references/product-images/`.
- `C:/Users/nico/Downloads/grab menu all images/`, including its nested `grab menu images/`.
- The eight currently used `public/images/products/` files for copy/mapping comparison.

Inventoried and hashed **256 files** across those roots. Each product source folder contains **118 image files** plus `.DS_Store`. The Downloads and reference image collections have the same 118 file contents; duplicate copies do not enlarge the menu. There are **114 distinct product-image contents** after exact/pixel duplicate grouping. All 114 were visually reviewed on six numbered contact sheets; ambiguous examples were also inspected at full size. The 114 image contents were grouped into **97 tentative photo-derived product candidates**, plus one design-only Pasta candidate = **98**. The group count may change when the owner resolves ambiguous recipes/labels.

Also visually reviewed the approved customer and admin composite PNGs, all **seven PDF pages**, and all **seven PNG entries inside the ZIP**. ZIP entries are reference designs, not reusable source code. `User.png` and `user.png` are distinct ZIP entries; generated extraction uses numbered filenames so Windows case-insensitivity does not overwrite either. The original ZIP is unchanged. The PDF/ZIP repeat Vietnamese Coffee layout samples rather than provide additional distinct products. All originals were rehashed after processing; all 256 hashes match the inventory.

Review artifacts are in `generated-assets/menu-review/`: contact sheets, numbered PDF renders, numbered extracted ZIP images, original-source hash inventory, WebP derivatives and two original-versus-WebP quality sheets. Only this generated subtree is newly Git-ignored; no Git command writes were performed.

### Exact duplicates within each 118-image collection

| Same bytes/pixels | Treatment |
| --- | --- |
| `banana muffin.png` / `walnut muffin.png` | One image, conflicting flavor names. No second Walnut Muffin created solely from this copy. |
| `bibingka.png` / `bibingka 2.png` | One image/product candidate. |
| `Iced caramel macchiato delight.png` / `Iced caramel macchiato delight (1).png` | One image candidate; alternate JPEG grouped separately as another asset for the same proposed product. |
| `Iced sea salt latte close-up.png` / `Iced sea salt latte close-up (1).png` | One image candidate. |

Separate image hashes do not prove separate products. Alternate Americano/latte/Nutella/Biscoff/drizzle photos, updated cookie photos and compressed copies are tentatively grouped. The TSV records each decision and every visual observation; JSON retains all source paths and hashes. No automatic perceptual hash merges were allowed to erase possible recipe differences.

### Significant visual problems and unresolved identities

- `cookies and cream croffle.jpg` depicts an iced drink, **not a croffle**. It is quarantined as a product-image assignment; its filename-only Cookies and Cream Croffle candidate needs confirmation.
- `red velvet muffin.png` looks like a dark berry muffin rather than the red muffin in `red muffin.png`. P099 is quarantined; grouping it with Red Velvet Muffin is provisional, not an approved substitution.
- `Untitled design.png` is a hot foamy drink resembling the cappuccino source. It has no usable product name; grouped provisionally with Hot Cappuccino, never named “Untitled design” as a product.
- `banana muffin.png` and `walnut muffin.png` are identical, while `banana walnut muffin.png` is a different photo. Recipes and the number of actual muffin products need confirmation.
- Ube Latte versus Ube Milk, Chocolate Muffin versus Double Chocolate Muffin, and iced versus blended Coffee Jelly remain separate proposed candidates until recipe differences are confirmed.
- Whipped/no-whip photo variants do **not** establish selectable toppings, surcharges or free customizations. A hot paper cup does not establish an ounce size. Images cannot certify ingredients, allergens, stock or coffee content.

## Categories, prices and source-supported options

The PDF menu explicitly shows all seven existing category labels: **Coffee, Non-coffee, Pastries, Sandwiches, Pasta, Meals, Add-ons**. The approved customer composite shows five labels (Coffee, Non-coffee, Pastries, Sandwiches, Meals); it includes a Pasta example despite not showing that tab. This is a source difference, not permission to redesign navigation.

Tentative image families include hot/iced coffee, milk/matcha, soda, frost/blended drinks, cookies, muffins, cakes, croissants, waffles/croffles and sandwiches. These are descriptive families, not newly approved top-level categories. For now all candidates map provisionally into existing category families. In particular, whether filled croissants belong in Pastries or Sandwiches, and whether specific frost/ube drinks contain coffee, requires owner review. No standalone meal or Add-on SKU with a reliable name/price was found.

**No product photo contains a readable product price, size menu or sweetness-choice list.** Only branding is printed on the reviewed photos. Filenames are evidence for proposed identities, not reliable ingredient/price lists.

| Candidate | Visible design observations | Limit |
| --- | --- | --- |
| Vietnamese Coffee | Customer/admin base 120; customization 16oz 120 / 22oz 150; Original / Less Sweet / Sweeter; optional note | PDF/ZIP menu page repeats base 150 without size, conflicting with 120 base; do not automatically choose. |
| Iced Matcha | Customer/admin base 140; customer cart/order example 22oz at 150 and Original | No complete choices list; no explicit 16oz=140 option pairing. |
| Croissant | Customer/admin 90 | Image filename is Butter Croissant; confirm same product. |
| Blueberry Muffin | Customer/admin 95 | Current official price still needs approval. |
| Ham Sandwich | Customer/admin 150 | Demo says Ham & Cheese Sandwich; source image filename says grilled ham and cheese. Exact identity uncertain. |
| Chocolate Muffin | Admin Product Management 95 | History totals are inconsistent, so no other unit prices are reverse-calculated. |
| Pasta | Customer/admin Product Management 180; admin cancelled-history example shows Pasta x1 total 150 | Generic dish name, inconsistent sample amounts and no standalone source photo. |

Explicit sweetness choices belong only to the Vietnamese Coffee customization example. Iced Matcha “Original” is an observed selected value, not evidence for an entire choice set. There is no evidence to copy the three choices to all drinks, pastries or sandwiches. Optional notes are part of the ordering design; “more ice/no straw” examples do not become priced options. No product description is written by inference from a photo.

Visible descriptions retained as unapproved design observations: Vietnamese Coffee “Rich coffee, smooth and bold.”; Iced Matcha “Smooth and earthy.”; Croissant “Buttery and flaky.”; Blueberry Muffin “Moist and flavorful.”; Ham Sandwich “Classic and satisfying.”; Pasta “Rich and savory.” Other descriptions remain unknown, not marketing copy.

Older PDF/ZIP checkout artwork offers QR/cash payment and manual table entry, and sample status buttons skip modern transitions. These are historical design observations only. The current approved pay-at-counter, secure table validation and five-status workflow remain authoritative and unchanged.

## Comparison with the eight demo products

| Demo entry | Comparison and required decision |
| --- | --- |
| Vietnamese Coffee 120, 16oz 120 / 22oz 150 | Supported by customization design, but PDF menu base differs. Filename Iced Vietnamese Latte needs identity confirmation. Three sweetness choices supported for this example only. |
| Iced Latte 120, 16oz 120 / 22oz 150 | Photos and admin history support name, **not these prices/sizes**. Description is demo-only. |
| Iced Matcha 140, 16oz 140 / 22oz 150 | Base and example 22oz amount visible; 16oz pairing and full sweetness choices unverified. |
| Ube Milk 130, three sweetness choices, Sold Out | Photo exists, but price, sweetness and stock state are demo-only. |
| Croissant 90 | Design amount/description agree; confirm Butter Croissant is intended image/product. |
| Blueberry Muffin 95 | Design amount/description agree; no new options inferred. |
| Ham & Cheese Sandwich 150 | Design calls Ham Sandwich and says “Classic and satisfying.” Demo description “Toasted, warm and satisfying.” is not the screenshot description. Photo/recipe/name reconciliation needed. |
| Tuna Sandwich 150 | Product photo exists; price/description are demo-only, not visible menu facts. |

None of the eight needs to be declared a wholly fictitious product based on the available photos. However, photo similarity is not proof of current sale/recipe or official naming. Many demo fields lack source support. The 98-candidate proposal includes all eight legacy aliases and preserves their proposed UUIDs, plus **90 additional review candidates**. The six old proposed sizes and twelve old sweetness records remain untouched in the old mapping; they are not silently imported into the real-menu proposal.

## Proposed catalog and initialization preparation

`docs/real-menu-catalog-proposal.json` is a separate, unapproved evidence catalog. It contains stable UUIDv5 product IDs, category links, PHP currency, all source filenames/absolute paths/hashes, alternate copies, generated-copy paths, visual observations, design price/option/description observations, demo snapshots and unresolved decisions. Seven candidates have design price evidence; 91 have none. All 98 have `importReady=false`, and approved values remain null.

Identity uses the previous namespace and preserves the eight existing proposed UUIDs. `butter-croissant` maps provisionally to legacy `croissant`; `grilled-ham-cheese` maps provisionally to `ham-sandwich`. This records uncertainty instead of duplicating the legacy entry. Future confirmed option IDs use the same deterministic parent+kind+exact-label convention. No unknown-price placeholder record should ever be inserted with zero or the demo price.

Commands that are safe now:

```
node scripts/plan-local-menu-initialization.mjs
node scripts/plan-local-menu-initialization.mjs --table-count 8
node scripts/test-real-menu-preparation.mjs
node scripts/check-local-catalog-read-access.mjs
```

The planner is **offline and has no executable import mode**. `--apply` returns exit code 2 and explicitly refuses. It detects duplicate proposed IDs/slugs, conflicting existing UUID/slug bindings, blocks unapproved data and builds table insert-intent records without QR values. Synthetic planning tests demonstrate deterministic retries and identity-conflict refusal; no claim of a completed database importer is made.

After owner approval, implement a separate local-only, MFA-developer catalog initializer (not the guest login). Preflight every category/product/option identity and approved field, compare existing rows before writing, insert parents before children, make identical existing rows no-ops and stop on *any* value mismatch, including later staff price/stock edits. Do not blindly upsert-overwrite, reenable archived products or guess missing values. RLS must reject cafe-admin product creation. Restarts resume using stable IDs and reconciliation; separate REST requests are not a single transaction. No destructive compensation or database reset. A future transactional import RPC would require separate migration/security approval.

Keep image staging separate from database initialization: developer creates fixed metadata slots only after product identity is approved, then uploads approved WebP bytes. Reconcile an existing object rather than overwrite on a retry. No service-role bypass, signed-upload delegation or bucket policy weakening. No actual initializer is supplied yet because most required product data is missing.

## Image conversion results

Created **114 WebP copies**, one per distinct image content, in `generated-assets/menu-review/webp/`. Original files remain in place. Filenames contain review ID and source hash; source paths/derivative paths are recorded in the inventory and candidate catalog. Exact duplicate source copies share one derivative; tentative alternate product pictures remain separately available for review.

Settings: existing free Sharp/libvips, quality 90, effort 6, auto-orientation, original dimensions, no cropping/downscaling or generative edits. All copies decode as WebP and are <=1,048,576 bytes. Largest **214,774 bytes**; total **9,183,364 bytes**. No image required a quality reduction below 90 to meet the cap. Identity-mismatched photos are converted for archival review but **not approved** for product assignment or upload.

All originals were hash-verified unchanged. All output dimensions were checked. At 256px display size, visible white-background PSNR minimum is **37.88 dB** (P082); this is a compression-difference check, not a recipe/identity/quality certification. Original-versus-WebP side-by-side sheets for detailed cookie imagery and transparent cappuccino branding were visually inspected. Transparent-pixel hidden RGB is deliberately excluded from quality claims by compositing on white, matching the menu. Final owner approval of chosen images is pending; no unacceptable *visible* degradation was identified in reviewed samples.

## Eight local test tables

`docs/local-test-table-plan.json` prepares numbers 1-8 with configurable count and **no assigned row UUIDs or QR values**. No records or final printable QRs were generated. New rows will supply only `table_number` and `is_active`; database defaults generate secure row/QR UUIDs. Do not use deterministic product UUID logic or predictable table numbers as QR secrets.

Future authorized MFA staff initialization: validate count/number uniqueness, read existing tables, insert missing numbers through existing column grants, fetch database-returned row/QR identifiers; on retry preserve IDs, QR and inactive state. A concurrent duplicate-number conflict means refetch/reconcile, never overwrite. Decreasing the configured count does not implicitly delete/deactivate existing tables. Additions/deactivation and QR rotation remain explicit staff operations. Never rotate QR merely because initialization reruns.

No fixed seating capacity or seat QR is modeled. One phone can order several products/quantities for a group; separate guest sessions may submit different orders for the same table. Table-wide abuse safeguards still apply, without making the table number an ownership credential or enforcing one order per table. Combining/rearranging tables should preserve historical snapshots; selecting which table identity remains in use is an explicit staff decision, not a destructive renumbering.

Proposed local link is `/menu?qr=<database-generated-identifier>`, with server-derived table label. Existing `/menu?table=N` demo links remain untouched and do not become authorization. Localhost links work on this computer only; this phase does not expose the server to phones or produce production QR artwork.

## Read-only catalog/table API design and permission findings

Design prepared; **no new routes were enabled**. Existing guest checkout endpoints remain isolated and unchanged. Its restricted database login keeps exactly three guest functions and no catalog/table reads.

Proposed separate reads, using an explicitly loopback-only anonymous Supabase API client with the **existing anon RLS**, not the guest SQL login and not the hosted public `.env.local` client:

- `GET /api/catalog`: explicit fields from active categories, nonarchived products, active sizes/sweetness, and approved image metadata. Include `is_available=false` products so Sold Out remains visible; do not publish archived/inactive records. Return stable UUIDs, slugs, text, PHP unit prices and option relationships. No raw row dumping, internal staff/session data, arbitrary SQL/filter pass-through or create/update/delete methods.
- `GET /api/tables/resolve?qr=<uuid>`: validate one bounded UUID; call existing `public.resolve_table_qr`. Return active table number only; invalid/inactive/rotated values yield one neutral unavailable response. Never expose the table list/QR registry or accept numeric table IDs as substitute proof.
- For initial read integration keep existing approved static photos on Menu only; Storage image delivery, if added, must use intended authenticated/public-under-RLS mechanisms for the private bucket, not public-bucket URLs or privileged long-lived signing. New image metadata is not an approved photo selection by itself.
- Enforce canonical Host/Origin/fetch metadata where appropriate, no permissive credentialed CORS, bounded parameters, safe upstream timeouts/errors, local fixed upstream URL with no SSRF fallback, no environment values in responses. Fresh/no-store table validation; catalog cache policy must not hide stock changes, and order submission always revalidates price/availability regardless of displayed cache.

Read-only local SQL checks were run in `BEGIN READ ONLY` with `SET LOCAL ROLE anon`: catalog/option/image-metadata reads succeed; invalid QR resolution returns zero rows. Anonymous users cannot insert/update products, insert/enumerate tables, read orders or call privileged guest creation/order-submission functions. Before/after catalog/table/order counts and historical counters match. Existing schema permits these proposed reads without new grants/migrations.

Limitation: the local catalog/tables are empty; this proves current role-level access and invalid-QR handling, **not** HTTP output filtering with populated fixtures or a working frontend read flow. No disposable records were inserted to manufacture that proof. A separate explicit local anonymous-client configuration is still needed; no credentials were added or changed. Future HTTP tests must cover visible/unavailable/archived/inactive products, options, malformed/inactive/rotated QR, read-only methods, safe errors and origin isolation before frontend wiring.

## Validation and remaining decisions

- 16 new offline preparation checks passed, including all 114 image assignments, candidate IDs/legacy aliases, observed amount conflicts, missing-price gates, duplicate/refusal behavior, eight-table/configurable-count planning, existing inactive/QR preservation, source hashes and image cap/dimensions.
- Existing eight-demo mapping validation passed unchanged.
- Three local read-access result groups passed; no records/counters changed.
- Lint passed without warnings after removing one unused script import; typecheck and isolated production build passed. No customer/admin browser UI tests or newly enabled live API tests are claimed.

Please provide/confirm:

1. A current priced cafe menu or structured price list covering the photo-derived candidates, plus which are actually sold. There is no complete price list in the supplied photos/designs.
2. Exact names and recipe distinctions for quarantined/ambiguous images, current hot/iced/size choices, sweetness applicability and availability; do not automatically approve screenshot/demo values.
3. Vietnamese Coffee base/size pricing, Iced Matcha 16oz support, Pasta dish name/current amount, Ham Sandwich versus Grilled Ham and Cheese, and the three demo-only price sets (Iced Latte, Ube Milk, Tuna Sandwich).
4. Category placement (especially filled croissants and coffee/noncoffee frost/ube drinks), any actual Meals/Add-ons, and primary photo selection.
5. Permission for a future real importer/local table initializer, account/bootstrap if necessary, local read-client setup and populated integration tests. Eight configurable test table numbers are prepared now, but no initialization is authorized by this phase.

Previous production gates remain: local database port currently published on all interfaces, distributed abuse protection, hosted provisioning/deployment compatibility, dependency advisories and preissued signed-upload expiry risk. Nothing in this evidence preparation resolves or weakens those controls. Keep current mock ordering and wait for separate database/frontend approval.

## Files added or changed in this phase

Added: `docs/menu-visual-review.tsv`, `docs/real-menu-catalog-proposal.json`, `docs/local-test-table-plan.json`, this report; `scripts/prepare-menu-assets.mjs`, `scripts/build-real-menu-proposal.mjs`, `scripts/plan-local-menu-initialization.mjs`, `scripts/test-real-menu-preparation.mjs`, `scripts/check-local-catalog-read-access.mjs`; reproducible generated review/conversion artifacts under `generated-assets/menu-review/`.

Changed: `.gitignore` to exclude only the generated review subtree; Next.js may regenerate `next-env.d.ts` route type references during validation, restored to default `.next` afterward. No frontend source, old demo mapping, migration, environment file, original image/PDF/ZIP, service configuration or database record was changed.
