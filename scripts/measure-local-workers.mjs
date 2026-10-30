// Small read-only LOCAL workerd sample. Never a capacity/CPU-quota certification.
import {guardLocal,run,adminSql,assert} from './local-guest-db-tools.mjs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const WebSocket=createRequire(resolve(process.env.LOCALAPPDATA,'Temp','Earvins-Workers-Phase5D-20261017/package.json'))('ws');
await guardLocal();const base='http://127.0.0.1:3110',rows=[];
const get=async path=>{assert(path.startsWith('/')&&!path.startsWith('//'),'Invalid path');const start=performance.now();const r=await fetch(base+path,{redirect:'error',signal:AbortSignal.timeout(8000)});const bytes=await r.arrayBuffer();return{r,bytes,ms:performance.now()-start};};
const catalog=await get('/api/catalog');assert(catalog.r.ok,'Catalog unavailable');const products=JSON.parse(Buffer.from(catalog.bytes).toString()).products;
const image=products[0].image;assert(/^\/api\/catalog-image\/[a-f0-9-]{36}$/.test(image),'Unexpected image path');
assert((await get(image)).r.ok,'Image unavailable');
// Wrangler/Miniflare v5 runs a local routing workerd plus the application runtime.
// Attribute only siblings of the workerd owning this experiment's listener.
const processes=async()=>JSON.parse(await run('powershell.exe',['-NoProfile','-Command',"$listener=Get-NetTCPConnection -LocalPort 3110 -State Listen -ErrorAction Stop|Select-Object -First 1;$owner=Get-CimInstance Win32_Process -Filter ('ProcessId='+$listener.OwningProcess);if($owner.Name -ne 'workerd.exe'){throw 'Unexpected listener'};$taskIds=@(Get-CimInstance Win32_Process -Filter ('ParentProcessId='+$owner.ParentProcessId)|Where-Object{$_.Name -eq 'workerd.exe'}|ForEach-Object{$_.ProcessId});ConvertTo-Json -Compress -InputObject @(Get-Process -Id $taskIds -ErrorAction Stop|Select-Object Id,CPU,WorkingSet64)"]));
const before=await processes();assert(before.length>=1&&before.length<=3,'Unexpected LOCAL runtime topology');
let socket;const pending=new Map();let sequence=0;
const call=async(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence,t=setTimeout(()=>{pending.delete(id);reject(Error('Inspector timeout'));},3000);pending.set(id,{resolve:value=>{clearTimeout(t);resolve(value);},reject:()=>{clearTimeout(t);reject(Error('Inspector method unavailable'));}});socket.send(JSON.stringify({id,method,params}));});
let heapBefore=null,heapAfter=null;
try{
 const list=await(await fetch('http://127.0.0.1:9235/json/list',{signal:AbortSignal.timeout(3000)})).json();const target=list.find(x=>x.title==='Cloudflare Worker');
 const u=new URL(target.webSocketDebuggerUrl);assert(['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='9235','Nonlocal inspector');
 socket=new WebSocket(u,{origin:'http://127.0.0.1:9235',handshakeTimeout:3000});await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',()=>reject(Error('Inspector unavailable')),{once:true});});
 socket.addEventListener('message',event=>{const v=JSON.parse(String(event.data)),p=pending.get(v.id);if(p){pending.delete(v.id);if(v.error)p.reject();else p.resolve(v.result);}});
 const context=await call('Runtime.evaluate',{expression:"typeof process!=='undefined'&&process.env.EARVINS_LOCAL_ORDERING==='1'",returnByValue:true}).catch(()=>null);
 if(context?.result?.value===true)heapBefore=await call('Runtime.getHeapUsage').catch(()=>null);
 const started=performance.now();
 for(let i=0;i<5;i++)for(const [kind,path]of [['html','/menu'],['catalog','/api/catalog'],['image',image],['session-denial','/api/guest/session']]){
  assert(performance.now()-started<60000,'Sample duration exceeded');const x=await get(path);assert(x.r.status===(kind==='session-denial'?401:200),'Unexpected sample status');rows.push({kind,status:x.r.status,wallMs:x.ms,bytes:x.bytes.byteLength});
 }
 if(heapBefore)heapAfter=await call('Runtime.getHeapUsage').catch(()=>null);
}finally{socket?.terminate();}
const after=await processes();assert(after.length===before.length&&after.every(p=>before.some(b=>b.Id===p.Id)),'Process attribution changed');
const latencies=rows.filter(x=>x.status===200).map(x=>x.wallMs).sort((a,b)=>a-b),p=n=>latencies[Math.ceil(latencies.length*n)-1];
const db=JSON.parse(await adminSql("begin read only;select json_build_object('appConnections',count(*),'active',count(*)filter(where state='active'))from pg_stat_activity where application_name='earvins-local-guest-http';rollback;"));
console.log(JSON.stringify({runtime:'LOCAL workerd',measuredRequests:rows.length,prewarmRequests:2,successfulWallMs:{mean:latencies.reduce((a,b)=>a+b,0)/latencies.length,p95:p(.95),p99:p(.99)},statusCounts:{200:rows.filter(x=>x.status===200).length,401:rows.filter(x=>x.status===401).length},workerdProcessCount:after.length,combinedRuntimeCPUms:(after.reduce((s,p)=>s+p.CPU,0)-before.reduce((s,p)=>s+p.CPU,0))*1000,workerdWorkingSetBytes:after.map(p=>p.WorkingSet64),heapBefore,heapAfter,databaseAfter:db,limitations:['20 sequential reads only; not a load test','OS CPU includes Miniflare routing runtime/native/GC/inspector overhead; not per-invocation billed CPU','Inspector heap is not total isolate memory; process RSS is not the 128 MB isolate metric','Local workerd does not certify the hosted 10 ms CPU limit','No hosted service, DB writes or privileged request credentials']},null,2));
