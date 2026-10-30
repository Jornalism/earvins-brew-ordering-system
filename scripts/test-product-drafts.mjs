// LOCAL migration rehearsal/application; every security fixture rolls back.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {guardLocal,adminSql,ROOT,DB,q} from './local-guest-db-tools.mjs';
await guardLocal();const mode=process.argv[2];assert(['--rehearse','--apply','--test'].includes(mode));
const sql=await readFile(new URL('supabase/migrations/20261020001200_developer_product_drafts.sql',ROOT),'utf8'),sha=createHash('sha256').update(sql).digest('hex'),strip=s=>s.replace(/^begin;\s*$/gmi,'').replace(/^commit;\s*$/gmi,'');
const tables=JSON.parse(await adminSql("select jsonb_agg(format('%I.%I',n.nspname,c.relname))from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r'and n.nspname in('public','private','auth','storage','local_ordering');"));
const fingerprint=()=>adminSql('select jsonb_object_agg(n,v)from('+tables.map(t=>`select '${t}'n,md5(coalesce(string_agg((to_jsonb(x)${t==='public.products'?"-'catalog_publication_state'":''})::text,E'\\n'order by (to_jsonb(x)${t==='public.products'?"-'catalog_publication_state'":''})::text collate "C"),''))v from ${t} x`).join(' union all ')+')t;');
const before=await fingerprint();
if(mode==='--apply'){
 const proof=JSON.parse(await readFile(new URL('docs/phase-5p-rehearsal.json',ROOT),'utf8')),backup=JSON.parse(await readFile(new URL('tmp/phase5n-backup-current.json',ROOT),'utf8'));
 assert(proof.success&&proof.sha===sha&&backup.verified);assert.equal(await adminSql("select count(*)from supabase_migrations.schema_migrations where version='20261020001200';"),'0');
 await adminSql('begin;'+strip(sql)+`insert into supabase_migrations.schema_migrations(version,name,statements)values('20261020001200','developer_product_drafts',array[${q(sql)}]);commit;`);
 assert.equal(await fingerprint(),before,'Existing data changed');console.log(JSON.stringify({appliedLocal:true,version:'20261020001200',existingDataUnchanged:true}));process.exit(0);
}
const tests=await readFile(new URL('supabase/tests/product_drafts.sql',ROOT),'utf8');
const result=await new Promise((resolve,reject)=>{const p=spawn('docker',['exec','-i',DB,'psql','-X','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1'],{windowsHide:true});let err='';p.stdout.resume();p.stderr.on('data',b=>err+=b);const timer=setTimeout(()=>p.kill(),60000);p.on('error',reject);p.on('close',code=>{clearTimeout(timer);resolve({success:code===0,passed:[...err.matchAll(/PASS: ([^\r\n]+)/g)].length,checks:[...err.matchAll(/PASS: ([^\r\n]+)/g)].map(m=>m[1]),error:code?err.split(/\r?\n/).filter(l=>l.startsWith('ERROR:')||l.startsWith('CONTEXT:')).join(' '):null});});p.stdin.end("begin;set local statement_timeout='15s';set local lock_timeout='3s';"+(mode==='--rehearse'?strip(sql):'')+tests+'rollback;');});
assert.equal(await fingerprint(),before,'Rollback changed protected data');
const report={...result,sha,protectedTables:tables.length,existingRecordsPreserved:true};
await writeFile(new URL(mode==='--rehearse'?'docs/phase-5p-rehearsal.json':'docs/phase-5p-security-results.json',ROOT),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(!report.success)process.exitCode=1;
