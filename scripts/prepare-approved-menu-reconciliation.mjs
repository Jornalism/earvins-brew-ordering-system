// LOCAL read-only database inspection; writes proposal documents only. No import mode.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {guardLocal,adminSql} from './local-guest-db-tools.mjs';
const root=resolve(import.meta.dirname,'..');
assert.equal(process.argv.length,2,'This preparation command accepts no execution flags');
await guardLocal();
const load=async p=>JSON.parse(await readFile(p,'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=await load(join(root,'docs/complete-menu-reconciliation.json'));
const mappings=[
 ['ef637cc2-d7d0-5467-ab81-53d7efe72384','Biscoff Milk Grab','Biscoff Milk'],
 ['92f2c077-b2a0-58c1-aacb-24c9c90a0479','Iced Biscoff Latte with Caramel Drizzle','Biscoff Latte'],
 ['9141d87f-4def-51ab-9168-2c58e5c2ffb1','Iced Dark Mocha with Whipped Cream','Iced Dark Mocha'],
 ['f09a166c-650b-5f5a-9f0a-56257a67f35f','Iced White Mocha with Whipped Cream','Iced White Mocha'],
];
const retained=[
 ['be3e0d03-8381-5e6a-9d8b-5abe6d97bae5','Iced Latte'],
 ['a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001','Iced Nutella Latte'],
 ['f49106e3-72b7-50bd-b7a0-92d6499a8c45','Iced Biscoff Latte'],
 ['e887c173-01c8-5d37-8ee8-83770c8fec24','nameless'],
];
const pointer=await load(join(root,'tmp/complete-menu-backup-current.json'));
const folder=resolve(pointer.backupFolder);
assert(folder.startsWith(join(root,'tmp','complete-menu-backup-')));
const receipt=await load(join(folder,'verified.json'));
assert(pointer.verified&&receipt.verified&&receipt.storageFilesCompared);
for(const [file,key] of [['database.dump','databaseSha256'],['roles.sql','rolesSha256'],['storage.tar','storageSha256'],['fingerprints.json','fingerprintsSha256']]){
 assert.equal(hash(await readFile(join(folder,file))),receipt[key],`Private backup file integrity failed: ${file}`);
}
const baseline=await load(join(folder,'fingerprints.json'));
const relations=Object.keys(baseline);
assert(relations.every(t=>/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(t)));
const fingerprintSql='select jsonb_object_agg(name,value)from('+relations.map(t=>`select '${t}'as name,jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(row_to_json(x)::text,E'\\n' order by row_to_json(x)::text collate "C"),'')))as value from ${t} x`).join(' union all ')+')t';
const current=JSON.parse(await adminSql(`begin read only; set local statement_timeout='10s'; select jsonb_build_object('products',(select jsonb_agg(to_jsonb(p))from public.products p),'fingerprints',(${fingerprintSql}),'browserManifestWrites',has_table_privilege('authenticated','local_ordering.products','INSERT,UPDATE,DELETE'),'browserProvenanceUpdate',has_column_privilege('authenticated','public.products','catalog_review','UPDATE'),'importFunctions',(select coalesce(jsonb_agg(n.nspname||'.'||p.proname),'[]')from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('public','private','local_ordering') and(p.proname ilike '%import%' or p.proname ilike '%manifest%' or p.proname ilike '%create_product%'))); rollback;`));
const changed=relations.filter(t=>JSON.stringify(baseline[t])!==JSON.stringify(current.fingerprints[t]));
assert.equal(changed.length,0,'Current database differs from refreshed verified backup: '+changed.join(', '));
const byId=new Map(current.products.map(p=>[p.id,p]));
assert.equal(hash(await readFile(source.source)),source.sourceSha256);
const approvedNames=new Map(mappings.map(([id,name])=>[id,name]));
const products=source.products.map(p=>{
 const live=byId.get(p.id);
 if(p.existingId)assert(live,'Existing product disappeared');else assert(!live,'New ID unexpectedly exists');
 if(live)assert(!live.price_is_approved&&Number(live.base_price)===1,'Approved/non-placeholder existing price conflict');
 const mapping=mappings.find(([id])=>id===p.id);
 if(mapping)assert.equal(mapping[2],p.name,'Approved PDF identity changed');
 if(approvedNames.has(p.id))assert.equal(live.name,approvedNames.get(p.id),'Staff name changed after approval');
 const review=p.review.filter(r=>!(mapping&&r==='STOP: current database name differs from the old manifest; preserve staff edits until reviewed.'));
 return {id:p.id,action:live?'update':'create',pdfName:p.name,displayName:approvedNames.get(p.id)||p.name,category:p.category,pdfGroup:p.group,page:p.page,basePrice:p.price,sizes:p.sizes,ownerPriceApproved:false,productionCheckoutAllowed:false,requiresReview:review,imageSha256:p.imageAssignment.sha256,imagePath:p.imageAssignment.generatedPath,expectedUpdatedAt:live?.updated_at??null};
});
for(const p of products)assert.equal(hash(await readFile(p.imagePath)),p.imageSha256,'Generated image changed');
const selected=new Set(products.map(p=>p.id)),held=new Set(retained.map(([id])=>id));
assert.equal(selected.size,88);
for(const [id,name]of retained){assert.equal(byId.get(id)?.name,name);assert(!selected.has(id));}
const archives=current.products.filter(p=>!selected.has(p.id)&&!held.has(p.id)).map(p=>({id:p.id,name:p.name,expectedUpdatedAt:p.updated_at}));
const retainedRecords=retained.map(([id,name])=>({id,name,currentAvailable:byId.get(id).is_available,proposedAvailable:false,proposedArchived:false,preserveImage:true,preserveHistoricalReferences:true,expectedUpdatedAt:byId.get(id).updated_at}));
const counts={currentProducts:current.products.length,updates:products.filter(p=>p.action==='update').length,creates:products.filter(p=>p.action==='create').length,archives:archives.length,retained:retained.length,totalRecordsAfter:current.products.length+products.filter(p=>p.action==='create').length,nonArchivedAfter:products.length+retained.length};
assert.equal(counts.updates+counts.archives+counts.retained,counts.currentProducts);
assert.equal(counts.updates+counts.creates,88);
assert.deepEqual([counts.updates,counts.creates,counts.archives,counts.retained],[76,12,28,4],'Counts changed; manual review required');
const output={generatedAt:new Date().toISOString(),mode:'approved-identities-preparation-only',executionAllowed:false,reason:'New privileged manifest-registration operation requires separate security approval before application.',backup:{verified:true,tablesCompared:relations.length,currentDatabaseMatches:true,recoverableImages:receipt.images},counts,confirmedMappings:mappings.map(([id,displayName,pdfName])=>({id,displayName,pdfName})),retainedRecords,products,archives,security:{browserManifestWrites:current.browserManifestWrites,browserProvenanceUpdate:current.browserProvenanceUpdate,existingImportFunctions:current.importFunctions},remainingReviewEntries:products.filter(p=>p.requiresReview.length).length,databaseWrites:0,uploads:0};
assert(!output.security.browserManifestWrites&&!output.security.browserProvenanceUpdate);
await writeFile(join(root,'docs/complete-menu-approved-reconciliation.json'),JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({backup:output.backup,counts,remainingReviewEntries:output.remainingReviewEntries,security:output.security,executionAllowed:false,databaseWrites:0,uploads:0}));
