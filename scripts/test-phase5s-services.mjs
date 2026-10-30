// Bounded LOCAL smoke checks: no new accounts, products or orders.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {guardLocal,adminSql,run,ROOT} from './local-guest-db-tools.mjs';
await guardLocal();
const raw=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']);
const status=JSON.parse(raw.slice(raw.indexOf('{')));
assert.equal(status.API_URL,'http://127.0.0.1:54321');
const key=status.ANON_KEY||status.PUBLISHABLE_KEY;
assert(key);
const headers={apikey:key,Authorization:'Bearer '+key},origin='http://127.0.0.1:3002',checks=[];
const request=(url,options={})=>fetch(url,{...options,signal:AbortSignal.timeout(10000)});
for(const path of['/auth/v1/health','/storage/v1/status']){
 const r=await request(status.API_URL+path,{headers});assert.equal(r.status,200);await r.body?.cancel();checks.push(path+' HTTP 200');
}
for(const path of['/menu','/admin/products','/admin/orders','/admin/tables']){
 const r=await request(origin+path);assert.equal(r.status,200);await r.body?.cancel();checks.push(path+' page HTTP 200 (not proof of authenticated access)');
}
let r=await request(origin+'/api/catalog');assert.equal(r.status,200);const catalog=await r.json();
assert.equal(catalog.products.length,112);assert.equal(catalog.sections.length,16);checks.push('112 customer products and 16 menu sections');
r=await request(origin+'/api/catalog-image/'+catalog.products[0].id);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/webp');const etag=r.headers.get('etag');await r.arrayBuffer();
r=await request(origin+'/api/catalog-image/'+catalog.products[0].id,{headers:{'If-None-Match':etag}});assert.equal(r.status,304);checks.push('authorized customer photo and ETag revalidation');
for(const path of['/api/admin/catalog','/api/admin/image?id='+catalog.products[0].id]){
 r=await request(origin+path);assert.equal(r.status,401);await r.body?.cancel();checks.push('unauthenticated admin API denied');
}
const qr=await adminSql('select qr_identifier from public.cafe_tables where table_number=5 and is_active;');
r=await request(origin+'/api/table',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','x-earvins-checkout':'1'},body:JSON.stringify({tableQr:qr})});assert.equal(r.status,200);assert.equal((await r.json()).number,5);checks.push('Table 5 server-side QR validation');
r=await request(origin+'/api/guest/orders',{method:'POST',headers:{Origin:'https://invalid.example','Content-Type':'application/json'},body:'{}'});assert.equal(r.status,403);await r.body?.cancel();checks.push('cross-origin order submission denied without creating an order');
const report={localOnly:true,passed:checks.length,checks,newAccounts:0,newProducts:0,newOrders:0};
await writeFile(new URL('docs/phase-5s-services.json',ROOT),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
