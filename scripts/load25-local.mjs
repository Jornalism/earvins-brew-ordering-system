// REVIEW REQUIRED. Default is an offline plan. Never run the execute/cleanup
// modes without the human's separate approval of this harness and cleanup.
import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdir,rename,access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomBytes,randomUUID,createHash,createHmac} from 'node:crypto';
import {guardLocal,adminSql,run,ROOT,DB,q} from './local-guest-db-tools.mjs';
import {localOrderConfig} from './local-customer-tools.mjs';
import {ORIGIN,PLAN,UUID,args,marker,Metrics,check,target,validateJournal,validateOwned,cleanupSQL,quantile} from './load25-core.mjs';

try{
const options=args(process.argv.slice(2));
if(options.mode==='plan'){
 console.log(JSON.stringify({status:'NOT_EXECUTED_REVIEW_REQUIRED',...PLAN,
  steps:['25 independent HTTP cookie jars and logical carts; not 25 rendered browsers','Ramp one guest every 10s across eight DB QR tables','Browse category data/photos and GET real product/cart HTML','Pace one real checkout every 10s; same-key retry once','Read own order every 20s, conditional catalog/image refresh, reconnect checks','Audit DB ownership/totals/queues and compare historical hashes','Stop own server; exact provenance-checked operator cleanup, retaining counters'],
  limitation:'Client-only category/cart interactions need separate existing Playwright UI canaries. No capacity result is available.'},null,2));
}else if(options.mode==='cleanup'){
 await guardLocal();await portFree();const dir=runDirectory(options.id);await verifyACL(dir);
 const journal=validateJournal(JSON.parse(await readFile(new URL('journal.json',dir),'utf8')));
 check(journal.runId===options.id,'JOURNAL_RUN_MISMATCH');
 const outcome=await cleanup(journal);console.log(JSON.stringify({runId:journal.runId,cleanup:outcome}));
}else{
 await execute();
}
}catch{
 console.error('LOCAL harness stopped safely. Review prerequisites/private journal; raw errors and configuration are intentionally withheld.');
 process.exitCode=1;
}

function runDirectory(id){check(UUID.test(id),'INVALID_RUN_ID');return new URL(`tmp/load25-${id}/`,ROOT);}
async function portFree(){
 // Binding is more reliable than treating an unresponsive occupied port as free.
 const {createServer}=await import('node:net');
 await new Promise((resolve,reject)=>{const server=createServer();server.once('error',()=>reject(Error('TEST_PORT_OCCUPIED')));server.listen(3107,'127.0.0.1',()=>server.close(resolve));});
}
async function verifyACL(dir){
 const path=fileURLToPath(dir).replaceAll("'","''");
 const value=JSON.parse(await run('powershell.exe',['-NoProfile','-Command',`$ErrorActionPreference='Stop';$a=Get-Acl -LiteralPath '${path}';$sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value;[pscustomobject]@{Protected=$a.AreAccessRulesProtected;Count=@($a.Access).Count;Allowed=@($a.Access|Where-Object{$_.AccessControlType -eq 'Allow' -and ($_.FileSystemRights -band [System.Security.AccessControl.FileSystemRights]::FullControl) -eq [System.Security.AccessControl.FileSystemRights]::FullControl}).Count;Unexpected=@($a.Access|Where-Object{$_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -notin @($sid,'S-1-5-18')}).Count}|ConvertTo-Json -Compress`]));
 check(value.Protected&&value.Unexpected===0&&value.Count===2&&value.Allowed===2,'UNSAFE_JOURNAL_ACL');
 // An empty protected DACL also has zero unexpected entries, but denies all
 // reads/writes. Verify actual owner access before storing any receipts.
 await access(dir);
}
async function privateDirectory(dir){
 await mkdir(dir,{recursive:false});const path=fileURLToPath(dir).replaceAll("'","''");
 await run('powershell.exe',['-NoProfile','-Command',`$ErrorActionPreference='Stop';$sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User;$a=New-Object System.Security.AccessControl.DirectorySecurity;$a.SetAccessRuleProtection($true,$false);$a.SetOwner($sid);foreach($taskSid in @($sid,[System.Security.Principal.SecurityIdentifier]::new('S-1-5-18'))){$r=[System.Security.AccessControl.FileSystemAccessRule]::new($taskSid,[System.Security.AccessControl.FileSystemRights]::FullControl,[System.Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit',[System.Security.AccessControl.PropagationFlags]::None,[System.Security.AccessControl.AccessControlType]::Allow);$a.AddAccessRule($r)};Set-Acl -LiteralPath '${path}' -AclObject $a`]);
 await verifyACL(dir);
}
async function history(){return JSON.parse(await adminSql(`begin read only;
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'hash',md5(to_jsonb(o)::text||
 coalesce((select jsonb_agg(to_jsonb(i) order by i.id)::text from public.order_items i where i.order_id=o.id),'')||
 coalesce((select jsonb_agg(to_jsonb(c) order by c.id)::text from public.order_item_customizations c join public.order_items i on i.id=c.order_item_id where i.order_id=o.id),'')||
 coalesce((select jsonb_agg(to_jsonb(h) order by h.id)::text from public.order_status_history h where h.order_id=o.id),'')))),'[]'::jsonb) from public.orders o;rollback;`));}
