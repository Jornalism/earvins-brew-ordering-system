// Approved LOCAL maintenance. Never reset, prune, remove volumes or print CLI keys.
import assert from'node:assert/strict';import{readFile,writeFile,access}from'node:fs/promises';import{createHash}from'node:crypto';import{networkInterfaces}from'node:os';import{createConnection}from'node:net';
import{run,adminSql,guardLocal,ROOT,DB}from'./local-guest-db-tools.mjs';
const project='Earvins-Brew-Website',network='earvins-loopback-local',mode=process.argv[2];
assert(['--restart','--verify','--start','--docker-restart'].includes(mode));
const context=JSON.parse(await run('docker',['context','inspect']));assert(context[0].Endpoints.docker.Host.startsWith('npipe:'));
try{await access(new URL('supabase/.temp/project-ref',ROOT));throw Error('Hosted link present');}catch(e){if(e.code!=='ENOENT')throw e;}
const path=new URL('tmp/phase5r-network-before.json',ROOT);
const tables=['public.products','public.product_sizes','public.product_sweetness_options','public.product_images','public.orders','public.order_items','public.order_item_customizations','public.order_status_history','public.order_refunds','public.daily_queue_counters','public.cafe_tables','public.user_roles','auth.users','auth.mfa_factors','public.categories','public.menu_sections','private.product_identity_holds'];
const fingerprints=()=>adminSql('select jsonb_object_agg(n,v)from('+tables.map(t=>{const row='to_jsonb(x)'+(t==='auth.users'?"-array['updated_at','last_sign_in_at']":t==='auth.mfa_factors'?"-array['updated_at','last_challenged_at']":'');return`select '${t}'n,md5(coalesce(string_agg((${row})::text,E'\\n'order by (${row})::text collate "C"),''))v from ${t} x`;}).join(' union all ')+')t;');
const storageHash=async()=>createHash('sha256').update(await run('docker',['exec','supabase_storage_'+project,'sh','-c','cd /mnt && find . -type f -print0 | sort -z | xargs -0 sha256sum'])).digest('hex');
const projectContainers=async()=>(await run('docker',['ps','-a','--format','{{.Names}}'])).trim().split(/\r?\n/).filter(n=>n.startsWith('supabase_')&&n.endsWith('_'+project));
const inspect=async name=>JSON.parse(await run('docker',['inspect',name]))[0];
async function ensureNetwork(){
 const names=(await run('docker',['network','ls','--format','{{.Name}}'])).trim().split(/\r?\n/);
 if(!names.includes(network))await run('docker',['network','create','--label','earvins.local=loopback','-o','com.docker.network.bridge.host_binding_ipv4=127.0.0.1',network]);
 const n=JSON.parse(await run('docker',['network','inspect',network]))[0];assert.equal(n.Driver,'bridge');assert.equal(n.Options['com.docker.network.bridge.host_binding_ipv4'],'127.0.0.1');
}
async function cli(args){await run(process.execPath,['node_modules/supabase/dist/supabase.js',...args,'--network-id',network]);}
let before;
if(mode==='--restart'){
 await guardLocal();const pointer=JSON.parse(await readFile(new URL('tmp/phase5r-backup-current.json',ROOT),'utf8'));const receipt=JSON.parse(await readFile(pointer.backupFolder+'/verified.json','utf8'));assert(pointer.verified&&receipt.verified&&receipt.products===144);
 assert.equal(await adminSql("select count(*)from supabase_migrations.schema_migrations where version='20261020001300';"),'1');
 const names=await projectContainers();const mounts=[];for(const n of names)for(const m of(await inspect(n)).Mounts)if(m.Type==='volume')mounts.push({container:n,name:m.Name,destination:m.Destination});
 assert(mounts.some(m=>m.container===DB&&m.name==='supabase_db_'+project));
 before={fingerprints:await fingerprints(),storageHash:await storageHash(),mounts};await writeFile(path,JSON.stringify(before,null,2));
 console.log('Gracefully stopping only the Earvins LOCAL stack; all data volumes are retained.');await cli(['stop','--project-id',project]);
 for(const m of mounts)await run('docker',['volume','inspect',m.name]);
 await ensureNetwork();console.log('Starting the same LOCAL project on its loopback-default network.');await cli(['start','--exclude','edge-runtime']);
}else{before=JSON.parse(await readFile(path,'utf8'));if(mode==='--start'){for(const m of before.mounts)await run('docker',['volume','inspect',m.name]);await ensureNetwork();await cli(['start','--exclude','edge-runtime']);}}
if(mode==='--docker-restart'){await guardLocal();await run('docker',['restart','--time','30',DB]);}
let healthy=false;for(let i=0;i<80;i++){const db=await inspect(DB);if(db.State.Running&&db.State.Health?.Status==='healthy'){healthy=true;break;}await new Promise(r=>setTimeout(r,500));}assert(healthy,'Existing DB must recover without reset');
await guardLocal();await ensureNetwork();
const bindings=[];for(const n of await projectContainers()){const item=await inspect(n);for(const [port,list]of Object.entries(item.NetworkSettings.Ports||{}))for(const b of list||[]){bindings.push({service:n,containerPort:port,hostAddress:b.HostIp,hostPort:b.HostPort});}}
assert(bindings.some(x=>x.service===DB&&x.hostPort==='54322'));
for(const m of before.mounts){const now=await inspect(m.container);assert(now.Mounts.some(x=>x.Type==='volume'&&x.Name===m.name&&x.Destination===m.destination),'Named volume changed');}
assert.equal(await fingerprints(),before.fingerprints,'Existing database records changed');assert.equal(await storageHash(),before.storageHash,'Storage bytes changed');
const nonLoopback=Object.values(networkInterfaces()).flat().filter(x=>x&&x.family==='IPv4'&&!x.internal&&!x.address.startsWith('169.254.')).slice(0,3);let accepted=0;
for(const peer of nonLoopback){accepted+=await new Promise(resolve=>{const s=createConnection({host:peer.address,port:54322});const done=v=>{s.destroy();resolve(v);};s.setTimeout(1200,()=>done(0));s.once('connect',()=>done(1));s.once('error',()=>done(0));});}
const allPublishedServicesLoopback=bindings.every(b=>['127.0.0.1','::1'].includes(b.hostAddress));
const report={mode,network,bindings,allPublishedServicesLoopback,preservedNamedMounts:before.mounts.length,businessRecordsPreserved:true,storageBytesPreserved:true,nonLoopbackInterfacesTested:nonLoopback.length,nonLoopbackAccepted:accepted,independentExternalDeviceTested:false};
await writeFile(new URL('docs/phase-5r-network'+(mode==='--docker-restart'?'-persistence':'')+'.json',ROOT),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
assert(allPublishedServicesLoopback&&accepted===0,'STOP: Docker Desktop did not enforce the network default; no global settings or volume changes authorized');
