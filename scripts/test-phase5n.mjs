// Guarded LOCAL rollback-only security checks. No permanent fixtures/accounts.
import {readFile,writeFile}from 'node:fs/promises';
import {createHash}from 'node:crypto';
import {spawn}from 'node:child_process';
import assert from 'node:assert/strict';
import {guardLocal,adminSql,run,DB,ROOT}from './local-guest-db-tools.mjs';
await guardLocal();
const tables=['public.products','public.product_sizes','public.product_sweetness_options','public.product_images','public.menu_sections','public.categories','public.orders','public.order_items','public.order_item_customizations','public.order_status_history','public.order_refunds','public.daily_queue_counters','public.cafe_tables','public.user_roles','auth.mfa_factors','local_ordering.products','local_ordering.catalog_import_plans','local_ordering.catalog_import_runs','storage.objects'];
const fingerprints=async()=>JSON.parse(await adminSql('select jsonb_object_agg(n,v)from('+tables.map(t=>`select '${t}'n,jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(to_jsonb(x)::text,E'\\n'order by to_jsonb(x)::text collate "C"),'')))v from ${t} x`).join(' union all ')+')q;'));
const auth=async()=>await adminSql("select md5(coalesce(string_agg((to_jsonb(u)-array['updated_at','last_sign_in_at'])::text,E'\\n'order by id),''))from auth.users u;");
const storage=async()=>createHash('sha256').update(await run('docker',['exec','supabase_storage_Earvins-Brew-Website','sh','-c','cd /mnt && find . -type f -print0 | sort -z | xargs -0 sha256sum'])).digest('hex');
const before=await fingerprints(),authBefore=await auth(),storageBefore=await storage(),results=[];
const phase5q=process.argv.includes('--phase5q');
assert.equal(before['public.products'].count,phase5q?144:143);assert.equal(before['public.orders'].count,3);assert.equal(before['public.cafe_tables'].count,8);
for(const file of ['catalog_import_security.sql','menu_sections.sql']){
 const sql=await readFile(new URL('supabase/tests/'+file,ROOT),'utf8')+(file==='menu_sections.sql'?await readFile(new URL('supabase/tests/phase5n_sections.sql',ROOT),'utf8'):'');
 const result=await new Promise((resolve,reject)=>{const child=spawn('docker',['exec','-i',DB,'psql','-X','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1'],{windowsHide:true});let err='';const timer=setTimeout(()=>child.kill(),45000);child.stdout.resume();child.stderr.on('data',b=>err+=b);child.on('error',reject);child.on('close',code=>{clearTimeout(timer);resolve({suite:file,success:code===0,checks:[...err.matchAll(/PASS: ([^\r\n]+)/g)].map(m=>m[1]),error:code?err.split(/\r?\n/).find(l=>l.startsWith('ERROR:')):null});});child.stdin.end("begin;set local statement_timeout='15s';set local lock_timeout='3s';"+sql+'rollback;');});
 results.push(result);if(!result.success)break;
}
assert.deepEqual(await fingerprints(),before,'Business data changed');assert.equal(await auth(),authBefore,'Auth identity/credential fields changed');assert.equal(await storage(),storageBefore,'Storage bytes changed');
const result={success:results.every(r=>r.success),passed:results.reduce((n,r)=>n+r.checks.length,0),results,protectedTablesCompared:tables.length,existingDataPreserved:true,authPreserved:true,storagePreserved:true,products:before['public.products'].count,orders:3,tables:8};
await writeFile(new URL(phase5q?'docs/phase-5q-regression-results.json':'docs/phase-5n-security-results.json',ROOT),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));if(!result.success)process.exitCode=1;
