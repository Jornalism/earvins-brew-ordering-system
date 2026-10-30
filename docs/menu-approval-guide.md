# Menu approval - owner guide

The CSV has 96 product rows and exactly 16 requested columns. All product and image approval statuses start Pending Review. Blank prices, options, descriptions, approved names/categories and stock fields require your input, not automatic acceptance of demo/PDF data.

## Open and review

In Excel use Data > From Text/CSV, choose menu-approval.csv, UTF-8 encoding and comma delimiter. Import source text columns as Text if needed. All fields are quoted and a UTF-8 BOM is included. Enable Filter or Format as Table, Wrap Text, and freeze the header if useful. CSV does not save formatting, dropdowns or frozen panes. Save your working copy as XLSX to keep those Excel features; keep/export a reviewed UTF-8 CSV when returning decisions. In Google Sheets use File > Import > Upload and comma separator.

Do not edit Product name, Category, Original image filename or source Notes to hide source uncertainty. Put corrections in Approved product name / Approved category. Allowed website categories remain Coffee, Non-coffee, Pastries, Sandwiches, Pasta, Meals, Add-ons; zero-product categories are not represented by fake rows. Category counts: {"Coffee":30,"Non-coffee":22,"Pastries":37,"Sandwiches":7,"Pasta":0,"Meals":0,"Add-ons":0}.

Fill Price in PHP with actual numeric unit price (not a peso sign or guessed amount). Record each size and full price in Available sizes, sweetness choices only where applicable, and other customizations in Notes. Explicitly enter None for no options, rather than assume blank means none. Approve a description or explicitly say Omit in Notes. Choose Available, Sold Out or Not Selling. Select the primary original filename in Notes where alternatives exist. Use Pending Review, Approved, Needs Changes or Not Selling for Approval status. Product image approval status is a separate Pending Review/Approved/Needs Changes decision. A logo Yes does not approve the photo or product. No decisions are applied automatically.

## Logo findings

Official source of truth: references/Earvins's Logo.png, matching the supplied emblem reference. No logo was generated, traced, reconstructed or pasted onto any photo. Source photos and all WebP copies were read only.

Product-level original-emblem visibility: {"Yes":28,"No":55,"Uncertain":13}. Yes is visual identification of a recognizable original-style emblem, not forensic authentication. No includes food images with wordmark-only branding and existing hot-cup photos with visibly different cup/steam artwork. Uncertain includes low-resolution, tinted/single-ink or mixed alternate-photo cases. Preserve every source as photographed. Do not repair uncertain branding or add an emblem to a No image.

Products marked Yes: Dark Mocha Frost, Iced Sea Salt Latte, Iced Spanish Latte, Iced Vietnamese Latte, Java Chip Frost, Vanilla Cold Brew, Vietnamese Coconut Latte, Vietnamese Egg Coffee, Biscoff Milk, Blueberry Soda, Blueberry Yogurt Frost, Cookies and Cream Frost, Green Apple Soda, Iced Matcha Latte, Lemon Fruit Soda, Lychee Soda, Mango Soda, Matcha Egg Creme, Matcha Frost, Milo Dinosaur, Mixed Berries Yogurt Frost, Nutty Choco Frost, Peach Mango Soda, Strawberries and Cream Frost, Strawberry and Matcha, Strawberry Soda, Ube Latte and Ube Milk. This is a visibility list, not approval of those images or products.

Existing different-symbol photos require owner review: Hot Cappuccino, Hazelnut Latte, Hot Americano, Hot Caramel Macchiato, Hot Dark Mocha, Hot Latte, Hot Sea Salt Latte, Hot Spanish Latte, Hot Vietnamese Latte, Hot White Mocha, Matcha Latte; also quarantined Untitled design.png. These variations already exist in the supplied sources. Their origin/authenticity is not determined here.

All 114 image contents have an individual entry in menu-logo-preservation-review.json, including three quarantined photos which are NOT added as extra CSV product rows. The croffle-labeled coffee image, red velvet muffin.png and Untitled design.png remain unassigned. Same-pixel duplicate aliases remain in the original filename/Notes evidence, never duplicate product rows. No unreadable detail was digitally restored. Existing source softness is flagged, not asserted to be a new conversion defect.

## What needs approval

Every product requires exact name/category, current PHP prices, sizes, sweetness/other options or explicit None, availability, description or omission, primary photo and logo preservation review. Resolve specifically flagged names/recipes and quarantined files before requesting initialization. Existing eight configurable tables remain unchanged, with database-generated QR identifiers and no assumed seats. No database/table records, production QRs, uploads, credentials, UI or mocks changed.

A separate product-by-product checklist is in menu-approval-checklist.md. Filling a CSV is not permission to execute database initialization; separate approval is still required.

## Validation and limitations

The CSV was authored and reimported with the bundled spreadsheet tool, with all 97 x 16 fields matching. Preview ranges were visually inspected. An independent CSV parser also checks every candidate, duplicate IDs/names, blank approval inputs, status fields, source paths and formula-like text. Source and WebP bytes are hash-checked, as is the unchanged eight-table JSON. Existing preparation tests, lint and typecheck are run separately. Native Microsoft Excel was not automated; CSV cannot carry spreadsheet formatting, data validation or image previews.

Only new approval CSV, review/checklist/guide/validation documents and a read-only test script were added to the project. Separate generated inspection crops/previews do not replace or alter any photograph. No customer/admin code, old proposal approvals, image source, WebP file, environment file, database record or Git state was changed.
