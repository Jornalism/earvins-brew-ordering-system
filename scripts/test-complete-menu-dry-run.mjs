// Offline assertions about the safety report; no accounts or DB connections.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const report=JSON.parse(await readFile(new URL('../docs/complete-menu-dry-run.json',import.meta.url),'utf8'));
test('verified backup and unchanged application records precede any execution',()=>{
 assert.equal(report.backupVerified,true);
 assert.equal(report.backupTablesCompared,55);
 assert.equal(report.recoverableOriginalImages,108);
 assert.equal(report.applicationTablesUnchanged,true);
 assert.equal(report.existingOrders,3);
});
test('dry run accounts for all existing and proposed product identities',()=>{
 assert.equal(report.currentProducts,108);
 assert.equal(report.proposed.updates+report.proposed.archives,108);
 assert.equal(report.proposed.updates+report.proposed.creates,88);
 assert.equal(new Set(report.expectedVersions.map(p=>p.id)).size,108);
 assert(report.expectedVersions.every(p=>p.updatedAt));
 assert.equal(Object.values(report.proposed.categoryBreakdown).reduce((a,b)=>a+b,0),88);
});
test('staff-edited identity conflicts block execution rather than being overwritten',()=>{
 assert.equal(report.identityConflicts.length,8);
 assert.equal(report.identityConflicts.filter(p=>p.proposedAction==='archive').length,4);
 assert.equal(report.executionAllowed,false);
 assert.equal(report.recordsWritten,0);
 assert.equal(report.imagesUploaded,0);
 assert(report.identityConflicts.every(p=>p.resolution.startsWith('Keep unchanged')));
});
test('price and manifest protections remain intact and ambiguities are enumerated',()=>{
 assert.equal(report.protectedManifestBrowserWrites,false);
 assert.equal(report.priceConflicts.length,0);
 assert.equal(report.reviewEntries.length,34);
 assert(report.reviewEntries.some(p=>p.name==='Cold Brew'));
 assert(report.reviewEntries.some(p=>p.name==='Earvin’s Brew'));
});
