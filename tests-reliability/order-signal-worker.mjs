// Existing installed emulator only. No authentication, Wrangler API or deployment.
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath,pathToFileURL} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),out=path.resolve(root,'../ordering-reliability-results');
const deps='C:/Users/nico/AppData/Local/Temp/Earvins-Workers-Phase5D-20261017/node_modules';
const {transform,build}=await import(pathToFileURL(deps+'/esbuild/lib/main.js'));
const {Miniflare,convertV4MiniflareOptions,Log,LogLevel}=await import(pathToFileURL(deps+'/miniflare/dist/src/index.js'));
const source=fs.readFileSync(path.join(root,'src/lib/order-signals.ts'),'utf8');
const code=(await transform(source,{loader:'ts',format:'esm',target:'es2022'})).code+'\nexport default {fetch(){return new Response(null,{status:404})}};';
const options=convertV4MiniflareOptions({modules:true,script:code,compatibilityDate:'2026-10-17',host:'127.0.0.1',port:0,cf:false,durableObjects:{ORDER_SIGNALS:{className:'OrderSignalRoom',useSQLite:true}},outboundService:()=>new Response(null,{status:403}),log:new Log(LogLevel.NONE)});
options.telemetry={enabled:false};options.resourceTmpPath=path.join(out,'emulator-temp');
const boundary=await build({entryPoints:[path.join(root,'src/lib/deployment/public-boundary.ts')],write:false,bundle:true,platform:'node',format:'esm',plugins:[{name:'test-server-only',setup(b){b.onResolve({filter:/^server-only$/},()=>({path:'server-only',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},()=>({contents:'',loader:'js'}));}}]});
const {routeBoundary}=await import('data:text/javascript;base64,'+Buffer.from(boundary.outputFiles[0].text).toString('base64'));
const synthetic='00000000-0000-4000-8000-000000000001';
for(const [url,method,expected]of [['/api/guest/orders/'+synthetic+'/events','GET','customer'],['/api/guest/orders/'+synthetic+'/events','POST','denied'],['/api/guest/orders','POST','checkout-closed'],['/api/admin/order-events','GET','staff'],['/local-demo/admin','GET','denied'],['/api/local-demo/orders','GET','denied'],['/api/guest/orders/not-an-id/events','GET','denied']])assert.equal(routeBoundary(new Request('http://localhost'+url,{method})),expected);
const committed=await build({stdin:{contents:"export {orderCommitted}from './src/lib/server-order-signals';export {withProductionRequest}from './src/lib/deployment/request-context';",resolveDir:root},write:false,bundle:true,platform:'node',format:'esm',plugins:[{name:'test-server-only',setup(b){b.onResolve({filter:/^server-only$/},()=>({path:'server-only',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},()=>({contents:'',loader:'js'}));}}]});
const {orderCommitted,withProductionRequest}=await import('data:text/javascript;base64,'+Buffer.from(committed.outputFiles[0].text).toString('base64'));
assert.doesNotThrow(()=>withProductionRequest({config:{},orderSignals:{idFromName:n=>n,get:()=>({fetch:async()=>{throw Error('SYNTHETIC_SIGNAL_FAILURE')}})},waitUntil:()=>{throw Error('SYNTHETIC_LIFETIME_FAILURE')}},()=>orderCommitted(synthetic)));
await withProductionRequest({config:{},orderSignals:{idFromName:n=>n,get:()=>({fetch:async()=>{throw Error('SYNTHETIC_SIGNAL_FAILURE')}})}},()=>orderCommitted(synthetic));
let mf;try{
 mf=new Miniflare(options);await mf.ready;
 const ns=await mf.getDurableObjectNamespace('ORDER_SIGNALS'),stub=ns.get(ns.idFromName('SYNTHETIC_ROOM'));
 assert.equal((await mf.dispatchFetch('http://localhost/anything')).status,404);
 assert.equal((await stub.fetch('http://internal/forged')).status,404);
 const response=await stub.fetch('http://internal/watch');assert.equal(response.status,200);const reader=response.body.getReader(),decode=value=>new TextDecoder().decode(value);
 assert.equal(decode((await reader.read()).value),'event: ready\ndata: {}\n\n');
 assert.equal((await stub.fetch('http://internal/publish',{method:'POST'})).status,204);
 assert.equal(decode((await reader.read()).value),'event: changed\ndata: {}\n\n');
 await reader.cancel();
 const result={status:'PASS_LOCAL_WORKER_RUNTIME_NOT_HOSTED',checks:13,postCommitFailureIsolation:true,routeBoundaryCases:7,network:'loopback only; outbound denied',telemetry:false,namespace:'synthetic SQLite-backed binding',storedOrderData:false};fs.writeFileSync(path.join(out,'signal-worker-runtime.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await mf?.dispose();}
