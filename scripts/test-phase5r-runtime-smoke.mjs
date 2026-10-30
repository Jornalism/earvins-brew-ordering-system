import assert from'node:assert/strict';import{writeFile}from'node:fs/promises';import{guardLocal,adminSql,ROOT}from'./local-guest-db-tools.mjs';
await guardLocal();const qr=await adminSql('select qr_identifier from public.cafe_tables where table_number=5 and is_active;'),results=[];
for(const port of[3002,3110]){
 const origin='http://127.0.0.1:'+port,checks=[];let r=await fetch(origin+'/api/catalog',{signal:AbortSignal.timeout(10000)});assert.equal(r.status,200);const catalog=await r.json();assert.equal(catalog.products.length,112);assert.equal(catalog.sections.length,16);checks.push('catalog 112 products / 16 sections');
 r=await fetch(origin+'/api/catalog-image/'+catalog.products[0].id,{signal:AbortSignal.timeout(8000)});assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/webp');const tag=r.headers.get('etag');await r.arrayBuffer();r=await fetch(origin+'/api/catalog-image/'+catalog.products[0].id,{headers:{'If-None-Match':tag}});assert.equal(r.status,304);checks.push('private photo bytes / ETag');
 r=await fetch(origin+'/api/admin/catalog');assert.equal(r.status,401);checks.push('admin catalog requires authentication');
 r=await fetch(origin+'/api/admin/image?id='+catalog.products[0].id);assert.equal(r.status,401);checks.push('admin photos require authentication');
 r=await fetch(origin+'/api/table',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','x-earvins-checkout':'1'},body:JSON.stringify({tableQr:qr})});assert.equal(r.status,200);assert.equal((await r.json()).number,5);checks.push('real Table 5 QR resolves server-side');
 r=await fetch(origin+'/api/guest/orders',{method:'POST',headers:{Origin:'https://invalid.example','Content-Type':'application/json'},body:'{}'});assert.equal(r.status,403);checks.push('cross-origin checkout denied');
 results.push({runtime:port===3002?'Next.js':'vinext/workerd',port,checks});
}
await writeFile(new URL('docs/phase-5r-runtime-smoke.json',ROOT),JSON.stringify({passed:results.reduce((n,r)=>n+r.checks.length,0),results,readOnly:true},null,2)+'\n');console.log(JSON.stringify(results));
