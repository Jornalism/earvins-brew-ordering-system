// LOCAL function correction/testing only. Every import attempt ends in ROLLBACK.
import {readFile,writeFile}from 'node:fs/promises';
import {createHash}from 'node:crypto';
import {spawn}from 'node:child_process';
import assert from 'node:assert/strict';
import {guardLocal,adminSql,run,DB,q}from './local-guest-db-tools.mjs';
const mode=process.argv[2];assert(['--rehearse-fix','--apply-fix','--test-installed'].includes(mode)&&process.argv.length===3);
await guardLocal();
const root=new URL('../',import.meta.url);
const correction=await readFile(new URL('supabase/local-only/atomic-option-import-fix.sql',root),'utf8');
const sha=createHash('sha256').update(correction).digest('hex');
assert.doesNotMatch(correction,/^\s*(grant|revoke|create\s+role|alter\s+role|create\s+policy)\b/im);
assert.equal((correction.match(/create or replace function/g)||[]).length,1);
const strip=s=>s.replace(/^begin;\s*$/gmi,'').replace(/^commit;\s*$/gmi,'');
const user=await adminSql("select user_id from public.user_roles where role='developer'and is_active order by user_id limit 1;");
assert(/^[a-f0-9-]{36}$/.test(user));
const claims=JSON.stringify({sub:user,role:'authenticated',aal:'aal2'});
const plan=JSON.parse(await readFile(new URL('docs/phase-5j-installation-plan.json',root),'utf8'));
assert(/^[a-f0-9]{64}$/.test(plan.sha256));
const staged=JSON.parse(await adminSql(`select plan from local_ordering.catalog_import_plans where sha256=${q(plan.sha256)};`));
assert.deepEqual(staged,plan.sqlPlan,'Use exact staged plan; never restage or silently recompile');
const relations=JSON.parse(await adminSql("select jsonb_agg(format('%I.%I',n.nspname,c.relname)order by n.nspname,c.relname)from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r'and n.nspname in('public','private','auth','storage','local_ordering');"));
assert(relations.every(t=>/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(t)));
const snapshot='select jsonb_object_agg(name,value)from('+relations.map(t=>`select '${t}'as name,jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(to_jsonb(x)::text,E'\\n'order by to_jsonb(x)::text collate "C"),'')))as value from ${t} x`).join(' union all ')+')t;';
const before=await adminSql(snapshot);
const aclSql="select jsonb_build_object('owner',proowner,'acl',proacl,'definer',prosecdef,'settings',proconfig)from pg_proc where oid='public.apply_local_catalog_import(text)'::regprocedure;";
const acl=await adminSql(aclSql);
const currentHash=await adminSql("select md5(pg_get_functiondef('public.apply_local_catalog_import(text)'::regprocedure));");
const imageHash=async()=>createHash('sha256').update(await run('docker',['exec','supabase_storage_Earvins-Brew-Website','sh','-c','cd /mnt && find . -type f -print0 | sort -z | xargs -0 sha256sum'])).digest('hex');
const imagesBefore=await imageHash();
if(mode==='--apply-fix'){
 const proof=JSON.parse(await readFile(new URL('docs/phase-5j-option-fix-rehearsal.json',root),'utf8'));
 assert(proof.success&&proof.correctionSha256===sha&&proof.originalFunctionHash===currentHash&&proof.completeMenu.requiredNewSizeRows===26&&proof.completeMenu.passed===true&&proof.rollbackPreserved&&proof.permissionMetadataUnchanged);
 await adminSql(correction);
 assert.equal(await adminSql(aclSql),acl,'CREATE OR REPLACE changed existing privileges');
 assert.equal(await adminSql(snapshot),before,'Function-only correction changed data');
 assert.equal(await imageHash(),imagesBefore);
 const result={appliedLocally:true,correctionSha256:sha,permissionMetadataUnchanged:true,dataTablesPreserved:relations.length,storagePreserved:true,catalogImported:false};
 await writeFile(new URL('docs/phase-5j-option-fix-application.json',root),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result));
 process.exit(0);
}
async function sqlTest(body){
 return new Promise((resolve,reject)=>{
  const child=spawn('docker',['exec','-i',DB,'psql','-X','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'],{windowsHide:true});
  let err='',out='';const timer=setTimeout(()=>child.kill(),45000);
  child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>err+=b);
  child.on('error',()=>reject(Error('Local test start failed')));
  child.on('close',code=>{clearTimeout(timer);resolve({code,checks:[...err.matchAll(/PASS: ([^\r\n]+)/g)].map(m=>m[1]),rows:out.split(/\r?\n/).filter(s=>s.startsWith('{')).map(s=>JSON.parse(s)),diagnostic:code?err.split(/\r?\n/).filter(s=>/^(ERROR:|LINE |CONTEXT:)/.test(s)).join(' ').replace(/[A-Za-z0-9_+=/-]{40,}/g,'[redacted]').slice(0,750):null});});
  child.stdin.end("begin;set local statement_timeout='20s';set local lock_timeout='3s';\n"+(mode==='--rehearse-fix'?strip(correction):'')+'\n'+body+'\nrollback;');
 });
}
const base=await readFile(new URL('supabase/tests/catalog_import_security.sql',root),'utf8');
const extra=await readFile(new URL('supabase/tests/atomic_option_import.sql',root),'utf8');
const fixtures=await sqlTest(base+'\n'+extra);
assert.equal(await adminSql(snapshot),before,'Fixture rollback changed existing data');
console.log(JSON.stringify({stage:'fixture-tests',code:fixtures.code,passed:fixtures.checks.length,diagnostic:fixtures.diagnostic,rollbackPreserved:true}));
if(fixtures.code!==0)process.exit(1);
// Exact staged menu, fixed hash, no account creation and NO persistent execution.
const rehearsal=await sqlTest(`select set_config('request.jwt.claims',${q(claims)},true);set local role authenticated;
select public.apply_local_catalog_import(${q(plan.sha256)});
select public.apply_local_catalog_import(${q(plan.sha256)});
reset role;
select jsonb_build_object('products',(select count(*)from public.products),'archived',(select count(*)from public.products where is_archived),'nonArchived',(select count(*)from public.products where not is_archived),'orders',(select count(*)from public.orders),'holdsUnavailable',(select count(*)from public.products where id in(${plan.sqlPlan.entries.filter(e=>e.action==='hold').map(e=>q(e.target.id)+'::uuid').join(',')})and not is_available and not is_archived),'registeredSourceEntries',(select cardinality(registered_ids)from local_ordering.catalog_import_runs where sha256=${q(plan.sha256)}),'newRequiredSizes',(select count(*)from public.product_sizes where id in(${plan.sqlPlan.entries.filter(e=>e.action==='update').flatMap(e=>e.target.sizes.filter(s=>!e.before.sizes.some(o=>o.id===s.id))).map(s=>q(s.id)+'::uuid').join(',')})));
`);
const after=await adminSql(snapshot);assert.equal(after,before,'Complete-menu rollback changed existing records');
assert.equal(await adminSql(aclSql),acl);assert.equal(await imageHash(),imagesBefore);
const menu=rehearsal.rows.find(r=>r.products!==undefined);
console.log(JSON.stringify({stage:'complete-menu',code:rehearsal.code,diagnostic:rehearsal.diagnostic,observed:menu||null,rollbackPreserved:true}));
if(rehearsal.code!==0)process.exit(1); // STOP on a second conflict; never apply.
assert.deepEqual(menu,{products:120,archived:28,nonArchived:92,orders:3,holdsUnavailable:4,registeredSourceEntries:88,newRequiredSizes:26});
assert.deepEqual(rehearsal.rows.filter(r=>typeof r.applied==='boolean'),[{applied:true,idempotent:false},{applied:false,idempotent:true}]);
if(mode==='--rehearse-fix')assert.equal(await adminSql("select md5(pg_get_functiondef('public.apply_local_catalog_import(text)'::regprocedure));"),currentHash,'Candidate function definition must roll back too');
const result={success:true,mode,correctionSha256:sha,originalFunctionHash:currentHash,fixtureChecks:fixtures.checks,completeMenu:{passed:true,...menu,requiredNewSizeRows:26,operations:{update:76,create:12,archive:28,hold:4},idempotentRetry:true},rollbackPreserved:true,preservedTables:relations.length,storagePreserved:true,permissionMetadataUnchanged:true,accountsCreated:0,actualCatalogImports:0};
await writeFile(new URL(mode==='--rehearse-fix'?'docs/phase-5j-option-fix-rehearsal.json':'docs/phase-5j-option-fix-installed-tests.json',root),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({success:true,fixtures:fixtures.checks.length,fullMenuPassed:true,requiredNewSizeRows:26,rollbackPreserved:true,actualImports:0}));
