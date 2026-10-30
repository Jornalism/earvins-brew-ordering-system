// LOCAL-only API rejection and independent-connection authorization locking.
// No Auth account/session creation, no product writes, no imports.
import {spawn}from 'node:child_process';
import {writeFile}from 'node:fs/promises';
import assert from 'node:assert/strict';
import {guardLocal,adminSql,run,DB,q}from './local-guest-db-tools.mjs';
await guardLocal();assert.equal(process.argv.length,2);
const results=[];
const user=await adminSql("select user_id from public.user_roles where role='developer'and is_active limit 1;");
assert(/^[a-f0-9-]{36}$/.test(user));
const claims=JSON.stringify({sub:user,role:'authenticated',aal:'aal2'});
// Hold the real authorization rows read-locked for a bounded period. Account
// mutation attempts below must time out and roll back, never change the account.
let releaseReady;
const ready=new Promise(resolve=>releaseReady=resolve);
const holder=spawn('docker',['exec','-i',DB,'psql','-X','-U','supabase_admin','-d','postgres','-qAt','-v','ON_ERROR_STOP=1'],{windowsHide:true});
let output='';holder.stdout.on('data',b=>{output+=b;if(output.includes('LOCK_READY'))releaseReady();});holder.stderr.resume();
const done=new Promise((resolve,reject)=>{holder.on('error',()=>reject(Error('lock probe start failed')));holder.on('close',n=>n===0?resolve():reject(Error('lock probe failed')));});
holder.stdin.end(`begin;set local statement_timeout='8s';select set_config('request.jwt.claims',${q(claims)},true);set local role authenticated;select private.lock_catalog_developer();select 'LOCK_READY';select pg_sleep(3);rollback;`);
await Promise.race([ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('lock probe deadline')),6000))]);
for(const [name,sql]of[
 ['concurrent role revocation cannot cross authorization lock',`update public.user_roles set is_active=false where user_id=${q(user)}`],
 ['concurrent account ban cannot cross authorization lock',`update auth.users set banned_until=clock_timestamp()+interval '1 hour'where id=${q(user)}`],
]){
 let code;try{await adminSql(`begin;set local lock_timeout='250ms';${sql};rollback;`);}catch(e){code=e.code;}
 assert.equal(code,'55P03',name);results.push({name,passed:true});
}
await done;
assert.equal(await adminSql(`begin;select set_config('request.jwt.claims',${q(claims)},true);set local role authenticated;select private.lock_catalog_developer();rollback;`).then(()=>true),true);
results.push({name:'authorization succeeds after lock release without account mutation',passed:true});
const text=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);
const status=JSON.parse(text.slice(text.indexOf('{')));
assert.equal(status.API_URL,'http://127.0.0.1:54321');
const key=status.ANON_KEY||status.PUBLISHABLE_KEY;assert(key);
// API secret material remains in memory and is never logged or serialized.
for(const name of ['create_catalog_product','apply_local_catalog_import']){
 const payload=name==='create_catalog_product'?{p_product:{},p_sizes:[],p_sweetness:[],p_image:{}}:{p_sha256:'a'.repeat(64)};
 const r=await fetch(status.API_URL+'/rest/v1/rpc/'+name,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(payload)});
 assert([401,403].includes(r.status),'Anonymous RPC must be denied, not merely missing');
 results.push({name:'anonymous HTTP RPC denied: '+name,passed:true,status:r.status});
}
const tableApi=await fetch('http://127.0.0.1:3002/api/catalog',{signal:AbortSignal.timeout(8000),redirect:'error'});
assert.equal(tableApi.status,200);const catalog=await tableApi.json();
assert((Array.isArray(catalog)?catalog:catalog.products)?.length===108,'Existing live customer catalog remains 108 products');
results.push({name:'existing customer catalog still returns 108 products',passed:true,status:200});
for(const path of ['/menu','/admin/products']){const r=await fetch('http://127.0.0.1:3002'+path,{signal:AbortSignal.timeout(8000),redirect:'error'});assert.equal(r.status,200);results.push({name:'existing page responds: '+path,passed:true,status:r.status});}
const report={localOnly:true,passed:results.length,results,accountsCreated:0,imports:0,notes:'Developer/cafe-admin/MFA fixtures are SQL authorization tests, not newly issued real login JWTs. No real user tokens were extracted.'};
await writeFile(new URL('../docs/phase-5i-network-results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
