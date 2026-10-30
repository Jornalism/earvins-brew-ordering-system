import {test}from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir}from 'node:fs/promises';
import {createHash}from 'node:crypto';
const root=new URL('../',import.meta.url);
test('hosted migration directory contains no LOCAL manifest functions or schema',async()=>{
 for(const file of await readdir(new URL('supabase/migrations/',root))){if(!file.endsWith('.sql'))continue;const sql=await readFile(new URL('supabase/migrations/'+file,root),'utf8');assert.doesNotMatch(sql,/local_ordering\.|apply_local_catalog_import|finalize_local_catalog_import|get_local_catalog_import_plan/);}
});
test('normal build/start scripts cannot install the LOCAL overlay',async()=>{
 const pkg=JSON.parse(await readFile(new URL('package.json',root),'utf8'));
 for(const script of Object.values(pkg.scripts))assert.doesNotMatch(script,/apply-local-catalog-security|complete-menu-import\.sql|supabase[/\\]local-only/);
 const installer=await readFile(new URL('scripts/apply-local-catalog-security.mjs',root),'utf8');
 assert.match(installer,/await guardLocal\(\)/);assert.match(installer,/--apply-local-security/);assert.doesNotMatch(installer,/db push|supabase link|db reset/);
});
test('applied SQL is unchanged and the LOCAL overlay is outside hosted migrations',async()=>{
 const report=JSON.parse(await readFile(new URL('docs/phase-5i-application-results.json',root),'utf8'));
 assert(report.applied&&report.localOnly);
 const files=['supabase/migrations/20261018000900_developer_catalog_import.sql','supabase/local-only/complete-menu-import.sql'];
 for(let i=0;i<files.length;i++)assert.equal(createHash('sha256').update(await readFile(new URL(files[i],root))).digest('hex'),report.ddlHashes[i]);
});
test('LOCAL option correction retains invoker security and adds no grants',async()=>{
 const code=await readFile(new URL('supabase/local-only/atomic-option-import-fix.sql',root),'utf8');
 assert.match(code,/security invoker set search_path=''/);
 assert.doesNotMatch(code,/^\s*(grant|revoke|create\s+role|alter\s+role|create\s+policy)\b/im);
 const evidence=JSON.parse(await readFile(new URL('docs/phase-5j-option-fix-application.json',root),'utf8'));
 assert(evidence.appliedLocally&&evidence.permissionMetadataUnchanged&&!evidence.catalogImported);
 assert.equal(createHash('sha256').update(code).digest('hex'),evidence.correctionSha256);
});
