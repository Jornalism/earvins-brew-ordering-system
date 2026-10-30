// Read-only smoke against the NEW isolated Next build; no sessions/orders made.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {randomBytes} from 'node:crypto';
import {guardLocal,run,ROOT} from './local-guest-db-tools.mjs';
import {localOrderConfig} from './local-customer-tools.mjs';
await guardLocal();
const port=3135,origin=`http://127.0.0.1:${port}`;
await new Promise((resolve,reject)=>{const probe=createServer();probe.once('error',reject);probe.listen(port,'127.0.0.1',()=>probe.close(resolve));});
const statusText=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);
const status=JSON.parse(statusText.slice(statusText.indexOf('{')));assert.equal(status.API_URL,'http://127.0.0.1:54321');
const databaseUrl=await localOrderConfig(),env={...process.env,EARVINS_RUNTIME:'local',EARVINS_GUEST_TEST_DIST:'1',EARVINS_LOCAL_ORDERING:'1',EARVINS_GUEST_LOCAL_BACKEND:'1',EARVINS_GUEST_DATABASE_URL:databaseUrl,EARVINS_GUEST_ORIGIN:origin,EARVINS_GUEST_ALLOW_INSECURE_LOCAL_HTTP:'1',EARVINS_GUEST_IP_HMAC_KEY:randomBytes(32).toString('base64url'),EARVINS_LOCAL_ANON_KEY:status.ANON_KEY||status.PUBLISHABLE_KEY};
delete env.EARVINS_RELEASE_ARTIFACT;delete env.CLOUDFLARE_ACCOUNT_ID;
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{cwd:ROOT,windowsHide:true,stdio:'ignore',env});
let passed=0;
try{
 let ready=false;
 for(let i=0;i<40;i++){if(child.exitCode!==null)throw Error('Isolated Next server stopped');try{const r=await fetch(origin+'/api/catalog',{signal:AbortSignal.timeout(1500)});if(r.status===200){const d=await r.json();assert(d.products.length>0);assert.equal(d.sections.length,16);ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert(ready,'Local catalog failed readiness');passed++;
 for(const path of ['/menu','/admin/products']){const r=await fetch(origin+path,{signal:AbortSignal.timeout(6000)});assert.equal(r.status,200);await r.arrayBuffer();passed++;}
 let r=await fetch(origin+'/api/admin/catalog');assert.equal(r.status,401);passed++;
 r=await fetch(origin+'/api/guest/orders',{method:'POST',headers:{Origin:'https://invalid.example','Content-Type':'application/json'},body:'{}'});assert.equal(r.status,403);passed++;
 r=await fetch(origin+'/api/guest/session');assert.equal(r.status,401);assert.equal(r.headers.get('Set-Cookie'),null);passed++;
 console.log(JSON.stringify({passed,newNextBuild:true,localModePreserved:true,ordersCreated:0,guestSessionsCreated:0}));
}finally{child.kill();await new Promise(resolve=>{if(child.exitCode!==null)resolve();else child.once('exit',resolve);});}
