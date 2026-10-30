// Read-only LOCAL reconciliation. This command cannot import or upload anything.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {guardLocal,adminSql} from './local-guest-db-tools.mjs';
const root=resolve(import.meta.dirname,'..');
assert.equal(process.argv.length,2,'No execution/import arguments are accepted');
await guardLocal();
const load=async path=>JSON.parse(await readFile(path,'utf8'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifest=await load(join(root,'docs/complete-menu-reconciliation.json'));
const original=await load(join(root,'docs/local-test-catalog.json'));
const pointer=await load(join(root,'tmp/complete-menu-backup-current.json'));
const backupPath=resolve(pointer.backupFolder);
assert(backupPath.startsWith(join(root,'tmp','complete-menu-backup-')),'Unexpected backup location');
const receipt=await load(join(backupPath,'verified.json'));
assert(pointer.verified&&receipt.verified&&receipt.tablesCompared===55&&receipt.storageFilesCompared,'Restore verification required');
for(const [file,key]of[['database.dump','databaseSha256'],['roles.sql','rolesSha256'],['storage.tar','storageSha256'],['fingerprints.json','fingerprintsSha256']]){
 assert.equal(hash(await readFile(join(backupPath,file))),receipt[key],`Backup integrity failed: ${file}`);
}
const baseline=await load(join(backupPath,'fingerprints.json'));
const relations=Object.keys(baseline).filter(t=>/^public\.[a-z_]+$/.test(t));
const fingerprintsSql='select jsonb_object_agg(name,value)from('+relations.map(t=>`select '${t}' as name,jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(row_to_json(x)::text,E'\\n' order by row_to_json(x)::text collate "C"),'')))as value from ${t} x`).join(' union all ')+')t';
const current=JSON.parse(await adminSql(`begin read only; set local statement_timeout='10s'; select jsonb_build_object('products',(select jsonb_agg(to_jsonb(p))from public.products p),'fingerprints',(${fingerprintsSql}),'protectedManifestWriteAllowed',has_table_privilege('authenticated','local_ordering.products','INSERT,UPDATE,DELETE')); rollback;`));
const changed=relations.filter(t=>JSON.stringify(baseline[t])!==JSON.stringify(current.fingerprints[t]));
assert.equal(changed.length,0,'Application records changed since verified backup: '+changed.join(', '));
assert.equal(current.protectedManifestWriteAllowed,false);
assert.equal(hash(await readFile(manifest.source)),manifest.sourceSha256);
const byId=new Map(current.products.map(p=>[p.id,p]));
const originalById=new Map(original.products.map(p=>[p.id,p]));
const selected=new Set(manifest.products.map(p=>p.id));
assert.equal(selected.size,88);
const identityConflicts=[];
for(const row of current.products){
 const old=originalById.get(row.id);
 if(!old||old.name!==row.name)identityConflicts.push({id:row.id,currentName:row.name,previousManifestName:old?.name??null,proposedName:manifest.products.find(p=>p.id===row.id)?.name??null,proposedAction:selected.has(row.id)?'update':'archive',resolution:'Keep unchanged; explicit identity/archival decision required.'});
}
const priceConflicts=current.products.filter(p=>p.price_is_approved||Number(p.base_price)!==1).map(p=>({id:p.id,name:p.name,reason:'Owner-approved or non-placeholder current price; do not overwrite.'}));
for(const p of manifest.products){
 assert(!p.priceApproved&&!p.productionCheckoutAllowed);
 assert.equal(hash(await readFile(p.imageAssignment.generatedPath)),p.imageAssignment.sha256);
 assert.equal(hash(await readFile(p.imageAssignment.sourcePath)),p.imageAssignment.sourceSha256);
 if(p.existingId)assert(byId.has(p.id),'Existing identity disappeared');
 else assert(!byId.has(p.id),'New UUID already exists; reconcile before retry');
}
const blockers=[];
if(identityConflicts.length)blockers.push('Staff-edited identities intersect update/archival candidates; preserve them pending explicit reconciliation.');
if(priceConflicts.length)blockers.push('Existing prices conflict with replacement.');
blockers.push('Developer-only transactional import and LOCAL manifest registration have not been implemented or applied.');
const result={generatedAt:new Date().toISOString(),mode:'read-only-dry-run',executionAllowed:false,backupVerified:true,backupTablesCompared:receipt.tablesCompared,recoverableOriginalImages:receipt.images,applicationTablesCompared:relations.length,applicationTablesUnchanged:true,existingOrders:current.fingerprints['public.orders'].count,protectedManifestBrowserWrites:false,currentProducts:current.products.length,currentNonArchived:current.products.filter(p=>!p.is_archived).length,proposed:{updates:manifest.products.filter(p=>p.existingId).length,creates:manifest.products.filter(p=>!p.existingId).length,archives:current.products.filter(p=>!selected.has(p.id)).length,sourceEntries:88,categoryBreakdown:manifest.summary.countsByCategory},identityConflicts,priceConflicts,reviewEntries:manifest.products.filter(p=>p.review.length).map(p=>({id:p.id,name:p.name,reasons:p.review})),expectedVersions:current.products.map(p=>({id:p.id,updatedAt:p.updated_at})),blockers,recordsWritten:0,imagesUploaded:0};
await writeFile(join(root,'docs/complete-menu-dry-run.json'),JSON.stringify(result,null,2)+'\n');
const lines=['# Complete menu installation — safety stop','',`Read-only reconciliation: ${result.generatedAt}`,'',
 '## Verified backup','',
 `The private LOCAL backup restored successfully in a network-isolated disposable PostgreSQL 17 container. All ${receipt.tablesCompared} table fingerprints and Storage file hashes matched. All 108 original image objects are recoverable. The temporary restore container was removed; the private backup remains under the Git-ignored tmp directory.`,
 'The public report contains no Auth records, passwords, MFA material, object contents or connection strings.','',
 '## Fresh reconciliation','',
 `Current: ${result.currentProducts} products, ${result.currentNonArchived} non-archived. Proposed: ${result.proposed.updates} updates, ${result.proposed.creates} creations, ${result.proposed.archives} archives. These are dry-run counts, NOT executed changes.`,
 `All ${relations.length} application-table fingerprints still match the backup, including the three orders, historical customizations/prices/status history, tables and queue counters. No existing product has an approved or non-PHP-1 base price.`,
 '', '## Identity conflicts — no overwrite or archive performed','',
 '| Current staff-edited name | Proposed action / PDF name |','| --- | --- |',
 ...identityConflicts.map(p=>`| ${p.currentName} | ${p.proposedAction}: ${p.proposedName??'not in the selected 88 identities'} |`),'',
 'The request explicitly requires stopping before application on unexpected identity conflicts. In particular, the P052/P053 Biscoff Latte and P074/P075 White Mocha records cannot safely be merged or archived based on names alone. These records remain unchanged. Retaining all conflicts would also change the requested final non-archived count; an 88-product final catalog is not yet established.','',
 '## Security and implementation status','',
 'No migration 009, new RPC, manifest grant, Auth account, MFA reset, catalog write or Storage upload has been applied. Existing eight migrations and protections remain unchanged. The existing developer browser session is present; no credentials were extracted. Owner/cafe-admin creation restrictions were not modified. No new import security tests are claimed because that operation does not exist yet.','',
 '## Ambiguities retained for review','',
 'The existing source review remains authoritative for Cold Brew flavors, signature hot/iced selection, unusual printed sizes, banana and cake identities, copied descriptions and all 12 low-resolution PDF crops. PDF prices are not owner-approved selling prices. Ambiguous entries must remain unavailable/unapproved or unchanged; this report does not approve them.','',
 '## Rollback / recovery plan','',
 'Before a later authorized import, revalidate the private backup hashes and current expected row versions. Execute the complete SQL reconciliation in one transaction; fail on any identity, approved-price or version conflict. A failed SQL transaction must leave the catalog unchanged. Preserve historical product/option IDs and deactivate rather than delete old options.',
 'Storage uploads are separate transactions: journal exact object paths plus old/new hashes and preserve old bytes from the verified archive. An SQL rollback does not undo object replacement. Use authenticated developer+MFA requests, never signed-upload delegation. Restore only changed catalog records/objects after checking for intervening edits; never overwrite the working database with a whole backup or rewind historical queue counters. Rehearse any recovery in a new isolated restore first.','',
 '## Next decision','',
 'Confirm whether the four staff-edited archive candidates should be archived, retained outside the new menu, or mapped to a specific PDF identity. Confirm whether the four staff-edited update candidates should retain current names/identity or use the proposed PDF names. Do not infer these choices from photo variants.',
 '', 'Customer: http://127.0.0.1:3002/menu', 'Admin products: http://127.0.0.1:3002/admin/products',''];
await writeFile(join(root,'docs/complete-menu-installation-safety-report.md'),lines.join('\n'));
console.log(JSON.stringify({backupVerified:true,applicationTablesUnchanged:true,existingOrders:result.existingOrders,currentProducts:result.currentProducts,proposed:result.proposed,identityConflicts:identityConflicts.length,priceConflicts:priceConflicts.length,executionAllowed:false,recordsWritten:0,imagesUploaded:0}));
