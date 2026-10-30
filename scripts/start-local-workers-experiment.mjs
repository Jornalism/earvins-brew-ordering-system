// LOCAL-only isolated Phase 5D runner. No deployment commands or credential files.
import {readFile,access} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import {guardLocal,run,assert} from './local-guest-db-tools.mjs';
import {localOrderConfig} from './local-customer-tools.mjs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const experiment=resolve(process.env.LOCALAPPDATA,'Temp','Earvins-Workers-Phase5D-20261017');
const port=Number(process.argv[2]||3110);
assert([3110,3105,3106].includes(port),'Unreviewed local port');
await guardLocal();
for(const file of ['.env','.env.local','.dev.vars']){
 try{await access(resolve(experiment,file));throw Error('Environment file in experiment');}catch(e){if(e.code!=='ENOENT')throw e;}
}
const config=JSON.parse(await readFile(resolve(experiment,'dist/server/wrangler.json'),'utf8'));
assert(config.name==='earvins-local-workers-spike'&&config.workers_dev===false&&config.preview_urls===false,'Unsafe Worker config');
assert(!['hyperdrive','services','kv_namespaces','r2_buckets','d1_databases'].some(k=>config[k]?.length),'Remote bindings forbidden');
const raw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);
const status=JSON.parse(raw.slice(raw.indexOf('{')));assert(status.API_URL==='http://127.0.0.1:54321','Nonlocal API');
const databaseUrl=await localOrderConfig();
const require=createRequire(pathToFileURL(resolve(experiment,'package.json')));
process.env.WRANGLER_SEND_METRICS='false';process.env.DO_NOT_TRACK='1';
// Explicit local bindings, held in memory only. Nothing is written to vars/config.
const vars={EARVINS_LOCAL_ORDERING:'1',EARVINS_GUEST_LOCAL_BACKEND:'1',
 EARVINS_GUEST_DATABASE_URL:databaseUrl,EARVINS_GUEST_ORIGIN:`http://127.0.0.1:${port}`,
 EARVINS_GUEST_ALLOW_INSECURE_LOCAL_HTTP:'1',EARVINS_GUEST_IP_HMAC_KEY:randomBytes(32).toString('base64url'),
 EARVINS_LOCAL_ANON_KEY:status.ANON_KEY||status.PUBLISHABLE_KEY};
const {unstable_dev}=await import(pathToFileURL(require.resolve('wrangler')).href);
let worker;
const stop=async()=>{if(worker){await worker.stop();worker=undefined;}};
process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());
process.chdir(experiment);
try{
 worker=await unstable_dev(resolve(experiment,'dist/server/index.js'),{
  config:resolve(experiment,'dist/server/wrangler.json'),envFiles:[],ip:'127.0.0.1',port,
  inspectorPort:9235,local:true,persist:false,vars,logLevel:'none',
  experimental:{forceLocal:true,disableDevRegistry:true,disableExperimentalWarning:true,showInteractiveDevSession:false,watch:false,enableContainers:false}
 });
 console.log(`LOCAL workerd ready on http://127.0.0.1:${port}; no deployment or remote bindings.`);
 await worker.waitUntilExit();
}catch{console.error('LOCAL Workers experiment stopped; inspect compatibility with secret-safe diagnostics.');process.exitCode=1;}
finally{await stop();}
