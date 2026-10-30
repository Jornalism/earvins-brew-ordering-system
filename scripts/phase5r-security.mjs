// Explicit LOCAL operator migration; never link/push/reset or use hosted config.
import assert from 'node:assert/strict';import{readFile,writeFile}from'node:fs/promises';import{createHash}from'node:crypto';import{spawn}from'node:child_process';
import{guardLocal,adminSql,DB,ROOT,q}from'./local-guest-db-tools.mjs';
await guardLocal();const mode=process.argv[2];assert(['--rehearse','--apply','--test'].includes(mode));
const sql=await readFile(new URL('supabase/migrations/20261020001300_customer_catalog_visibility.sql',ROOT),'utf8');
const hold=await readFile(new URL('supabase/proposals/013_local_hold_registration.sql',ROOT),'utf8');
const overlay=await readFile(new URL('supabase/proposals/013_local_catalog_filter.sql',ROOT),'utf8');
const tests=await readFile(new URL('supabase/tests/customer_catalog_visibility.sql',ROOT),'utf8');
const strip=s=>s.replace(/^\s*(?:begin|commit|rollback);\s*$/gmi,'');
const sha=createHash('sha256').update(sql+hold+overlay+tests).digest('hex');
const tables=['public.products','public.product_sizes','public.product_sweetness_options','public.product_images','public.categories','public.menu_sections','public.orders','public.order_items','public.order_item_customizations','public.order_status_history','public.order_refunds','public.daily_queue_counters','public.cafe_tables','public.user_roles','auth.users','auth.mfa_factors','local_ordering.products','private.product_creation_requests','private.product_creation_events'];
const fingerprint=()=>adminSql('select jsonb_object_agg(n,v)from('+tables.map(t=>{
 const row='to_jsonb(x)'+(t==='auth.users'?"-array['updated_at','last_sign_in_at']":t==='auth.mfa_factors'?"-array['updated_at','last_challenged_at']":'');return`select '${t}'n,md5(coalesce(string_agg((${row})::text,E'\\n'order by (${row})::text collate "C"),''))v from ${t} x`;
}).join(' union all ')+')t;');
const before=await fingerprint();
const grantAudit=()=>adminSql("select md5(string_agg(jsonb_build_object('name',rolname,'super',rolsuper,'bypass',rolbypassrls,'createRole',rolcreaterole,'createDb',rolcreatedb)::text,E'\\n'order by rolname))from pg_roles;");
const rolesBefore=await grantAudit();
if(mode==='--apply'){
 const proof=JSON.parse(await readFile(new URL('docs/phase-5r-rehearsal.json',ROOT),'utf8'));
 const pointer=JSON.parse(await readFile(new URL('tmp/phase5r-backup-current.json',ROOT),'utf8'));
 const backup=JSON.parse(await readFile(pointer.backupFolder+'/verified.json','utf8'));
 assert(proof.success&&proof.sha===sha&&pointer.verified&&backup.verified&&backup.products===144);
 assert.equal(await adminSql("select count(*)from supabase_migrations.schema_migrations where version='20261020001300';"),'0');
 await adminSql("begin;set local statement_timeout='20s';set local lock_timeout='5s';"+strip(sql)+strip(hold)+strip(overlay)+`insert into supabase_migrations.schema_migrations(version,name,statements)values('20261020001300','customer_catalog_visibility',array[${q(sql)}]);commit;`);
 assert.equal(await fingerprint(),before,'Existing records changed during migration');assert.equal(await grantAudit(),rolesBefore,'Role flags changed');
 const report={appliedLocal:true,version:'20261020001300',heldRecords:4,sha,existingRecordsPreserved:true,roleFlagsPreserved:true};
 await writeFile(new URL('docs/phase-5r-migration.json',ROOT),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}else{
 const result=await new Promise((resolve,reject)=>{const child=spawn('docker',['exec','-i',DB,'psql','-X','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1'],{windowsHide:true});let diagnostics='';child.stdout.resume();child.stderr.on('data',b=>diagnostics+=b);const timer=setTimeout(()=>child.kill(),60000);child.on('error',reject);child.on('close',code=>{clearTimeout(timer);resolve({success:code===0,checks:[...diagnostics.matchAll(/PASS: ([^\r\n]+)/g)].map(x=>x[1]),error:code?diagnostics.split(/\r?\n/).filter(x=>x.startsWith('ERROR:')||x.startsWith('CONTEXT:')).join(' '):null});});child.stdin.end("begin;set local statement_timeout='15s';set local lock_timeout='3s';"+(mode==='--rehearse'?strip(sql)+strip(hold)+strip(overlay):'')+strip(tests)+'rollback;');});
 assert.equal(await fingerprint(),before,'Rollback fixtures changed existing records');assert.equal(await grantAudit(),rolesBefore,'Role flags changed');
 const report={...result,passed:result.checks.length,sha,existingRecordsPreserved:true};await writeFile(new URL(mode==='--rehearse'?'docs/phase-5r-rehearsal.json':'docs/phase-5r-sql-security.json',ROOT),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(!report.success)process.exitCode=1;
}
