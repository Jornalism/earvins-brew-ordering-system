// Host orchestrator: no app env/credentials; no host ports; no Docker socket in
// the runner. Every SQL write targets a new, labelled memory-only container.
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID,randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../../',import.meta.url)),here=fileURLToPath(new URL('./',import.meta.url));
const id=randomUUID(),prefix='earvins-phase5f-'+id.slice(0,8),image='earvins-phase5f-tools:local',runnerImage='earvins-phase5f-worker:local';
let folder,network=false,stage='isolation';const created=[],children=new Set();
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{for(const c of children)c.kill();});
function run(cmd,args,input){return new Promise((resolve,reject)=>{
 const env={...process.env,DO_NOT_TRACK:'1',WRANGLER_SEND_METRICS:'false'};
 if(cmd==='powershell.exe')for(const k of Object.keys(env))if(k.toLowerCase()==='psmodulepath')delete env[k];
 const child=spawn(cmd,args,{cwd:root,env,windowsHide:true});children.add(child);let out='',err='';
 child.stdout.on('data',x=>out+=x);child.stderr.on('data',x=>err+=x);
 const timeout=setTimeout(()=>{child.kill();reject(Error('process deadline'));},180000);
 child.on('error',()=>{clearTimeout(timeout);children.delete(child);reject(Error('process start'));});
 child.on('close',c=>{clearTimeout(timeout);children.delete(child);if(c===0)resolve(out.trim());else reject(Object.assign(Error('process failed'),{output:out,diagnostics:cmd==='docker'&&args.includes('/tools/client.mjs')?err.slice(-3500):'',code:err.match(/ERROR:\s+([A-Z0-9]{5})/)?.[1]||'PROCESS'}));});child.stdin.end(input);
});}
const docker=(args,input)=>run('docker',args,input),q=v=>"'"+String(v).replaceAll("'","''")+"'";
async function inspect(name){const i=JSON.parse(await docker(['inspect',name]))[0];assert.equal(i.Config.Labels['earvins.phase5f'],id);assert(i.Name.startsWith('/'+prefix+'-'));return i;}
async function sql(text){await inspect(prefix+'-db');return docker(['exec','-i',prefix+'-db','psql','-X','-U','postgres','-d','postgres','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate'],text);}
async function start(suffix,args,tool=image,cmd=[]){const name=prefix+'-'+suffix;await docker(['run','-d','--name',name,'--label',`earvins.phase5f=${id}`,'--network',prefix,'--network-alias','tls-'+suffix,'--mount',`type=bind,source=${folder},target=/experiment,readonly`,'--tmpfs','/run/certs:rw,noexec,nosuid,size=1m','--memory','512m','--cpus','1',...args,tool,...cmd]);created.push(name);const i=await inspect(name);assert.deepEqual(Object.keys(i.NetworkSettings.Networks),[prefix]);assert.equal(i.HostConfig.Privileged,false);assert.equal(Object.keys(i.HostConfig.PortBindings||{}).length,0);assert(Object.values(i.NetworkSettings.Ports).every(v=>!v||v.length===0));const normalize=s=>s.replace(/^\/run\/desktop\/mnt\/host\//,'').replace(/^\/host_mnt\//,'').replace(/^([a-z])\//i,'$1:/').replaceAll('\\','/').toLowerCase();assert(i.Mounts.every(m=>m.Type==='tmpfs'||(m.Type==='bind'&&m.Destination==='/experiment'&&m.RW===false&&normalize(m.Source)===normalize(folder))));return name;}
try{
 assert.equal(await docker(['info','--format','{{.OSType}}']),'linux');assert(JSON.parse(await docker(['context','inspect']))[0].Endpoints.docker.Host.startsWith('npipe:'));
 for(const [tag,label]of[[image,'5f'],[runnerImage,'5f-worker']])assert.equal(JSON.parse(await docker(['image','inspect',tag]))[0].Config.Labels['earvins.phase'],label);
 folder=await mkdtemp(join(tmpdir(),'earvins-phase5f-'));assert.equal(dirname(resolve(folder)).toLowerCase(),resolve(tmpdir()).toLowerCase());
 const escaped=folder.replaceAll("'","''");await run('powershell.exe',['-NoProfile','-Command',`$p='${escaped}';$s=[System.Security.Principal.WindowsIdentity]::GetCurrent().User;$a=Get-Acl -LiteralPath $p;$a.SetAccessRuleProtection($true,$false);$a.SetAccessRule((New-Object System.Security.AccessControl.FileSystemAccessRule($s,'FullControl','ContainerInherit,ObjectInherit','None','Allow')));$a.SetAccessRule((New-Object System.Security.AccessControl.FileSystemAccessRule('SYSTEM','FullControl','ContainerInherit,ObjectInherit','None','Allow')));Set-Acl -LiteralPath $p -AclObject $a`]);
 stage='certificates';const openssl='C:\\Program Files\\Git\\usr\\bin\\openssl.exe';
 for(const name of ['ca','wrong'])await run(openssl,['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj',`/CN=Earvins disposable ${name}`,'-addext','basicConstraints=critical,CA:TRUE','-keyout',join(folder,name+'.key'),'-out',join(folder,name+'.crt')]);
 await run(openssl,['req','-newkey','rsa:2048','-nodes','-subj','/CN=localhost','-keyout',join(folder,'server.key'),'-out',join(folder,'server.csr')]);
 await writeFile(join(folder,'server.ext'),'subjectAltName=DNS:localhost,DNS:tls-db,DNS:tls-tx,DNS:tls-session,IP:127.0.0.1\nextendedKeyUsage=serverAuth\n');
 await run(openssl,['x509','-req','-in',join(folder,'server.csr'),'-CA',join(folder,'ca.crt'),'-CAkey',join(folder,'ca.key'),'-CAcreateserial','-days','1','-extfile',join(folder,'server.ext'),'-out',join(folder,'server.crt')]);
 const password=randomBytes(48).toString('base64url');await writeFile(join(folder,'admin.pass'),randomBytes(48).toString('base64url'));
 await writeFile(join(folder,'runtime.json'),JSON.stringify({password}));await writeFile(join(folder,'users.txt'),`"earvins_guest_login_local" "${password}"\n`);
 await writeFile(join(folder,'pg_hba.conf'),'local all all trust\nhostnossl all all 0.0.0.0/0 reject\nhostssl all all 0.0.0.0/0 scram-sha-256\nhostnossl all all ::/0 reject\nhostssl all all ::/0 scram-sha-256\n');
 for(const mode of ['tx','session','bad'])await writeFile(join(folder,mode+'.ini'),`[databases]\npostgres = host=tls-db port=5432 dbname=postgres\n[pgbouncer]\nlisten_addr = 0.0.0.0\nlisten_port = 6432\nunix_socket_dir = /tmp\nauth_type = scram-sha-256\nauth_file = /experiment/users.txt\npool_mode = ${mode==='session'?'session':'transaction'}\ndefault_pool_size = 2\nreserve_pool_size = 0\nmax_client_conn = 8\nquery_wait_timeout = 2\nserver_connect_timeout = 2\nserver_login_retry = 1\nserver_idle_timeout = 3\nclient_tls_sslmode = require\nclient_tls_cert_file = /run/certs/server.crt\nclient_tls_key_file = /run/certs/server.key\nserver_tls_sslmode = verify-full\nserver_tls_ca_file = /experiment/${mode==='bad'?'wrong':'ca'}.crt\nmax_prepared_statements = 0\nlog_connections = 0\nlog_disconnections = 0\nlog_pooler_errors = 0\nlog_stats = 0\n`);
 for(const file of ['bootstrap.sql','worker.ts','trusted-runtime.mjs'])await writeFile(join(folder,file),await readFile(join(here,file)));
 // Exact source is read at build time; only the disposable bundle gets a TLS
 // config injection. Main app allowlists/credentials/security are unchanged.
 await writeFile(join(folder,'database.ts'),await readFile(join(root,'src/lib/guest/database.ts')));
 stage='network';await docker(['network','create','--internal','--label',`earvins.phase5f=${id}`,prefix]);network=true;const n=JSON.parse(await docker(['network','inspect',prefix]))[0];assert(n.Internal&&n.Labels['earvins.phase5f']===id);
 stage='database';await start('db',['--network-alias','tls-wrong-db','--tmpfs','/var/lib/postgresql/data:rw,nosuid,size=256m','-e','POSTGRES_PASSWORD_FILE=/experiment/admin.pass','-e','POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256']);
 let ready=false;for(let i=0;i<40;i++){try{await sql('select 1;');ready=true;break;}catch{await new Promise(r=>setTimeout(r,500));}}assert(ready);
 stage='bootstrap';await sql(await readFile(join(here,'bootstrap.sql'),'utf8'));
 for(const file of(await readdir(join(root,'supabase/migrations'))).filter(f=>f.endsWith('.sql')).sort()){stage='isolated migration '+file;await sql(await readFile(join(root,'supabase/migrations',file),'utf8'));}
 await sql(`create role earvins_guest_login_local login noinherit nosuperuser nocreatedb nocreaterole nobypassrls noreplication connection limit 8 password ${q(password)};grant earvins_guest_server to earvins_guest_login_local with inherit false,set true,admin false;revoke temporary on database postgres from public;revoke create on schema public from public;`);
 for(const file of ['price_approval.sql','atomic_product_save.sql','schema_security.sql']){stage='isolated security SQL '+file;await sql(await readFile(join(root,'supabase/tests',file),'utf8'));console.log('PASS isolated real SQL '+file);}
 for(const mode of ['tx','session','bad']){stage='pool '+mode;await start(mode,['--tmpfs','/var/lib/postgresql/data:rw,nosuid,size=1m',...(mode==='tx'?['--network-alias','tls-wrong']:mode==='session'?['--network-alias','tls-wrong-session']:[])],image,['pool',mode]);}
 stage='runner';await start('runner',['-e','WRANGLER_SEND_METRICS=false','-e','DO_NOT_TRACK=1','--tmpfs','/tmp:rw,nosuid,size=128m'],runnerImage,['sh','-c','sleep 1800']);
 // No Docker socket inside runner. It cannot operate on any other containers.
 stage='bounded TLS/pooler/workerd tests';const output=await docker(['exec',...(process.argv.includes('--trusted-runtime')?['-e','EARVINS_PHASE5G=1']:[]),prefix+'-runner','node','/tools/client.mjs']);console.log(output);
 console.log(await docker(['stats','--no-stream','--format','{{.Name}} CPU={{.CPUPerc}} MEM={{.MemUsage}}',...created]));
}catch(error){process.exitCode=1;if(stage==='bounded TLS/pooler/workerd tests'&&error.output){console.log(error.output);console.log(error.diagnostics||'');}console.log('FAIL '+stage+' ('+(error.code||error.name)+'; no existing DB changes)');}
finally{
 // Resolve exact ownership even if docker run returned an error after creating.
 const owned=(await docker(['ps','-aq','--filter',`label=earvins.phase5f=${id}`])).split(/\s+/).filter(Boolean);
 for(const name of owned.reverse()){try{await inspect(name);await docker(['rm','-f','-v',name]);}catch{process.exitCode=1;console.log('FAIL labelled container cleanup');}}
 if(network){try{const n=JSON.parse(await docker(['network','inspect',prefix]))[0];assert(n.Internal&&n.Labels['earvins.phase5f']===id);await docker(['network','rm',prefix]);}catch{process.exitCode=1;console.log('FAIL labelled network cleanup');}}
 if(folder&&dirname(resolve(folder)).toLowerCase()===resolve(tmpdir()).toLowerCase()&&resolve(folder).split(/[\\/]/).at(-1).startsWith('earvins-phase5f-'))await rm(folder,{recursive:true,force:true});
 assert.equal(await docker(['ps','-aq','--filter',`label=earvins.phase5f=${id}`]),'');assert.equal(await docker(['network','ls','-q','--filter',`label=earvins.phase5f=${id}`]),'');console.log('CLEANUP: labelled experiment containers/network and ephemeral keys/credentials/data removed.');
}
