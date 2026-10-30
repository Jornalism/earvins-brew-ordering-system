import {readFile,writeFile}from 'node:fs/promises';
import {createHash}from 'node:crypto';
import assert from 'node:assert/strict';
import {spawn}from 'node:child_process';
import {guardLocal,adminSql,DB,q}from './local-guest-db-tools.mjs';
await guardLocal();const mode=process.argv[2];assert(['--rehearse','--apply','--test'].includes(mode));
const root=new URL('../',import.meta.url),migration=await readFile(new URL('supabase/migrations/20261018001000_menu_sections.sql',root),'utf8'),overlay=await readFile(new URL('supabase/local-only/menu-section-catalog.sql',root),'utf8');
const sha=createHash('sha256').update(migration+overlay).digest('hex'),strip=s=>s.replace(/^begin;\s*$/gmi,'').replace(/^commit;\s*$/gmi,'');
const tables=JSON.parse(await adminSql("select jsonb_agg(format('%I.%I',n.nspname,c.relname)order by n.nspname,c.relname)from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r'and n.nspname in('public','private','auth','storage','local_ordering');"));
const fingerprint='select jsonb_object_agg(n,v)from('+tables.map(t=>`select '${t}'n,jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(to_jsonb(x)::text,E'\\n'order by to_jsonb(x)::text collate "C"),'')))v from ${t} x`).join(' union all ')+')x;';
const before=await adminSql(fingerprint);
if(mode==='--apply'){
 const proof=JSON.parse(await readFile(new URL('docs/phase-5k-migration-rehearsal.json',root),'utf8'));assert(proof.success&&proof.sha===sha);
 const backup=JSON.parse(await readFile(new URL('tmp/phase5k-backup-current.json',root),'utf8'));assert(backup.verified);
 assert.equal(await adminSql("select count(*)from supabase_migrations.schema_migrations where version='20261018001000';"),'0');
 await adminSql('begin;'+strip(migration)+strip(overlay)+`insert into supabase_migrations.schema_migrations(version,name,statements)values('20261018001000','menu_sections',array[${q(migration)}]);commit;`);
 console.log(JSON.stringify({appliedLocal:true,version:'20261018001000'}));process.exit(0);
}
const tests=await readFile(new URL('supabase/tests/menu_sections.sql',root),'utf8');
const result=await new Promise((resolve,reject)=>{
 const p=spawn('docker',['exec','-i',DB,'psql','-X','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'],{windowsHide:true});let err='';const timer=setTimeout(()=>p.kill(),45000);p.stdout.resume();p.stderr.on('data',b=>err+=b);p.on('error',reject);p.on('close',code=>{clearTimeout(timer);resolve({code,checks:[...err.matchAll(/PASS: ([^\r\n]+)/g)].map(m=>m[1]),diagnostic:code?err.split(/\r?\n/).filter(s=>/ERROR:|CONTEXT:/.test(s)).join(' ').slice(0,700):null});});p.stdin.end('begin;set local statement_timeout=\'15s\';'+(mode==='--rehearse'?strip(migration)+strip(overlay):'')+tests+'rollback;');
});
assert.equal(await adminSql(fingerprint),before,'Rollback changed existing rows');
const report={success:result.code===0,sha,...result,passed:result.checks.length,rollbackPreserved:true};await writeFile(new URL(mode==='--rehearse'?'docs/phase-5k-migration-rehearsal.json':'docs/phase-5k-security-results.json',root),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(!report.success)process.exitCode=1;
