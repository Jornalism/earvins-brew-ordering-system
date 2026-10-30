// Offline proposal checks only; no database connections or account fixtures.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const plan=JSON.parse(await readFile(new URL('../docs/complete-menu-approved-reconciliation.json',import.meta.url),'utf8'));
test('revised proposal accounts for every current and proposed identity',()=>{
 assert.deepEqual(plan.counts,{currentProducts:108,updates:76,creates:12,archives:28,retained:4,totalRecordsAfter:120,nonArchivedAfter:92});
 const ids=[...plan.products,...plan.archives,...plan.retainedRecords].map(p=>p.id);
 assert.equal(ids.length,120);assert.equal(new Set(ids).size,120);
});
test('four confirmed mappings retain existing IDs and exact staff names',()=>{
 assert.equal(plan.confirmedMappings.length,4);
 for(const m of plan.confirmedMappings){const p=plan.products.find(p=>p.id===m.id);assert(p);assert.equal(p.action,'update');assert.equal(p.displayName,m.displayName);assert.equal(p.pdfName,m.pdfName);assert(p.expectedUpdatedAt);assert.equal(p.sizes.length,2);assert(p.sizes.every(s=>s.price>1));}
});
test('four unresolved identities are held without archival, merging or publication',()=>{
 assert.equal(plan.retainedRecords.length,4);
 for(const p of plan.retainedRecords){assert.equal(p.proposedAvailable,false);assert.equal(p.proposedArchived,false);assert(p.preserveImage&&p.preserveHistoricalReferences);assert(!plan.products.some(x=>x.id===p.id));assert(!plan.archives.some(x=>x.id===p.id));}
});
test('verified backup does not authorize missing privileged mechanisms or price approval',()=>{
 assert(plan.backup.verified&&plan.backup.currentDatabaseMatches);
 assert.equal(plan.backup.tablesCompared,55);
 assert.equal(plan.backup.recoverableImages,108);
 assert.equal(plan.security.browserManifestWrites,false);
 assert.equal(plan.security.browserProvenanceUpdate,false);
 assert.deepEqual(plan.security.existingImportFunctions,[]);
 assert.equal(plan.executionAllowed,false);assert.equal(plan.databaseWrites,0);assert.equal(plan.uploads,0);
 assert(plan.products.every(p=>!p.ownerPriceApproved&&!p.productionCheckoutAllowed));
 assert.equal(plan.remainingReviewEntries,30);
});
