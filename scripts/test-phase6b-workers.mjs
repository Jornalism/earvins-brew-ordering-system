// Bounded LOCAL runtime probes; deliberately supplies NO database credentials.
import assert from 'node:assert/strict';
import {readFile,readdir,lstat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const stage=resolve(process.argv[2]||'');
assert(/[/\\]tmp[/\\]phase6b-package-[^/\\]+$/.test(stage),'Only the isolated preparation package is permitted');
const config=JSON.parse(await readFile(join(stage,'dist/server/wrangler.json'),'utf8'));
assert.equal(config.name,'earvins-production-preparation');assert.equal(config.workers_dev,false);assert.equal(config.preview_urls,false);
for(const name of ['hyperdrive','services','kv_namespaces','r2_buckets','d1_databases'])assert.equal(config[name]?.length||0,0,'Unapproved infrastructure binding');
assert.deepEqual(config.ratelimits.map(v=>v.name).sort(),['READ_BURST','TRACK_BURST','SESSION_BURST','CHECKOUT_BURST','ADMIN_BURST','AUTH_BURST','LOGIN_BURST'].sort());
const require=createRequire(pathToFileURL(join(stage,'package.json')));
for(const name of Object.keys(process.env))if(/^(EARVINS_|SUPABASE_|NEXT_PUBLIC_|CLOUDFLARE_|CF_|VITE_)/.test(name))delete process.env[name];
process.env.WRANGLER_SEND_METRICS='false';process.env.DO_NOT_TRACK='1';
const {unstable_dev}=await import(pathToFileURL(require.resolve('wrangler')).href);
let passed=0;
async function files(path){let result=[];for(const name of await readdir(path)){const p=join(path,name),info=await lstat(p);assert(!info.isSymbolicLink());if(info.isDirectory())result.push(...await files(p));else result.push(p);}return result;}
for(const f of await files(join(stage,'dist','client'))){
  assert(!/local-menu-preview|\.env|references|\/products\//.test(f.replaceAll('\\','/')));
}passed++;
const sourceFiles=await files(join(stage,'src'));assert(!sourceFiles.some(f=>f.includes('local-menu-preview')));passed++;
const prior=process.cwd();process.chdir(stage);
try{
 for(const vars of [config.vars,{EARVINS_RUNTIME:'local',EARVINS_RELEASE_ARTIFACT:'0',EARVINS_PUBLIC_CHECKOUT:'enabled',EARVINS_LOCAL_ORDERING:'1'}]){
  let worker;
  try{
   worker=await unstable_dev(join(stage,'dist/server/index.js'),{config:join(stage,'dist/server/wrangler.json'),envFiles:[],ip:'127.0.0.1',port:3136,inspectorPort:9246,local:true,persist:false,vars,logLevel:'none',experimental:{forceLocal:true,disableDevRegistry:true,disableExperimentalWarning:true,showInteractiveDevSession:false,watch:false,enableContainers:false}});
   for(const path of ['/','/menu','/cart','/admin/products','/api/catalog','/api/guest/session','/api/admin/catalog','/local-menu-preview','/api/local-menu-preview/images/test',"/images/Earvins's%20Logo.png"]){
    const r=await fetch('http://127.0.0.1:3136'+path,{signal:AbortSignal.timeout(8000)});
    assert.equal(r.status,503,path);assert.equal((await r.json()).error,'PRIVATE_DEPLOYMENT_NOT_READY');assert.match(r.headers.get('Cache-Control'),/no-store/);assert.equal(r.headers.get('Set-Cookie'),null);passed++;
   }
   for(const path of ['/api/guest/orders','/api/admin/product']){
    const r=await fetch('http://127.0.0.1:3136'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Earvins-Checkout':'1',Origin:'http://127.0.0.1:3136'},body:JSON.stringify({price:1,total:1}),signal:AbortSignal.timeout(8000)});
    const text=await r.text();assert.equal(r.status,503,path+': '+text.slice(0,1200));assert.equal(JSON.parse(text).error,'PRIVATE_DEPLOYMENT_NOT_READY');passed++;
   }
  }finally{await worker?.stop();}
 }
}finally{process.chdir(prior);}
console.log(JSON.stringify({passed,workerd:true,productionEnvelope:'closed',forgedActivation:'rejected',databaseCredentialsProvided:false,hostedAccess:false}));
