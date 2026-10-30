// Small read-only benchmark, NOT the 25-100 customer load suite.
// Starts/stops only its own loopback test process; never modifies DB records.
import {spawn} from 'node:child_process';
import {guardLocal,adminSql,run,ROOT,assert} from './local-guest-db-tools.mjs';
await guardLocal();
const base='http://127.0.0.1:3107';
// Refuse to interfere with an existing service on this dedicated port.
try{await fetch(base,{signal:AbortSignal.timeout(500)});throw Error('PORT_OCCUPIED');}catch(e){if(e.message==='PORT_OCCUPIED')throw e;}
const child=spawn(process.execPath,['scripts/start-local-customer-ordering.mjs','3107'],{cwd:ROOT,windowsHide:true,stdio:'ignore',env:{...process.env,EARVINS_GUEST_TEST_DIST:'1'}});
const calls=async()=>Number(await adminSql(`begin read only;select coalesce(sum(calls),0) from pg_stat_statements where query like '%select private.local_catalog() as value%' and query not like '%pg_stat_statements%';rollback;`));
async function sample(path,headers={}){
 assert(path.startsWith('/')&&!path.startsWith('//'),'invalid-local-path');
 const start=performance.now(),r=await fetch(base+path,{headers:{Origin:base,...headers},signal:AbortSignal.timeout(10000)}),bytes=await r.arrayBuffer();
 return {status:r.status,bytes:bytes.byteLength,ms:Math.round((performance.now()-start)*100)/100,etag:r.headers.get('etag'),cache:r.headers.get('cache-control'),data:r.headers.get('content-type')?.includes('json')&&r.status===200?JSON.parse(Buffer.from(bytes).toString()):null};
}
const clean=value=>({status:value.status,bytes:value.bytes,ms:value.ms,cache:value.cache,hasEtag:!!value.etag});
try{
 let ready=false;for(let n=0;n<80;n++){if(child.exitCode!==null)break;try{const r=await fetch(base+'/menu',{signal:AbortSignal.timeout(500)});if(r.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}assert(ready,'local-test-server-not-ready');
 const before=await calls(),first=await sample('/api/catalog');assert(first.status===200,'catalog-unavailable');
 const catalogs=[first,await sample('/api/catalog',{'If-None-Match':first.etag}),await sample('/api/catalog',{'If-None-Match':first.etag})];
 const p=first.data.products[0],image=await sample(p.image);
 const images=[image,await sample(p.image,{'If-None-Match':image.etag}),await sample(p.image,{'If-None-Match':image.etag})];
 const sequentialCalls=await calls()-before;
 // Six small overlapping requests measure singleflight, not customer capacity.
 const parallelBefore=await calls();const parallel=await Promise.all(Array.from({length:6},()=>sample(p.image,{'If-None-Match':image.etag})));const parallelCalls=await calls()-parallelBefore;
 const statusRaw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']),status=JSON.parse(statusRaw.slice(statusRaw.indexOf('{')));assert(status.API_URL==='http://127.0.0.1:54321','nonlocal-api');
 const storagePath=status.API_URL+'/storage/v1/object/authenticated/earvins-product-images/products/'+p.id+'/main.webp';
 const storageHeaders={apikey:status.ANON_KEY,Authorization:'Bearer '+status.ANON_KEY};
 const full=await fetch(storagePath,{headers:storageHeaders}),fullBytes=(await full.arrayBuffer()).byteLength;
 const conditional=await fetch(storagePath,{headers:{...storageHeaders,'If-None-Match':full.headers.get('etag')||''}}),conditionalBytes=(await conditional.arrayBuffer()).byteLength;
 console.log(JSON.stringify({catalogs:catalogs.map(clean),images:images.map(clean),sequentialCatalogFunctionCalls:sequentialCalls,
   overlap:{requests:6,catalogFunctionCalls:parallelCalls,statuses:parallel.map(x=>x.status)},
   storage:{fullStatus:full.status,fullBytes,conditionalStatus:conditional.status,conditionalBytes},
   note:'Tiny LOCAL sample; no orders or sessions created. SQL counters are aggregate; timings are not capacity guarantees.'},null,2));
}finally{if(child.exitCode===null)await run('taskkill.exe',['/PID',String(child.pid),'/T','/F']).catch(()=>{});}
