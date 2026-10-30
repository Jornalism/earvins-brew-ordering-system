// Explicitly approved disposable LOCAL PG17 tests. No application env, network,
// persistent mounts, hosted clients, real Auth records, passwords or accounts.
import{spawn}from'node:child_process';import{readFile,mkdir,writeFile}from'node:fs/promises';import{randomUUID,createHash}from'node:crypto';import assert from'node:assert/strict';
import{productionBaseline}from'./production-baseline.mjs';import{transactionalBody,legacyStorageGuard,storagePolicyGuard}from'./approval-a-sql.mjs';
const root=new URL('../',import.meta.url),runId=randomUUID(),image='public.ecr.aws/supabase/postgres:17.11.0.004';let checks=0;const results=[];
function start(args,input='',timeout=45000){
 const child=spawn('docker',args,{windowsHide:true,stdio:['pipe','pipe','pipe']});let out='',err='';
 const promise=new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill();reject(Error('Disposable command deadline'));},timeout);child.stdout.on('data',v=>out+=v);child.stderr.on('data',v=>err+=v);child.on('error',e=>{clearTimeout(timer);reject(e);});child.on('close',code=>{clearTimeout(timer);resolve({code,out,err});});child.stdin.on('error',()=>{});child.stdin.end(input);});return{child,promise};
}
async function cmd(args,input=''){const r=await start(args,input).promise;assert.equal(r.code,0,'Disposable command failed: '+r.err.slice(-600));return r;}
const context=JSON.parse((await cmd(['context','inspect'])).out);assert(context[0].Endpoints.docker.Host.startsWith('npipe:'));assert(!process.env.DOCKER_HOST||process.env.DOCKER_HOST.startsWith('npipe:'));
const imageId=(await cmd(['image','inspect',image,'--format','{{.Id}}'])).out.trim();assert(/^sha256:[a-f0-9]{64}$/.test(imageId));
const baseline=(await productionBaseline()).slice(0,13),manifest=JSON.parse(await readFile(new URL('deployment/approval-a/manifest.json',root),'utf8')),bundle=await readFile(new URL('deployment/approval-a/baseline-001-013.proposed.sql',root),'utf8');
assert.equal(createHash('sha256').update(bundle).digest('hex'),manifest.sqlSha256);assert.equal(manifest.entries.length,13);assert.equal(baseline.at(-1).version,'20261020001300');assert.equal(baseline[10].source,'deployment/workers/migration-011-production.proposed.sql');assert(!manifest.entries.some(e=>e.version==='20261021001400'));checks+=5;
for(let i=0;i<13;i++){assert.equal(baseline[i].sha256,manifest.entries[i].sha256);transactionalBody(baseline[i]);checks++;}
function specimen(body){const sql='-- synthetic\nbegin;\n'+body+'\ncommit;\n';return{sql,sha256:createHash('sha256').update(sql).digest('hex')};}
for(const sql of ['vacuum;','create database no;','alter system set work_mem=\'1MB\';','create index concurrently no on no(id);','commit; select 1;','rollback;','savepoint no;','\\connect elsewhere','drop tablespace no;']){assert.throws(()=>transactionalBody(specimen(sql)));checks++;}
assert.doesNotThrow(()=>transactionalBody(specimen("-- VACUUM is not executable here\nselect 'COMMIT;'; do $$begin perform 1; end$$;")));checks++;
assert.throws(()=>transactionalBody({...baseline[0],sql:baseline[0].sql+'-- changed'}),/checksum changed/);checks++;
const scaffold=`
create role postgres login createdb createrole noinherit nosuperuser nobypassrls noreplication;
alter database postgres owner to postgres;
create role anon nologin;create role authenticated nologin;create role service_role nologin;
create role fixture_auth_owner nologin;create role supabase_storage_admin nologin;
create schema auth authorization fixture_auth_owner;create schema storage authorization supabase_storage_admin;
create table auth.users(id uuid primary key,is_anonymous boolean not null default false,banned_until timestamptz,deleted_at timestamptz);
alter table auth.users owner to fixture_auth_owner;
create function auth.uid()returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
create function auth.jwt()returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text not null,metadata jsonb default '{}',unique(bucket_id,name));
alter table storage.buckets owner to supabase_storage_admin;alter table storage.objects owner to supabase_storage_admin;
alter table storage.objects enable row level security;
create function storage.allow_any_operation(expected_operations text[])returns boolean language sql stable as $$select coalesce(current_setting('storage.operation',true),'')=any(expected_operations)$$;
grant usage on schema auth,storage to postgres,anon,authenticated;
grant select,references on auth.users to postgres;
grant select,insert,update on storage.buckets to postgres;
grant select on storage.objects to postgres;
grant select,insert,update,delete on storage.objects to anon,authenticated;
`;
async function fixture(kind,delegated,fn){
 const name='earvins-6h-'+runId.slice(0,8)+'-'+kind;let created=false;
 try{
  const config=`initdb -U fixture_bootstrap -D /tmp/disposable-db --no-locale --encoding=UTF8 --auth-local=trust --auth-host=reject >/tmp/init.log 2>&1 && exec postgres -D /tmp/disposable-db -c listen_addresses='' -c unix_socket_directories=/tmp -c shared_preload_libraries='' -c session_preload_libraries=supautils -c supautils.privileged_role=fixture_bootstrap -c supautils.superuser=fixture_bootstrap -c 'supautils.policy_grants=${delegated?'[GRANT]':'{}'}'`.replace('[GRANT]','{"postgres":["storage.objects"]}');
  await cmd(['run','-d','--pull','never','--name',name,'--label','earvins.phase6h='+runId,'--network','none','--read-only','--user','postgres','--memory','512m','--cpus','1','--tmpfs','/tmp:rw,nosuid,nodev,mode=1777,size=256m','--entrypoint','sh',imageId,'-c',config]);created=true;
  const meta=JSON.parse((await cmd(['inspect',name])).out)[0];assert.equal(meta.Config.Labels['earvins.phase6h'],runId);assert.equal(meta.HostConfig.NetworkMode,'none');assert.deepEqual(meta.HostConfig.PortBindings,{});assert(meta.HostConfig.ReadonlyRootfs);assert(meta.Mounts.every(m=>m.Type==='tmpfs'));
  let ready=false;for(let n=0;n<45;n++){const r=await start(['exec',name,'pg_isready','-h','/tmp','-U','fixture_bootstrap']).promise;if(!r.code){ready=true;break;}await new Promise(r=>setTimeout(r,200));}assert(ready,'Disposable server unavailable');
  const args=(actor='postgres')=>['exec','-i',name,'psql','-X','-h','/tmp','-U',actor,'-d','postgres','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'];
  const sql=async(text,actor='postgres')=>{const r=await start(args(actor),text).promise;assert.equal(r.code,0,kind+': '+r.err.slice(-700));return r.out.trim();};
  const denied=async(text,pattern)=>{const r=await start(args(),text).promise;assert.notEqual(r.code,0);assert.match(r.err,pattern);checks++;};
  await sql(scaffold,'fixture_bootstrap');
  const privilege=JSON.parse(await sql("select json_build_object('super',rolsuper,'bypass',rolbypassrls,'member',pg_has_role('postgres','supabase_storage_admin','MEMBER'),'owner',pg_has_role('postgres','supabase_storage_admin','USAGE'),'library_registered',exists(select 1 from pg_settings where name='supautils.policy_grants'and context='sighup'))from pg_roles where rolname=current_user;"));assert.deepEqual(privilege,{super:false,bypass:false,member:false,owner:false,library_registered:true});checks++;
  const empty=async()=>{const s=JSON.parse(await sql("select json_build_object('schema',to_regnamespace('private')is not null,'history',to_regclass('supabase_migrations.schema_migrations')is not null,'roles',(select count(*)from pg_roles where rolname like 'earvins%'),'buckets',(select count(*)from storage.buckets));",'fixture_bootstrap'));assert.deepEqual(s,{schema:false,history:false,roles:0,buckets:0});checks++;};
  const complete=async()=>{
   const text=await sql("select version||'|'||encode(sha256(convert_to(statements[1],'UTF8')),'hex')from supabase_migrations.schema_migrations order by version;",'fixture_bootstrap');
   assert.deepEqual(text.split(/\r?\n/),baseline.map(e=>e.version+'|'+e.sha256),'Incomplete/drifted history');
   const s=JSON.parse(await sql("select json_build_object('tables',(select count(*)from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p')),'rls_off',(select count(*)from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')and c.relkind in('r','p')and not c.relrowsecurity),'products',(select count(*)from public.products),'orders',(select count(*)from public.orders),'auth_users',(select count(*)from auth.users),'tables_data',(select count(*)from public.cafe_tables),'local_role',exists(select 1 from pg_roles where rolname='earvins_local_order_server'),'has014',to_regprocedure('private.read_customer_catalog(uuid,uuid)')is not null);",'fixture_bootstrap'));
   assert.deepEqual(s,{tables:21,rls_off:0,products:0,orders:0,auth_users:0,tables_data:0,local_role:false,has014:false});checks++;
  };
  await fn({name,args,sql,denied,empty,complete});results.push({case:kind,pass:true,ordinaryOperatorSuper:false,tableOwnerMembership:false,delegationConfiguredInDisposableOnly:delegated});
 }finally{if(created){const m=JSON.parse((await cmd(['inspect',name])).out)[0];assert.equal(m.Config.Labels['earvins.phase6h'],runId);assert.equal(m.HostConfig.NetworkMode,'none');assert(m.Mounts.every(v=>v.Type==='tmpfs'));await cmd(['rm','--force',name]);}}
}
await fixture('restricted',false,async({denied,empty})=>{
 await denied('create policy fixture_denied on storage.objects for select using(false);',/42501/);
 await denied(bundle,/Storage policy authorization unconfirmed/);await empty();
});
await fixture('delegated',true,async({sql,denied,complete})=>{
 await sql("begin;create policy fixture_policy on storage.objects for select using(false);alter policy fixture_policy on storage.objects using(true);comment on policy fixture_policy on storage.objects is 'Disposable';drop policy fixture_policy on storage.objects;rollback;");checks++;
 await denied('create policy fixture_broad on storage.buckets for select using(true);',/42501/);
 await denied('alter table storage.objects disable row level security;',/42501/);
 await denied('drop table storage.objects;',/42501/);
 await denied(bundle.replace(storagePolicyGuard,legacyStorageGuard),/Storage policy ownership unconfirmed/);
 await sql(bundle);await complete();
 await denied(bundle,/Schema\/history changed/);await complete();
 await sql("update supabase_migrations.schema_migrations set statements=array['deliberate fixture drift']where version='20261015000100';",'fixture_bootstrap');
 await assert.rejects(complete,/Incomplete\/drifted history/);checks++;
});
await fixture('failure',true,async({denied,empty})=>{
 const marker='\n-- supabase/migrations/20261015000200_security_and_workflow.sql';assert(bundle.includes(marker));
 await denied(bundle.replace(marker,'\nselect 1/0;'+marker),/22012/);await empty();
});
await fixture('partial',true,async({sql,denied,complete})=>{
 await sql("create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key,statements text[],name text);insert into supabase_migrations.schema_migrations values('20261015000100',array['partial fixture'],'fixture');");
 await denied(bundle,/Schema\/history changed/);await assert.rejects(complete,/Incomplete\/drifted history/);checks++;
});
await fixture('disconnect',true,async({args,sql,empty,complete,denied})=>{
 async function interrupt(text,tag){
  const job=start(args(),`set application_name='${tag}';\n`+text,40000);let sleeping=false;
  for(let n=0;n<75;n++){const count=await sql(`select count(*)from pg_stat_activity where application_name='${tag}'and wait_event='PgSleep';`,'fixture_bootstrap');if(count==='1'){sleeping=true;break;}await new Promise(r=>setTimeout(r,200));}assert(sleeping,'Disconnect fixture never reached boundary');
  await sql(`select pg_terminate_backend(pid)from pg_stat_activity where application_name='${tag}'and datname='postgres'and usename='postgres';`,'fixture_bootstrap');const r=await job.promise;assert.notEqual(r.code,0);checks++;
 }
 assert(/\ncommit;\s*$/.test(bundle));await interrupt(bundle.replace(/\ncommit;\s*$/,'\nselect pg_sleep(20);\ncommit;\n'),'phase6h_before_'+runId);await empty();
 await interrupt(bundle+'\nselect pg_sleep(20);\n','phase6h_after_'+runId);await complete();await denied(bundle,/Schema\/history changed/);
});
const remaining=(await cmd(['ps','-a','--filter','label=earvins.phase6h='+runId,'--format','{{.Names}}'])).out.trim();assert.equal(remaining,'');checks++;
for(const e of baseline)assert.equal(createHash('sha256').update((await readFile(new URL(e.source,root),'utf8')).replaceAll('\r\n','\n')).digest('hex'),e.sha256);
const report={pass:true,checks,results,packageSha256:manifest.sqlSha256,containersRemoved:true,network:'none',ports:0,persistentMounts:0,hostedCalls:0,persistentDatabaseAccess:false,realAuthAccounts:0,sourceMigrationsUnchanged:true};
await mkdir(new URL('tmp/',root),{recursive:true});await writeFile(new URL('tmp/phase6h-wrapper-results.json',root),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
