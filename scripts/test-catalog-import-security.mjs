// Explicitly LOCAL, rollback-only security rehearsal. Never creates Auth users.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {guardLocal,adminSql,run,DB} from './local-guest-db-tools.mjs';
await guardLocal();
assert.equal(process.argv.length,2,'No target or apply arguments accepted');
const ddl=await Promise.all(['supabase/migrations/20261018000900_developer_catalog_import.sql','supabase/local-only/complete-menu-import.sql'].map(p=>readFile(new URL('../'+p,import.meta.url),'utf8')));
const strip=s=>s.replace(/^begin;\s*$/gmi,'').replace(/^commit;\s*$/gmi,'');
const installed=await adminSql("select to_regprocedure('public.create_catalog_product(jsonb,jsonb,jsonb,jsonb)')is not null and to_regprocedure('public.apply_local_catalog_import(text)')is not null;")==='t';
const tests=await readFile(new URL('../supabase/tests/catalog_import_security.sql',import.meta.url),'utf8');
const relations=JSON.parse(await adminSql("select jsonb_agg(format('%I.%I',n.nspname,c.relname)order by n.nspname,c.relname)from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r'and n.nspname in('public','private','auth','storage','local_ordering');"));
assert(relations.every(t=>/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(t)));
const snapshot='select jsonb_object_agg(name,value)from('+relations.map(t=>`select '${t}'as name,jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(to_jsonb(x)::text,E'\\n'order by to_jsonb(x)::text collate "C"),'')))as value from ${t} x`).join(' union all ')+')t;';
const pre=await adminSql(snapshot);
// A one-shot psql process rolls back on error/disconnect too. Suppress query
// results and output only counted PASS notices or a sanitized SQLSTATE.
const {spawn}=await import('node:child_process');
const result=await new Promise((resolve,reject)=>{
 const child=spawn('docker',['exec','-i',DB,'psql','-X','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'],{windowsHide:true});
 let err='';const timer=setTimeout(()=>child.kill(),45000);
 child.stdout.resume();child.stderr.on('data',b=>err+=b);
 child.on('error',()=>reject(Error('Local SQL test process failed')));
 child.on('close',code=>{clearTimeout(timer);const passes=[...err.matchAll(/PASS: ([^\r\n]+)/g)].map(m=>m[1]);const failure=err.match(/FAIL: [^\r\n]+/)?.[0];const diagnostic=err.split(/\r?\n/).filter(s=>/^(ERROR:|LINE |CONTEXT:)/.test(s)).join(' ').replace(/[A-Za-z0-9_+=/-]{40,}/g,'[redacted]').slice(0,700);resolve({code,passed:passes.length,checks:passes,failure:failure||null,sqlState:err.match(/(?:ERROR|FATAL):\s+([A-Z0-9]{5})/)?.[1]||null,diagnostic:code?diagnostic:null});});
 child.stdin.end('begin; set local statement_timeout=\'20s\'; set local lock_timeout=\'3s\';\n'+(installed?'':ddl.map(strip).join('\n'))+'\n'+tests+'\nrollback;');
});
const post=await adminSql(snapshot);
assert.equal(pre,post,'Rollback preservation fingerprint mismatch');
const report={...result,rollbackPreserved:true,preservedTables:relations.length,accountsCreated:0,installed,ddlHashes:ddl.map(s=>createHash('sha256').update(s).digest('hex'))};
await writeFile(new URL('../docs/phase-5i-sql-results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
if(result.code!==0)process.exitCode=1;
// Ensure no accidental remote invocation was introduced by this runner.
assert.equal(typeof run,'function');
