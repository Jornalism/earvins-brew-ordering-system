// Approved disposable LOCAL PostgreSQL rehearsal only. Never imports app env,
// Supabase clients, persistent database helpers or existing database contents.
import {spawn} from 'node:child_process';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {production011Proposal} from './production-011-proposal.mjs';
import {productionBaseline,applyRehearsalEntry} from './production-baseline.mjs';
const root=new URL('../',import.meta.url),runId=randomUUID(),phase6d=process.argv.includes('--phase6d');
const image='public.ecr.aws/supabase/postgres:17.11.0.004';
async function command(args,input='',timeout=30000){
 return new Promise((resolve,reject)=>{
  const p=spawn('docker',args,{windowsHide:true,stdio:['pipe','pipe','pipe']});let out='',err='';
  const timer=setTimeout(()=>{p.kill();reject(Error('Disposable command deadline exceeded'));},timeout);
  p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>err+=b);p.on('error',reject);
  p.on('close',code=>{clearTimeout(timer);if(code===0)resolve({out,err});else reject(Error(`Disposable command failed: ${err.slice(-1600)}`));});
  p.stdin.on('error',()=>{});p.stdin.end(input);
 });
}
const context=JSON.parse((await command(['context','inspect'])).out);
assert(context[0].Endpoints.docker.Host.startsWith('npipe:'),'Only the local Windows Docker engine is permitted');
const imageId=(await command(['image','inspect',image,'--format','{{.Id}}'])).out.trim();assert(/^sha256:[a-f0-9]{64}$/.test(imageId));
const original=await readFile(new URL('supabase/migrations/20261020001100_guarded_menu_section_removal.sql',root),'utf8');
const proposal=await readFile(new URL('deployment/workers/migration-011-production.proposed.sql',root),'utf8');
assert.equal(production011Proposal(original).replaceAll('\r\n','\n').trim(),proposal.replaceAll('\r\n','\n').trim());
const scaffold=`
create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean not null default false,banned_until timestamptz,deleted_at timestamptz);
create function auth.uid()returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'$$;
`;
// auth.uid must return uuid, not text; use an explicit cast in the stand-in.
const authSql=scaffold.replace("select nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'","select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid")+`
create function auth.jwt()returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text not null,metadata jsonb default '{}',unique(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema public,auth,storage to anon,authenticated;
grant select,insert,update,delete on storage.objects to anon,authenticated;
create function storage.allow_any_operation(expected_operations text[])returns boolean language sql stable as $$select coalesce(current_setting('storage.operation',true),'')=any(expected_operations)$$;
`;
const files=(await readdir(new URL('supabase/migrations/',root))).filter(f=>phase6d?f.endsWith('.sql'):/^2026.*00(0[1-9]|10)00_/.test(f)).sort();
assert.equal(files.length,phase6d?13:10);
const baseline=(await Promise.all(files.map(f=>phase6d&&f.includes('001100_')?proposal:readFile(new URL('supabase/migrations/'+f,root),'utf8')))).join('\n');
const tests=await readFile(new URL('supabase/tests/menu_section_removal.sql',root),'utf8');
const seed=`insert into auth.users(id)values('6c000000-0000-4000-8000-000000000001');
insert into public.user_roles(user_id,role)values('6c000000-0000-4000-8000-000000000001','developer');
insert into public.categories(id,slug,name)values('6c000000-0000-4000-8000-000000000002','fixture','Fixture');`;
const strip=sql=>sql.replace(/^\s*(begin|commit|rollback);\s*$/gmi,'');
const results=[];
for(const withLocalRole of phase6d?[false]:[false,true]){
 const name='earvins-6c-'+runId.slice(0,8)+(withLocalRole?'-present':'-absent');let created=false;
 try{
  await command(['run','-d','--pull','never','--name',name,'--label','earvins.phase6c='+runId,'--network','none','--read-only','--user','postgres','--memory','512m','--cpus','1','--tmpfs','/tmp:rw,nosuid,nodev,mode=1777,size=256m','--entrypoint','sh',imageId,'-c',"initdb -D /tmp/disposable-db --no-locale --encoding=UTF8 --auth-local=trust --auth-host=reject >/tmp/init.log 2>&1 && exec postgres -D /tmp/disposable-db -c listen_addresses='' -c unix_socket_directories=/tmp -c shared_preload_libraries=''" ]);created=true;
  const meta=JSON.parse((await command(['inspect',name])).out)[0];
  assert.equal(meta.Config.Labels['earvins.phase6c'],runId);assert.equal(meta.HostConfig.NetworkMode,'none');
  assert.deepEqual(meta.HostConfig.PortBindings,{});assert.equal(meta.HostConfig.ReadonlyRootfs,true);
  assert(meta.Mounts.every(m=>m.Type==='tmpfs'),'No host or persistent mounts allowed');
  let ready=false;for(let n=0;n<50;n++){try{await command(['exec',name,'pg_isready','-h','/tmp','-U','postgres'], '',3000);ready=true;break;}catch{await new Promise(r=>setTimeout(r,200));}}assert(ready,'Disposable PostgreSQL failed readiness');
  const sql=async s=>command(['exec','-i',name,'psql','-X','-h','/tmp','-U','postgres','-d','postgres','-qAt','-v','ON_ERROR_STOP=1'],s);
  let baselineReplaySkipped=0;
  if(phase6d){
   const plan=await productionBaseline(),ledger=new Map();await sql(authSql);
   for(const entry of plan)await applyRehearsalEntry(entry,ledger,sql);
   for(const entry of plan)if(!await applyRehearsalEntry(entry,ledger,sql))baselineReplaySkipped++;
   assert.equal(baselineReplaySkipped,14);await sql(seed);
   await assert.rejects(applyRehearsalEntry({...plan[0],sha256:'0'.repeat(64)},ledger,()=>{throw Error('Must not execute altered history');}),/checksum changed/);
  }else await sql(authSql+baseline+(withLocalRole?'create role earvins_local_order_server nologin noinherit nobypassrls;':'')+proposal+seed);
  let productionChecks=[];
  if(phase6d){
   const test=await sql(await readFile(new URL('supabase/tests/phase6d_production.sql',root),'utf8'));
   productionChecks=[...test.err.matchAll(/PASS: ([^\r\n]+)/g)].map(m=>m[1]);assert(productionChecks.length>=25);
  }
  const optionalCount=(await sql("select count(*) from pg_roles where rolname='earvins_local_order_server';")).out.trim();assert.equal(optionalCount,withLocalRole?'1':'0');
  // Reuse focused existing authorization/dependency/audit checks with fake SQL
  // claims and no real Auth service. Every fixture change is rolled back.
  const outcome=await sql("begin;set local statement_timeout='8s';set local lock_timeout='2s';"+strip(tests)+'rollback;');
  const checks=[...outcome.err.matchAll(/PASS: ([^\r\n]+)/g)].map(m=>m[1]);assert.equal(checks.length,19,'Focused suite count changed; review required');
  const state=(await sql("select jsonb_build_object('products',(select count(*)from public.products),'sections',(select count(*)from public.menu_sections),'audit',(select count(*)from private.menu_section_removal_audit),'orders',(select count(*)from public.orders),'actors',(select count(*)from auth.users));")).out.trim();
  assert.deepEqual(JSON.parse(state),{products:0,sections:0,audit:0,orders:0,actors:1});
  // Roll back an otherwise successful removal as an independent assertion.
  const rollback=await sql(`begin;set local request.jwt.claims='{"sub":"6c000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';set local role authenticated;
select public.manage_menu_section('6c000000-0000-4000-8000-000000000003','Rollback section',1,true,null);
select public.remove_unused_menu_section('6c000000-0000-4000-8000-000000000003',(select updated_at from public.menu_sections where id='6c000000-0000-4000-8000-000000000003'),'Rollback section');rollback;
select count(*) from public.menu_sections;select count(*) from private.menu_section_removal_audit;`);
  assert.deepEqual(rollback.out.trim().split(/\r?\n/).slice(-2),['0','0']);
  // Commit only a disposable section fixture, then deliberately fail AFTER its
  // successful removal/audit. Connection close must roll back the entire failed
  // transaction, restoring the section and leaving no audit row.
  const actor=`set request.jwt.claims='{"sub":"6c000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';set role authenticated;`;
  await sql(actor+`select public.manage_menu_section('6c000000-0000-4000-8000-000000000004','Failure section',2,true,null);`);
  let failed=false;try{await sql(`begin;`+actor+`select public.remove_unused_menu_section('6c000000-0000-4000-8000-000000000004',(select updated_at from public.menu_sections where id='6c000000-0000-4000-8000-000000000004'),'Failure section');select 1/0;commit;`);}catch(e){assert.match(e.message,/division by zero/);failed=true;}assert(failed);
  const recovered=(await sql("select count(*)from public.menu_sections;select count(*)from private.menu_section_removal_audit;")).out.trim().split(/\r?\n/);assert.deepEqual(recovered,['1','0']);
  results.push({optionalLocalRole:withLocalRole,postgres:'17.11',migrationAppliedOnlyToDisposable:true,checks:checks.length+4+productionChecks.length,baselineReplaySkipped,productionChecks,checkNames:checks,rollbackClean:true,failedTransactionRestoredSection:true});
 }finally{
  if(created){const m=JSON.parse((await command(['inspect',name])).out)[0];assert.equal(m.Config.Labels['earvins.phase6c'],runId);assert.equal(m.HostConfig.NetworkMode,'none');assert(m.Mounts.every(v=>v.Type==='tmpfs'));await command(['rm','--force',name]);}
 }
}
const remaining=(await command(['ps','-a','--filter','label=earvins.phase6c='+runId,'--format','{{.Names}}'])).out.trim();assert.equal(remaining,'');
const report={pass:true,checks:results.reduce((n,r)=>n+r.checks,0),results,disposableContainersRemoved:true,persistentDatabaseAccess:false,network:'none',ports:0,volumes:0,realAuthAccounts:0};
await mkdir(new URL('tmp/',root),{recursive:true});await writeFile(new URL(phase6d?'tmp/phase6d-rehearsal-results.json':'tmp/phase6c-rehearsal-results.json',root),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,results:results.map(r=>({...r,checkNames:undefined}))}));
