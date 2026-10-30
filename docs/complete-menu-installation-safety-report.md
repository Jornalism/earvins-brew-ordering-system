# Complete menu installation — safety stop

Read-only reconciliation: 2026-10-18T07:55:17.505Z

## Verified backup

The private LOCAL backup restored successfully in a network-isolated disposable PostgreSQL 17 container. All 55 table fingerprints and Storage file hashes matched. All 108 original image objects are recoverable. The temporary restore container was removed; the private backup remains under the Git-ignored tmp directory.
The public report contains no Auth records, passwords, MFA material, object contents or connection strings.

## Fresh reconciliation

Current: 108 products, 108 non-archived. Proposed: 76 updates, 12 creations, 32 archives. These are dry-run counts, NOT executed changes.
All 13 application-table fingerprints still match the backup, including the three orders, historical customizations/prices/status history, tables and queue counters. No existing product has an approved or non-PHP-1 base price.

## Identity conflicts — no overwrite or archive performed

| Current staff-edited name | Proposed action / PDF name |
| --- | --- |
| Iced Latte | archive: not in the selected 88 identities |
| Biscoff Milk Grab | update: Biscoff Milk |
| nameless | archive: not in the selected 88 identities |
| Iced Biscoff Latte with Caramel Drizzle | update: Biscoff Latte |
| Iced Dark Mocha with Whipped Cream | update: Iced Dark Mocha |
| Iced Nutella Latte | archive: not in the selected 88 identities |
| Iced Biscoff Latte | archive: not in the selected 88 identities |
| Iced White Mocha with Whipped Cream | update: Iced White Mocha |

The request explicitly requires stopping before application on unexpected identity conflicts. In particular, the P052/P053 Biscoff Latte and P074/P075 White Mocha records cannot safely be merged or archived based on names alone. These records remain unchanged. Retaining all conflicts would also change the requested final non-archived count; an 88-product final catalog is not yet established.

## Security and implementation status

No migration 009, new RPC, manifest grant, Auth account, MFA reset, catalog write or Storage upload has been applied. Existing eight migrations and protections remain unchanged. The existing developer browser session is present; no credentials were extracted. Owner/cafe-admin creation restrictions were not modified. No new import security tests are claimed because that operation does not exist yet.

## Ambiguities retained for review

The existing source review remains authoritative for Cold Brew flavors, signature hot/iced selection, unusual printed sizes, banana and cake identities, copied descriptions and all 12 low-resolution PDF crops. PDF prices are not owner-approved selling prices. Ambiguous entries must remain unavailable/unapproved or unchanged; this report does not approve them.

## Rollback / recovery plan

Before a later authorized import, revalidate the private backup hashes and current expected row versions. Execute the complete SQL reconciliation in one transaction; fail on any identity, approved-price or version conflict. A failed SQL transaction must leave the catalog unchanged. Preserve historical product/option IDs and deactivate rather than delete old options.
Storage uploads are separate transactions: journal exact object paths plus old/new hashes and preserve old bytes from the verified archive. An SQL rollback does not undo object replacement. Use authenticated developer+MFA requests, never signed-upload delegation. Restore only changed catalog records/objects after checking for intervening edits; never overwrite the working database with a whole backup or rewind historical queue counters. Rehearse any recovery in a new isolated restore first.

## Next decision

Confirm whether the four staff-edited archive candidates should be archived, retained outside the new menu, or mapped to a specific PDF identity. Confirm whether the four staff-edited update candidates should retain current names/identity or use the proposed PDF names. Do not infer these choices from photo variants.

Customer: http://127.0.0.1:3002/menu
Admin products: http://127.0.0.1:3002/admin/products
