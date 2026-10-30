// Synthetic PostgreSQL only. Reuses the repository's network-none/tmpfs fixture design.
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {productionBaseline} from './production-baseline.mjs';

export async function productionFixture(){
 const id=randomUUID(),name='earvins-launch-'+id.slice(0,8);
 async function command(args,input='',timeout=30000){
  return new Promise((resolve,reject)=>{const p=spawn('docker',args,{windowsHide:true,stdio:['pipe','pipe','pipe']});let out='',err='';
   const timer=setTimeout(()=>{p.kill();reject(Error('FIXTURE_DEADLINE'));},timeout);
   p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>err+=b);p.stdin.on('error',()=>{});
   p.on('error',()=>{clearTimeout(timer);reject(Error('FIXTURE_START'));});
   p.on('close',code=>{clearTimeout(timer);if(code===0)resolve(out);else reject(Object.assign(Error('FIXTURE_REJECTED'),{sqlstate:err.match(/ERROR:\s+([0-9A-Z]{5})/)?.[1],detail:err.slice(-1200)}));});p.stdin.end(input);
  });
 }
 const ctx=JSON.parse(await command(['context','inspect']));assert(ctx[0].Endpoints.docker.Host.startsWith('npipe:'));
 assert(!process.env.DOCKER_HOST||process.env.DOCKER_HOST.startsWith('npipe:'));
 const image=(await command(['image','inspect','public.ecr.aws/supabase/postgres:17.11.0.004','--format','{{.Id}}'])).trim();assert(/^sha256:[a-f0-9]{64}$/.test(image));
 let made=false,restored=false;
 async function inspect(){const m=JSON.parse(await command(['inspect',name]))[0];assert.equal(m.Config.Labels['earvins.launch'],id);assert.equal(m.HostConfig.NetworkMode,'none');assert.equal(Object.keys(m.HostConfig.PortBindings||{}).length,0);assert(m.Mounts.every(v=>v.Type==='tmpfs'));assert(m.HostConfig.ReadonlyRootfs);}
 async function close(){if(made){await inspect();await command(['rm','--force',name]);made=false;}}
 const sql=(text,db='postgres')=>{assert(['postgres','recovery_fixture'].includes(db));return command(['exec','-i',name,'psql','-X','-h','/tmp','-U','postgres','-d',db,'-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'],"set statement_timeout='15s';set lock_timeout='10s';\n"+text);};
 try{
  await command(['run','-d','--pull','never','--name',name,'--label','earvins.launch='+id,'--network','none','--read-only','--user','postgres','--memory','768m','--memory-swap','768m','--cpus','2','--tmpfs','/tmp:rw,nosuid,nodev,mode=1777,size=384m','--entrypoint','sh',image,'-c',"initdb -U postgres -D /tmp/fixture --no-locale --encoding=UTF8 --auth-local=trust --auth-host=reject >/tmp/init.log 2>&1 && exec postgres -D /tmp/fixture -c listen_addresses='' -c unix_socket_directories=/tmp -c shared_preload_libraries='' -c session_preload_libraries='' "]);made=true;await inspect();
  let ready=false;for(let n=0;n<50;n++){try{await command(['exec',name,'pg_isready','-h','/tmp','-U','postgres']);ready=true;break;}catch{await new Promise(r=>setTimeout(r,200));}}assert(ready);
  await sql(`create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
   create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean not null default false,banned_until timestamptz,deleted_at timestamptz);
   create function auth.uid()returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
   create function auth.jwt()returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
   create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text not null,metadata jsonb default '{}',unique(bucket_id,name));
   alter table storage.objects enable row level security;grant usage on schema public,auth,storage to anon,authenticated;grant select,insert,update,delete on storage.objects to anon,authenticated;
   create function storage.allow_any_operation(expected_operations text[])returns boolean language sql stable as $$select coalesce(current_setting('storage.operation',true),'')=any(expected_operations)$$;`);
  const plan=await productionBaseline();for(const e of plan)await sql(e.sql);
  return {sql,close,image,migrations:plan.map(({version,sha256})=>({version,sha256})),
   async restore(){assert(!restored);await inspect();await command(['exec',name,'pg_dump','-h','/tmp','-U','postgres','-d','postgres','--format=custom','--file=/tmp/synthetic.dump']);
    await command(['exec',name,'createdb','-h','/tmp','-U','postgres','recovery_fixture']);
    await command(['exec',name,'pg_restore','-h','/tmp','-U','postgres','--dbname=recovery_fixture','--single-transaction','--exit-on-error','--no-owner','/tmp/synthetic.dump']);restored=true;
    const sha=(await command(['exec',name,'sha256sum','/tmp/synthetic.dump'])).split(' ')[0];assert(/^[a-f0-9]{64}$/.test(sha));return {archiveSha256:sha,target:'isolated-tmpfs',database:'recovery_fixture'};
   }};
 }catch(e){await close();throw e;}
}
