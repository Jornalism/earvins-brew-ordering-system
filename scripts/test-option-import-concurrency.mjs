// Two independent LOCAL connections; every catalog operation ends in ROLLBACK.
import {spawn}from 'node:child_process';
import {readFile,writeFile}from 'node:fs/promises';
import assert from 'node:assert/strict';
import {guardLocal,adminSql,DB,q}from './local-guest-db-tools.mjs';
await guardLocal();assert.equal(process.argv.length,2);
const plan=JSON.parse(await readFile(new URL('../docs/phase-5j-installation-plan.json',import.meta.url),'utf8'));
const user=await adminSql("select user_id from public.user_roles where role='developer'and is_active limit 1;");
assert(/^[a-f0-9-]{36}$/.test(user));
const pid=plan.sqlPlan.entries.find(e=>e.action==='update').target.id;
const auth=`select set_config('request.jwt.claims',${q(JSON.stringify({sub:user,role:'authenticated',aal:'aal2'}))},true);set local role authenticated;`;
const relations=JSON.parse(await adminSql("select jsonb_agg(format('%I.%I',n.nspname,c.relname)order by n.nspname,c.relname)from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r'and n.nspname in('public','private','auth','storage','local_ordering');"));
assert(relations.every(t=>/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(t)));
const snapshot='select jsonb_object_agg(name,value)from('+relations.map(t=>`select '${t}'as name,jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(to_jsonb(x)::text,E'\\n'order by to_jsonb(x)::text collate "C"),'')))as value from ${t} x`).join(' union all ')+')t;';
const before=await adminSql(snapshot);
async function holding(sql,probe){
 let signal;const ready=new Promise(resolve=>signal=resolve);
 const p=spawn('docker',['exec','-i',DB,'psql','-X','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1'],{windowsHide:true});
 let out='';p.stderr.resume();p.stdout.on('data',b=>{out+=b;if(out.includes('OPTION_LOCK_READY'))signal();});
 const done=new Promise((resolve,reject)=>{p.on('error',()=>reject(Error('Local holder failed')));p.on('close',n=>n===0?resolve():reject(Error('Local holder SQL failed')));});
 const deadline=setTimeout(()=>p.kill(),12000);
 p.stdin.end(`begin;set local statement_timeout='8s';${sql};select 'OPTION_LOCK_READY';select pg_sleep(2);rollback;`);
 try{await Promise.race([ready,done.then(()=>{throw Error('Holder ended before lock');})]);await probe();await done;}finally{clearTimeout(deadline);if(p.exitCode===null)p.kill();}
}
let passed=0;
await holding(`${auth}select public.apply_local_catalog_import(${q(plan.sha256)})`,async()=>{
 let code;try{await adminSql(`begin;set local lock_timeout='250ms';update public.products set name=name where id=${q(pid)};rollback;`);}catch(e){code=e.code;}
 assert.equal(code,'55P03','Concurrent editor must wait for import row locks');passed++;
});
await holding(`select id from public.products where id=${q(pid)}for update`,async()=>{
 let code;try{await adminSql(`begin;set local lock_timeout='250ms';${auth}select public.apply_local_catalog_import(${q(plan.sha256)});rollback;`);}catch(e){code=e.code;}
 assert.equal(code,'55P03','Concurrent import must not overwrite a locked editor');passed++;
});
assert.equal(await adminSql(snapshot),before,'Independent-connection test changed original data');passed++;
const result={passed,independentConnections:true,importBlocksEditor:true,editorBlocksImport:true,rollbackPreserved:true,preservedTables:relations.length,actualImports:0};
await writeFile(new URL('../docs/phase-5j-option-concurrency.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
