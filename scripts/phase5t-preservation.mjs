// LOCAL read-only inventory/preservation checks. Never changes Docker settings.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {networkInterfaces} from 'node:os';
import {createConnection} from 'node:net';
import {createHash} from 'node:crypto';
import {guardLocal,adminSql,run,ROOT} from './local-guest-db-tools.mjs';

const mode=process.argv[2];
assert(['--record','--verify'].includes(mode));
await guardLocal();
const pointer=JSON.parse(await readFile(new URL('tmp/phase5s-backup-current.json',ROOT),'utf8'));
const receipt=JSON.parse(await readFile(pointer.backupFolder+'/verified.json','utf8'));
assert(pointer.verified&&receipt.verified&&receipt.products===145&&receipt.images===145&&receipt.orders===3);
const project='Earvins-Brew-Website',ports=[54321,54322,54323,54324,54327];
const names=(await run('docker',['ps','-a','--format','{{.Names}}'])).trim().split(/\r?\n/);
assert(names.every(n=>n.startsWith('supabase_')&&n.endsWith('_'+project)),'Unexpected unrelated Docker container; do not restart Desktop');
const containers=[];
for(const name of names){
 const c=JSON.parse(await run('docker',['inspect',name]))[0];
 containers.push({name,running:c.State.Running,health:c.State.Health?.Status||null,
  mounts:c.Mounts.map(m=>({type:m.Type,name:m.Name||null,source:m.Source,destination:m.Destination})),
  bindings:Object.entries(c.NetworkSettings.Ports||{}).flatMap(([port,bindings])=>(bindings||[]).map(b=>({containerPort:port,hostAddress:b.HostIp,hostPort:Number(b.HostPort)})))});
}
const tables=['public.products','public.product_sizes','public.product_sweetness_options','public.product_images','public.categories','public.menu_sections','public.orders','public.order_items','public.order_item_customizations','public.order_status_history','public.order_refunds','public.daily_queue_counters','public.cafe_tables','public.user_roles','auth.users','auth.mfa_factors','local_ordering.products','private.product_identity_holds','private.product_creation_requests','private.product_creation_events','supabase_migrations.schema_migrations'];
const fingerprints=JSON.parse(await adminSql('select jsonb_object_agg(n,v)from('+tables.map(t=>{
 const row='to_jsonb(x)'+(t==='auth.users'?"-array['updated_at','last_sign_in_at']":t==='auth.mfa_factors'?"-array['updated_at','last_challenged_at']":'');
 return `select '${t}'n,md5(coalesce(string_agg((${row})::text,E'\\n'order by (${row})::text collate "C"),''))v from ${t} x`;
}).join(' union all ')+')t;'));
const storageHash=createHash('sha256').update(await run('docker',['exec','supabase_storage_'+project,'sh','-c','cd /mnt && find . -type f -print0 | sort -z | xargs -0 sha256sum'])).digest('hex');
const credentials={};
for(const name of['.env.local','.env.guest-db.local','.env.local-orders.local'])credentials[name]=createHash('sha256').update(await readFile(new URL(name,ROOT))).digest('hex');
const facts=JSON.parse(await adminSql("select jsonb_build_object('products',(select count(*)from public.products),'images',(select count(*)from public.product_images),'orders',(select count(*)from public.orders),'tables',(select count(*)from public.cafe_tables),'holds',(select count(*)from private.product_identity_holds),'migrations',(select count(*)from supabase_migrations.schema_migrations));"));
assert.deepEqual(facts,{products:145,images:145,orders:3,tables:8,holds:4,migrations:13});
const allBindings=containers.flatMap(c=>c.bindings.map(b=>({service:c.name,...b})));
assert.deepEqual([...new Set(allBindings.map(b=>b.hostPort))].sort(),ports.slice().sort(),'Unexpected published port set');
const powershell="@(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { $_.LocalPort -in @(54321,54322,54323,54324,54327) } | Select-Object LocalAddress,LocalPort)|ConvertTo-Json -Compress";
const listeners=JSON.parse(await run('powershell.exe',['-NoProfile','-Command',powershell]));
async function connect(host,port){return new Promise(resolve=>{
 const socket=createConnection({host,port});let done=false;
 const finish=ok=>{if(done)return;done=true;socket.destroy();resolve(ok);};
 socket.setTimeout(1200,()=>finish(false));socket.once('connect',()=>finish(true));socket.once('error',()=>finish(false));
});}
const localChecks=[];for(const port of ports)localChecks.push({port,reachable:await connect('127.0.0.1',port)});
const interfaces=Object.values(networkInterfaces()).flat().filter(i=>i&&i.family==='IPv4'&&!i.internal&&!i.address.startsWith('169.254.'));
const probes=[];for(const iface of interfaces.slice(0,3))for(const port of ports)probes.push({port,reachable:await connect(iface.address,port)});
const baselinePath=new URL('tmp/phase5t-preservation-baseline.json',ROOT);
const snapshot={recordedAt:new Date().toISOString(),containers,fingerprints,storageHash,credentials,facts};
if(mode==='--record')await writeFile(baselinePath,JSON.stringify(snapshot,null,2),{flag:'wx'});
else{
 const before=JSON.parse(await readFile(baselinePath,'utf8'));
 assert.deepEqual(fingerprints,before.fingerprints,'Protected database records changed');
 assert.equal(storageHash,before.storageHash,'Storage bytes changed');
 assert.deepEqual(credentials,before.credentials,'Credentials changed');
 for(const c of before.containers){const now=containers.find(n=>n.name===c.name);assert(now,'Existing container missing');assert.deepEqual(now.mounts,c.mounts,'Persistent mounts changed');}
}
const report={mode,recordedAt:snapshot.recordedAt,facts,publishedBindings:allBindings,windowsListeners:listeners,loopbackChecks:localChecks,nonLoopbackInterfacesTested:Math.min(interfaces.length,3),nonLoopbackProbes:probes,independentLanDeviceTested:false,
 dockerBindingsLoopback:allBindings.every(b=>['127.0.0.1','::1'].includes(b.hostAddress)),
 windowsListenersLoopback:listeners.every(l=>['127.0.0.1','::1'].includes(l.LocalAddress)),
 nonLoopbackDenied:probes.every(p=>!p.reachable),
 preservation:mode==='--verify'?'all protected records, Storage bytes, credentials and mounts match baseline':'baseline recorded after verified backup',
 services:containers.map(c=>({name:c.name,running:c.running,health:c.health}))};
await writeFile(new URL('docs/phase-5t-preservation-'+(mode==='--record'?'before':'after')+'.json',ROOT),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({mode,facts,dockerBindingsLoopback:report.dockerBindingsLoopback,windowsListenersLoopback:report.windowsListenersLoopback,nonLoopbackDenied:report.nonLoopbackDenied,loopbackAllReachable:localChecks.every(c=>c.reachable),preservation:report.preservation}));
if(mode==='--verify')assert(report.dockerBindingsLoopback&&report.windowsListenersLoopback&&report.nonLoopbackDenied&&localChecks.every(c=>c.reachable),'Network isolation not established; no settings automatically changed');
