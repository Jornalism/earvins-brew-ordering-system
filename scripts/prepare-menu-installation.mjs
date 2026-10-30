// LOCAL operator preparation: read source/catalog, stage immutable approved plan.
// Does NOT execute the import or upload files. No Auth users are created.
import {readFile,writeFile}from 'node:fs/promises';
import {createHash}from 'node:crypto';
import assert from 'node:assert/strict';
import {resolve,join}from 'node:path';
import {guardLocal,adminSql,q}from './local-guest-db-tools.mjs';
await guardLocal();assert.deepEqual(process.argv.slice(2),['--stage-approved-local-plan']);
const root=resolve(import.meta.dirname,'..');
const load=async p=>JSON.parse(await readFile(join(root,p),'utf8'));
const source=await load('docs/complete-menu-reconciliation.json');
const approved=await load('docs/complete-menu-approved-reconciliation.json');
const pointer=await load('tmp/complete-menu-backup-current.json');
const backup=JSON.parse(await readFile(join(pointer.backupFolder,'verified.json'),'utf8'));
const baseline=JSON.parse(await readFile(join(pointer.backupFolder,'fingerprints.json'),'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
assert(backup.verified&&backup.storageFilesCompared&&backup.products===108&&backup.orders===3);
for(const[file,key]of[['database.dump','databaseSha256'],['roles.sql','rolesSha256'],['storage.tar','storageSha256'],['fingerprints.json','fingerprintsSha256']])assert.equal(sha(await readFile(join(pointer.backupFolder,file))),backup[key]);
const relations=Object.keys(baseline);assert(relations.every(t=>/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(t)));
const fp='select jsonb_object_agg(name,value)from('+relations.map(t=>`select '${t}'as name,jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(row_to_json(x)::text,E'\\n'order by row_to_json(x)::text collate "C"),'')))as value from ${t} x`).join(' union all ')+')t;';
const now=JSON.parse(await adminSql(fp));
// Session activity may legitimately change Auth session/audit rows. Accounts,
// roles, factors, tables, catalog and all order/counter rows must still match.
const volatile=new Set(['auth.sessions','auth.refresh_tokens','auth.audit_log_entries']);
const changed=relations.filter(t=>!volatile.has(t)&&JSON.stringify(now[t])!==JSON.stringify(baseline[t]));
assert.equal(changed.length,0,'Material change since backup: '+changed.join(','));
const live=JSON.parse(await adminSql("begin read only;select jsonb_build_object('products',(select jsonb_agg(to_jsonb(p))from public.products p),'state',private.local_import_state((select array_agg(id)from public.products),false));rollback;"));
const rows=new Map(live.products.map(p=>[p.id,p]));
const states=new Map(live.state.map(p=>[p.id,p]));
assert.equal(rows.size,108);assert.equal(source.products.length,88);
const stableId=key=>{const b=createHash('sha256').update('earvins-menu-option-v1:'+key).digest().subarray(0,16);b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;const h=b.toString('hex');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;};
const entries=[],images=[];
for(const item of approved.products){
 const p=source.products.find(p=>p.id===item.id);assert(p);
 const row=rows.get(item.id),before=states.get(item.id);
 if(row){assert.equal(row.updated_at,item.expectedUpdatedAt,'Staff edit after approved reconciliation');assert(!row.price_is_approved&&Number(row.base_price)===1);}
 else assert.equal(item.action,'create');
 const bytes=await readFile(p.imageAssignment.generatedPath);assert.equal(sha(bytes),p.imageAssignment.sha256);assert(bytes.length<=1048576);
 assert.equal(sha(await readFile(p.imageAssignment.sourcePath)),p.imageAssignment.sourceSha256);
 const oldSizes=before?.sizes||[];
 const sizes=item.sizes.map(s=>({id:oldSizes.find(o=>o.label===s.label)?.id||stableId(item.id+':'+s.label),label:s.label,price:s.price,is_active:true}));
 for(const s of oldSizes)if(!sizes.some(x=>x.id===s.id))sizes.push({...s,is_active:false});
 // PDF does not verify sweetness choices; retain IDs/history but do not publish
 // the old blanket development defaults as confirmed menu customizations.
 const sweetness=(before?.sweetness||[]).map(s=>({...s,is_active:false}));
 const target={id:item.id,slug:row?.slug||p.slug,details:{name:item.displayName,description:p.description??'',category_id:p.categoryId,base_price:item.basePrice,is_available:item.requiresReview.length===0,is_archived:false},sizes,sweetness,image:{storage_path:`products/${item.id}/main.webp`,alt_text:item.displayName}};
 entries.push({action:row?'update':'create',...(row?{before,expected_updated_at:row.updated_at}:{}),target});
 images.push({id:item.id,path:p.imageAssignment.generatedPath,sha256:p.imageAssignment.sha256,bytes:bytes.length,kind:p.imageAssignment.sourceKind,review:p.imageAssignment.displayReview});
}
for(const item of approved.archives){const row=rows.get(item.id),before=states.get(item.id);assert(row&&before);assert.equal(row.updated_at,item.expectedUpdatedAt);assert(!row.price_is_approved);entries.push({action:'archive',before,expected_updated_at:row.updated_at,target:{...before,details:{...before.details,is_available:false,is_archived:true}}});}
for(const item of approved.retainedRecords){const row=rows.get(item.id),before=states.get(item.id);assert.equal(row.name,item.name);assert.equal(row.updated_at,item.expectedUpdatedAt);entries.push({action:'hold',before,expected_updated_at:row.updated_at,target:{...before,details:{...before.details,is_available:false,is_archived:false}}});}
const counts=Object.fromEntries(['update','create','archive','hold'].map(action=>[action,entries.filter(e=>e.action===action).length]));
assert.deepEqual(counts,{update:76,create:12,archive:28,hold:4});assert.equal(new Set(entries.map(e=>e.target.id)).size,120);
const plan={version:1,entries};
const staged=JSON.parse(await adminSql(`begin;set local lock_timeout='3s';select jsonb_build_object('sha',encode(extensions.digest(${q(JSON.stringify(plan))}::jsonb::text,'sha256'),'hex'));rollback;`));
// Exact reviewed operator staging only; execution still requires the existing
// authenticated Developer+AAL2 session through the protected import RPC.
await adminSql(`begin;insert into local_ordering.catalog_import_plans(sha256,plan)values(${q(staged.sha)},${q(JSON.stringify(plan))}::jsonb)on conflict(sha256)do nothing;commit;`);
const report={sha256:staged.sha,counts,sourceEntries:88,orderable:entries.filter(e=>['create','update'].includes(e.action)&&e.target.details.is_available).length,sourceReviewHolds:approved.remainingReviewEntries,images,backupFolder:pointer.backupFolder,sqlPlan:plan};
await writeFile(join(root,'docs/phase-5j-installation-plan.json'),JSON.stringify(report,null,2)+'\n');
await writeFile(join(pointer.backupFolder,'installation-journal.json'),JSON.stringify({sha256:staged.sha,phase:'staged-not-executed',images:[],backupVerified:true},null,2)+'\n');
console.log(JSON.stringify({staged:true,sha256:staged.sha,counts,orderable:report.orderable,reviewHolds:report.sourceReviewHolds,importsExecuted:0,backupVerified:true}));
