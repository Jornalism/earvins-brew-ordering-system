// Offline boundary/fairness tests plus actual LOCAL native-binding emulation.
import {readFile}from'node:fs/promises';import assert from'node:assert/strict';import ts from'typescript';import{createRequire}from'node:module';import{pathToFileURL}from'node:url';
const source=await readFile(new URL('../src/lib/deployment/burst.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const{nativeBurst,burstClass}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));let passed=0;
const req=(path,method='GET')=>new Request('https://fixture.invalid'+path,{method,headers:{'CF-Connecting-IP':'192.0.2.1','X-Forwarded-For':'192.0.2.1'}});
for(const[p,m,c]of[['/api/catalog','GET','READ_BURST'],['/api/guest/orders/id','GET','TRACK_BURST'],['/api/guest/orders','POST','CHECKOUT_BURST'],['/api/guest/session','POST','SESSION_BURST'],['/api/admin/login','POST','LOGIN_BURST'],['/api/admin/session','GET','AUTH_BURST'],['/api/admin/product','POST','ADMIN_BURST']]){assert.equal(burstClass(req(p,m)),c);passed++;}
const calls=[],limiter={limit:async({key})=>{calls.push(key);return{success:true};}};
for(const path of ['/api/admin/login/','/api/admin/%6cogin','//api//admin/login']){assert.equal(burstClass(req(path)), 'LOGIN_BURST');passed++;}
assert.equal((await nativeBurst(req('/api/%ZZ'),{})).status,400);passed++;
for(let n=0;n<25;n++){const actor={kind:'guest',keyHash:String(n).padStart(43,'0')};for(let j=0;j<6;j++)assert.equal(await nativeBurst(req('/api/guest/orders/id'),{TRACK_BURST:limiter},actor),null);}
assert.equal(new Set(calls.filter(k=>k.startsWith('guest:'))).size,25);assert(!calls.some(k=>k.includes('192.0.2.1')));passed++;
let writes=0;const denied=await nativeBurst(req('/api/guest/orders','POST'),{CHECKOUT_BURST:{limit:async()=>({success:false})}});if(!denied)writes++;assert.equal(denied.status,429);assert.equal(denied.headers.get('Retry-After'),'60');assert.equal(denied.headers.get('Set-Cookie'),null);assert.equal(writes,0);passed++;
assert.equal((await nativeBurst(req('/api/admin/product','POST'),{})).status,503);passed++;
assert.equal((await nativeBurst(req('/api/guest/orders','POST'),{CHECKOUT_BURST:{limit:async()=>{throw Error('unavailable');}}})).status,503);passed++;
let attempts=0;await nativeBurst(req('/api/guest/orders','POST'),{CHECKOUT_BURST:{limit:async()=>{attempts++;return{success:false};}}});assert.equal(attempts,1);passed++;
// Actual workerd native API, small isolated quota (not production limits).
for(const k of Object.keys(process.env))if(/^(EARVINS_|SUPABASE_|NEXT_PUBLIC_|CLOUDFLARE_|CF_)/.test(k))delete process.env[k];
process.env.WRANGLER_SEND_METRICS='false';process.env.DO_NOT_TRACK='1';
const dependency='C:/Users/nico/AppData/Local/Temp/Earvins-Workers-Phase5D-20261017/package.json',require=createRequire(pathToFileURL(dependency));
const wranglerRequire=createRequire(pathToFileURL(require.resolve('wrangler')));
const {Miniflare,convertV4MiniflareOptions}=await import(pathToFileURL(wranglerRequire.resolve('miniflare')).href);
const worker=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',workers:[{name:'phase6d-burst',modules:true,compatibilityDate:'2026-10-17',ratelimits:{CHECKOUT_BURST:{namespace_id:'61999',simple:{limit:2,period:60}}},script:js+`\nexport default{async fetch(r,e){const denied=await nativeBurst(r,e);return denied||new Response('allowed')}};`}]}));
try{
 let throttled=false;for(let n=0;n<8;n++){const r=await worker.dispatchFetch('https://fixture.invalid/api/guest/orders',{method:'POST'});assert([200,429].includes(r.status));if(r.status===429){assert.equal(r.headers.get('Retry-After'),'60');throttled=true;break;}}assert(throttled,'Native binding did not enforce bounded test quota');passed++;
}finally{await worker.dispose();}
console.log(JSON.stringify({passed,sharedIpGuests:25,statusReadsPerGuest:6,actualLocalNativeBinding:true,checkoutWrites:0,paidOrHostedResources:false}));