async function counters(){return JSON.parse(await adminSql("begin read only;select coalesce(jsonb_object_agg(business_date::text,last_number),'{}'::jsonb) from public.daily_queue_counters;rollback;"));}
async function owned(j){
 validateJournal(j);const hashes=j.guests.map(g=>q(g.hash)).join(',')||"'no-hash'";
 return JSON.parse(await adminSql(`begin read only;select jsonb_build_object(
 'sessions',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'hash',encode(token_hash,'hex'),'created_at',created_at)),'[]') from private.guest_sessions where encode(token_hash,'hex') in(${hashes})),
 'orders',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'hash',encode(g.token_hash,'hex'),'idempotency_key',o.idempotency_key,'is_local_test',o.is_local_test,'business_date',o.business_date,'queue_number',o.queue_number,'total_amount',o.total_amount,'status',o.status,'paid',o.payment_confirmed_at is not null,'held',o.payment_hold_until is not null,
 'refunds',(select count(*) from public.order_refunds where order_id=o.id),
 'notes',(select coalesce(jsonb_agg(customer_note),'[]') from public.order_items where order_id=o.id),
 'item_total',(select sum(line_total) from public.order_items where order_id=o.id))) ,'[]') from public.orders o join private.guest_sessions g on g.id=o.guest_session_id where encode(g.token_hash,'hex') in(${hashes})),
 'sessionEvents',(select count(*) from private.request_events where ip_hash=decode(${q(j.ipHash)},'hex') and kind='session'),
 'foreignEvents',(select count(*) from private.request_events e where e.ip_hash=decode(${q(j.ipHash)},'hex') and e.guest_session_id is not null and not exists(select 1 from private.guest_sessions g where g.id=e.guest_session_id and encode(g.token_hash,'hex') in(${hashes})))) ;rollback;`));
}
async function unchanged(j){
 const now=new Map((await history()).map(r=>[r.id,r.hash]));for(const r of j.history)check(now.get(r.id)===r.hash,'HISTORICAL_ORDER_CHANGED');
 const current=await counters();for(const [date,n]of Object.entries(j.counters))check(current[date]>=n,'QUEUE_COUNTER_REWOUND');
}
async function cleanup(j){
 await guardLocal();await portFree();await unchanged(j);
 const rows=await owned(j);
 // Already cleaned retry: no mutation; verify the run IP's events are absent too.
 if(!rows.sessions.length&&!rows.orders.length&&rows.sessionEvents===0&&rows.foreignEvents===0)return {status:'already-clean-or-no-fixtures'};
 const result=validateOwned(j,rows,rows.sessionEvents);check(rows.foreignEvents===0,'FOREIGN_EVENTS_RETAIN_RECORDS');
 check(rows.orders.every(o=>o.status==='Pending Payment'&&!o.paid&&!o.held&&o.refunds===0),'STAFF_TOUCHED_ORDER_RETAIN_RECORDS');
 // Explicitly LOCAL operator-only cleanup. Immutable/no-delete triggers require
 // transaction-local replica mode; RLS remains enabled. The normal app never
 // receives this privilege. This template must be approved before execution.
 // Lock owned rows, recheck provenance and staff activity INSIDE the transaction.
 await adminSql(cleanupSQL(j,rows));
 const after=await owned(j);check(!after.sessions.length&&!after.orders.length&&after.sessionEvents===0,'CLEANUP_VERIFICATION_FAILED');await unchanged(j);
 return {status:'exact-fixtures-removed-counters-retained',...result};
}

async function execute(){
 // Do not let an inherited proxy/injected dispatcher send loopback traffic or
 // local credentials elsewhere. Require review rather than rewriting settings.
 check(!['HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','http_proxy','https_proxy','all_proxy','NODE_OPTIONS'].some(k=>process.env[k])&&process.env.NODE_USE_ENV_PROXY!=='1','PROXY_OR_NODE_INJECTION_REQUIRES_REVIEW');
 await guardLocal();await portFree();await access(new URL('.next-guest-tests/BUILD_ID',ROOT));
 check((await run('docker',['info','--format','{{.OSType}}'])).trim()==='linux','LINUX_ENGINE_REQUIRED');
 const services=JSON.parse(await run('docker',['inspect',DB,'supabase_auth_Earvins-Brew-Website','supabase_storage_Earvins-Brew-Website']));
 check(services.every(s=>s.State.Running&&s.State.Health?.Status==='healthy'),'LOCAL_SERVICES_UNHEALTHY');
 const raw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']),status=JSON.parse(raw.slice(raw.indexOf('{')));check(status.API_URL==='http://127.0.0.1:54321','NONLOCAL_SUPABASE');
 const config=await localOrderConfig(),runId=randomUUID(),dir=runDirectory(runId),ipKey=randomBytes(32);
 await mkdir(new URL('tmp/',ROOT),{recursive:true});await privateDirectory(dir);
 const j={version:1,runId,origin:ORIGIN,startedAt:new Date().toISOString(),ipHash:createHmac('sha256',ipKey).update('local-loopback-peer').digest('hex'),guests:[],history:await history(),counters:await counters()};
 let writing=Promise.resolve();const persist=()=>{const value=JSON.stringify(j);writing=writing.then(async()=>{await writeFile(new URL('journal.tmp',dir),value,{mode:0o600});await rename(new URL('journal.tmp',dir),new URL('journal.json',dir));});return writing;};
 await persist();
 let stop=false,monitorStop=false,gate=0,offered=0,active=0,peakActive=0,ownedServer=false,preflightRequests=0;const metrics=new Metrics(),resources=[],vuResults=[],contexts=[],isolation={attempted:0,confirmedDenied:0,rateLimited:0};
 const abort=()=>{stop=true;};process.once('SIGINT',abort);process.once('SIGTERM',abort);
 const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3107'],{cwd:ROOT,windowsHide:true,stdio:'ignore',env:{...process.env,EARVINS_GUEST_TEST_DIST:'1',EARVINS_LOCAL_ORDERING:'1',EARVINS_GUEST_LOCAL_BACKEND:'1',EARVINS_GUEST_DATABASE_URL:config,EARVINS_GUEST_ORIGIN:ORIGIN,EARVINS_GUEST_ALLOW_INSECURE_LOCAL_HTTP:'1',EARVINS_GUEST_IP_HMAC_KEY:ipKey.toString('base64url'),EARVINS_LOCAL_ANON_KEY:status.ANON_KEY||status.PUBLISHABLE_KEY}});ownedServer=true;
 const start=Date.now();
 child.on('error',()=>{stop=true;});
 async function pause(ms){const until=Date.now()+ms;while(Date.now()<until){check(!stop&&Date.now()-start<PLAN.maxRuntimeMs,'RUN_STOPPED');await new Promise(r=>setTimeout(r,Math.min(250,until-Date.now())));}}
 async function request(v,kind,path,{body,headers={},expected=[]}={}){
  await pause(Math.max(0,gate-Date.now()));check(!stop&&++offered<=PLAN.maxRequests,'REQUEST_BUDGET_EXCEEDED');
  const u=target(path),t=Date.now();let code=0,bytes=0;
  try{
   const r=await fetch(u,{method:body===undefined?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(PLAN.requestTimeoutMs),headers:{Origin:ORIGIN,...(v.cookie?{Cookie:v.cookie}:{}),...(body!==undefined?{'Content-Type':'application/json','X-Earvins-Checkout':'1'}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});code=r.status;
   const reader=r.body?.getReader(),chunks=[];if(reader)for(;;){const n=await reader.read();if(n.done)break;bytes+=n.value.length;check(bytes<=PLAN.maxBodyBytes,'RESPONSE_LIMIT');chunks.push(n.value);}
   const data=r.headers.get('content-type')?.includes('json')&&code!==304?JSON.parse(Buffer.concat(chunks).toString()):null;
   if(code===429)gate=Math.max(gate,Date.now()+Math.max(60000,Math.min(300000,(Number(r.headers.get('retry-after'))||60)*1000))+250);
   if(code>=500){stop=true;throw Error('SERVER_ERROR_STOP');}
   if(code>=400&&code!==429&&!expected.includes(code)){stop=true;throw Error('UNEXPECTED_REJECTION');}
   if(code>=300&&code<400&&code!==304){stop=true;throw Error('REDIRECT_REJECTED');}
   return {status:code,data,etag:r.headers.get('etag'),cookie:r.headers.get('set-cookie')};
  }catch{if(code!==429)stop=true;throw Error('REQUEST_FAILED');}
  finally{metrics.add({start:t,ms:Date.now()-t,status:code,bytes,kind,expected:expected.includes(code)});const recent=metrics.rows.filter(x=>x.start>=Date.now()-30000&&x.status>=200&&x.status<400);if(recent.length>=20&&Date.now()-start>=30000&&quantile(recent.map(x=>x.ms),.95)>5000)stop=true;}
 }
 let monitoring=Promise.resolve(),monitorTimer,sampling=false;
 async function sample(){if(monitorStop)return;
  const docker=JSON.parse((await run('docker',['stats','--no-stream','--format','{{json .}}',DB])).trim());
  const db=JSON.parse(await adminSql(`begin read only;select json_build_object('connections',count(*),'active',count(*)filter(where state='active'),'max',current_setting('max_connections')::int) from pg_stat_activity where datname=current_database();rollback;`));
  const app=JSON.parse(await run('powershell.exe',['-NoProfile','-Command',`Get-Process -Id ${child.pid} -ErrorAction Stop|Select-Object CPU,WorkingSet64|ConvertTo-Json -Compress`]));
  resources.push({elapsedMs:Date.now()-start,database:{cpuPercent:docker.CPUPerc,memory:docker.MemUsage,memoryPercent:docker.MemPerc,...db},app,driverRss:process.memoryUsage().rss});
  if(db.connections>=db.max*.8||parseFloat(docker.MemPerc)>=80)stop=true;
 }
 async function customer(i,tables){
  await pause(i*PLAN.rampSpacingMs);active++;peakActive=Math.max(peakActive,active);
  const v={vu:i+1,cookie:'',csrf:'',images:new Map(),catalogEtag:'',products:[],orders:[],key:randomUUID(),result:{vu:i+1,actions:[]}};contexts.push(v);
  try{
   const table=tables[i%8];v.tableQr=table.qr_identifier;
   await request(v,'menu','/menu?qr='+v.tableQr);v.result.actions.push('QR menu HTML');
   const c=await request(v,'catalog','/api/catalog');check(c.status===200&&c.etag,'OPTIMIZED_CATALOG_REQUIRED');v.products=c.data.products;v.catalogEtag=c.etag;
   check((await request(v,'table','/api/table',{body:{tableQr:v.tableQr}})).data.number===table.table_number,'TABLE_MAPPING');
   // All jars get a real, different guest session. Initial 401 is intentional.
   check((await request(v,'session','/api/guest/session',{expected:[401]})).status===401,'UNEXPECTED_EXISTING_COOKIE');
   const session=await request(v,'session','/api/guest/session',{body:{}});if(session.status===429){v.result.actions.push('session rate-limited');stop=true;return;}
   const match=/(?:^|[,;]\s*)earvins_local_guest=([A-Za-z0-9_-]{43})(?:;|$)/.exec(session.cookie||'');check(match&&session.data.csrfToken,'SESSION_COOKIE');
   v.cookie='earvins_local_guest='+match[1];v.csrf=session.data.csrfToken;
   v.hash=createHash('sha256').update(Buffer.from(match[1],'base64url')).digest('hex');
   j.guests.push({vu:v.vu,hash:v.hash,key:v.key,expectedTotal:0});await persist();
   const categories=[...new Set(v.products.map(p=>p.category))];
   // Category selection and cart are client-only logical state in this HTTP
   // model; no invented category/cart API or claim of React execution.
   for(const category of categories.slice(i%Math.max(1,categories.length),i%Math.max(1,categories.length)+3)){
    const products=v.products.filter(p=>p.category===category);v.category=category;v.result.actions.push('logical category selection');
    for(const p of products.slice(0,4)){const image=await request(v,'image',p.image);if(image.etag)v.images.set(p.image,image.etag);await pause(750);}
    await pause(3000);
   }
   const available=v.products.filter(p=>!p.soldOut&&Number(p.price)===1&&(!p.sizes?.length||p.sizes.every(s=>Number(s.price)===1)));
   check(available.length,'NO_PERMITTED_LOCAL_PRICE');const p=available[i%available.length],size=p.sizes?.[i%(p.sizes?.length||1)],sweet=p.sweetnessOptions?.[i%(p.sweetnessOptions?.length||1)];
   await request(v,'productHTML','/product/'+p.id);
   v.cart={productId:p.id,quantity:i%2+1,note:marker(runId,v.vu),...(size?{sizeOptionId:size.id}:{}),...(sweet?{sweetnessOptionId:sweet.id}:{})};
   v.expectedTotal=Number(size?.price??p.price)*v.cart.quantity;j.guests.find(g=>g.vu===v.vu).expectedTotal=v.expectedTotal;await persist();
   await request(v,'checkoutHTML','/cart');v.result.actions.push('logical cart and checkout HTML');v.ready=true;
   while(!j.checkoutStart)await pause(250);
   await pause(Math.max(0,j.checkoutStart+i*PLAN.checkoutSpacingMs-Date.now()));
   const current=await request(v,'precheckoutCatalog','/api/catalog',{headers:{'If-None-Match':v.catalogEtag}});
   if(current.status===200)v.products=current.data.products;
   check(current.status===200||current.status===304,'CATALOG_NOT_READY');
   const fresh=v.products.find(x=>x.id===v.cart.productId),unit=fresh?.sizes?.find(s=>s.id===v.cart.sizeOptionId)?.price??fresh?.price;
   check(fresh&&!fresh.soldOut&&Number(unit)===1,'LOCAL_PRICE_OR_AVAILABILITY_CHANGED');
   const body={tableQr:v.tableQr,items:[v.cart]},head={'X-CSRF-Token':v.csrf,'Idempotency-Key':v.key};
   const result=await request(v,'submit','/api/guest/orders',{body,headers:head});
   if(result.status===429){v.result.actions.push('checkout rate-limited');return;}
   const o=result.data.order;check(UUID.test(o.id)&&o.status==='Pending Payment','ORDER_RESPONSE');check(Number(o.total_amount??o.items.reduce((s,x)=>s+Number(x.unit_price)*x.quantity,0))===v.expectedTotal,'WRONG_HTTP_TOTAL');
   v.orderId=o.id;j.guests.find(g=>g.vu===v.vu).orderId=o.id;await persist();v.result.actions.push('real local order accepted');
   const retry=await request(v,'idempotentRetry','/api/guest/orders',{body,headers:head});check(retry.status===429||retry.data.order.id===o.id,'DUPLICATE_ORDER');
   while(Date.now()<j.checkoutStart+24*PLAN.checkoutSpacingMs+PLAN.holdAfterLastCheckoutMs){
    const read=await request(v,'status','/api/guest/orders/'+o.id);if(read.status!==429){check(read.data.order.id===o.id,'ORDER_OWNERSHIP');v.result.actions.push('own status read');}
    if(v.result.actions.filter(x=>x==='own status read').length===2){
     await request(v,'refreshHTML','/order/'+o.id+'/status');
     await pause(3000);await request(v,'reconnectCatalog','/api/catalog',{headers:{'If-None-Match':v.catalogEtag}});
     const [path,etag]=v.images.entries().next().value||[];if(path)await request(v,'reconnectImage',path,{headers:{'If-None-Match':etag}});
     v.result.actions.push('refresh/reconnect protocol');
    }
    await pause(PLAN.trackingMs);
   }
  }catch{v.result.actions.push('stopped-or-failed');stop=true;}
  finally{vuResults.push(v.result);active--;}
 }
 let integrity=null,cleanupResult=null,failure=null;
 try{
  const {createConnection}=await import('node:net');let listening=false;
  for(let n=0;n<180;n++){check(child.exitCode===null,'SERVER_EXITED');listening=await new Promise(resolve=>{const socket=createConnection({host:'127.0.0.1',port:3107});socket.setTimeout(300);socket.once('connect',()=>{socket.destroy();resolve(true);});socket.once('error',()=>resolve(false));socket.once('timeout',()=>{socket.destroy();resolve(false);});});if(listening)break;await pause(500);}
  check(listening,'TEST_SERVER_NOT_LISTENING');
  preflightRequests++;const ready=await fetch(target('/api/catalog'),{redirect:'error',signal:AbortSignal.timeout(10000)}),readyEtag=ready.headers.get('etag');await ready.body?.cancel();check(ready.ok&&readyEtag,'OPTIMIZED_BUILD_REQUIRED');
  preflightRequests++;const conditional=await fetch(target('/api/catalog'),{redirect:'error',headers:{'If-None-Match':readyEtag},signal:AbortSignal.timeout(10000)});await conditional.body?.cancel();check(conditional.status===304,'OPTIMIZED_REVALIDATION_REQUIRED');
  // Actual eight DB QR identifiers are never printed or added to reports.
  const tables=JSON.parse(await adminSql("begin read only;select jsonb_agg(jsonb_build_object('table_number',table_number,'qr_identifier',qr_identifier) order by table_number)from public.cafe_tables where table_number between 1 and 8 and is_active;rollback;"));check(tables?.length===8,'TABLES_NOT_READY');
  check(tables.every(t=>UUID.test(t.qr_identifier))&&new Set(tables.map(t=>t.qr_identifier)).size===8,'INVALID_QR_MAPPING');
  const existingEvents=Number(await adminSql(`begin read only;select count(*) from private.request_events where ip_hash=decode(${q(j.ipHash)},'hex');rollback;`));check(existingEvents===0,'NONEMPTY_RUN_IP');
  monitorTimer=setInterval(()=>{if(!sampling){sampling=true;monitoring=sample().catch(()=>{stop=true;}).finally(()=>{sampling=false;});}},10000);
  const tasks=Array.from({length:25},(_,i)=>customer(i,tables).catch(()=>{stop=true;}));
  try{while(contexts.length<25||!contexts.every(v=>v.ready)){await pause(250);}j.checkoutStart=Date.now();await persist();}catch{stop=true;}
  await Promise.allSettled(tasks);check(!stop,'COHORT_INCOMPLETE');
  // One cross-guest denial per guest, with cookies still isolated.
  for(let i=0;i<contexts.length;i++){const a=contexts[i],b=contexts[(i+1)%contexts.length];if(a.orderId&&b.orderId){const r=await request(a,'ownership','/api/guest/orders/'+b.orderId,{expected:[404]});isolation.attempted++;if(r.status===404)isolation.confirmedDenied++;if(r.status===429)isolation.rateLimited++;check(r.status===404||r.status===429,'FOREIGN_ORDER_READ');}}
  const rows=await owned(j);integrity=validateOwned(j,rows,rows.sessionEvents);await unchanged(j);
 }catch{failure='RUN_STOPPED_OR_VALIDATION_FAILED';}
 finally{
  stop=true;monitorStop=true;clearInterval(monitorTimer);await monitoring;
  if(ownedServer&&child.exitCode===null&&Number.isInteger(child.pid))await run('taskkill.exe',['/PID',String(child.pid),'/T','/F']).catch(()=>{});
  j.endedAt=new Date().toISOString();await persist();
  try{cleanupResult=await cleanup(j);}catch{cleanupResult={status:'REFUSED_RETAINED_FOR_REVIEW'};}
  process.removeListener('SIGINT',abort);process.removeListener('SIGTERM',abort);
 }
 const report={runId,mode:PLAN.mode,configuredUsers:25,startedUsers:contexts.length,establishedGuestSessions:j.guests.length,peakConcurrentWorkflows:peakActive,
  completedCheckouts:j.guests.filter(g=>g.orderId).length,elapsedMs:Date.now()-start,metrics:metrics.report(),resources,
  integrity,isolation,cleanup:cleanupResult,failure,actions:vuResults,
  resourceSummary:resources.length?{samples:resources.length,databaseConnectionsPeak:Math.max(...resources.map(r=>r.database.connections)),databaseActiveConnectionsPeak:Math.max(...resources.map(r=>r.database.active)),databaseCPUPercentPeak:Math.max(...resources.map(r=>parseFloat(r.database.cpuPercent))),databaseMemoryPercentPeak:Math.max(...resources.map(r=>parseFloat(r.database.memoryPercent))),appWorkingSetBytesPeak:Math.max(...resources.map(r=>r.app.WorkingSet64)),driverRssBytesPeak:Math.max(...resources.map(r=>r.driverRss))}:null,
  limitations:['HTTP protocol carts/categories, not 25 rendered browsers','No CSS/JS/font/CDN or React CPU/LCP measurements','Resource samples include harness/monitor overhead; LOCAL results do not prove Workers capacity','Only Pending Payment tracking; no staff payment/status bypass']};
 report.preflightHTTPRequests=preflightRequests;report.customerHTTPRequestsExcludePreflightAndResourceSampling=true;
 await writeFile(new URL('report.json',dir),JSON.stringify(report,null,2),{mode:0o600});
 console.log(JSON.stringify({runId,startedUsers:report.startedUsers,establishedGuestSessions:report.establishedGuestSessions,completedCheckouts:report.completedCheckouts,metrics:report.metrics,resourceSummary:report.resourceSummary,integrity,isolation,cleanup:cleanupResult,failure,report:'tmp/load25-'+runId+'/report.json'},null,2));
 if(failure||cleanupResult.status==='REFUSED_RETAINED_FOR_REVIEW')process.exitCode=1;
}
