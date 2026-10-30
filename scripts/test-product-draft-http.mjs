// Bounded LOCAL anonymous/API checks against only the newly named QA draft.
import assert from'node:assert/strict';import{writeFile}from'node:fs/promises';import{guardLocal,adminSql,run,ROOT,q}from'./local-guest-db-tools.mjs';
await guardLocal();const site='http://127.0.0.1:3002',api='http://127.0.0.1:54321',checks=[];
const fixture=JSON.parse(await adminSql("select jsonb_build_object('id',p.id,'requestId',r.request_id,'unavailable',not p.is_available,'unapproved',not p.price_is_approved,'state',p.catalog_publication_state,'sizes',(select jsonb_agg(jsonb_build_object('label',label,'price',price)order by sort_order)from public.product_sizes where product_id=p.id),'imageBytes',(select (metadata->>'size')::int from storage.objects where name='products/'||p.id::text||'/main.webp'and bucket_id='earvins-product-images'))from public.products p join private.product_creation_requests r on r.product_id=p.id where p.name='LOCAL QA Draft — Phase 5P (not for sale)';"));
assert(fixture&&fixture.unavailable&&fixture.unapproved&&fixture.state==='draft');assert.equal(fixture.sizes.length,2);assert(fixture.imageBytes>0&&fixture.imageBytes<=1048576);
const statusText=await run(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json']),status=JSON.parse(statusText.slice(statusText.indexOf('{')));assert.equal(status.API_URL,api);const key=status.ANON_KEY||status.PUBLISHABLE_KEY;assert(key);
const auth={apikey:key,Authorization:'Bearer '+key},json={'Origin':site,'Content-Type':'application/json','x-earvins-admin':'1'};
const ok=(v,n,code)=>{assert(v,n);checks.push({name:n,...(code===undefined?{}:{status:code})});};
let response=await fetch(site+'/api/catalog');assert.equal(response.status,200);const etag=response.headers.get('etag'),catalog=await response.json();ok(catalog.products.length===112&&!JSON.stringify(catalog).includes(fixture.id)&&!JSON.stringify(catalog).includes('LOCAL QA Draft'),'customer catalog has 112 installed entries and no draft metadata',response.status);
response=await fetch(site+'/api/catalog',{headers:{'If-None-Match':etag}});ok(response.status===304,'catalog ETag behavior preserved',response.status);
for(const table of ['products','product_sizes','product_sweetness_options','product_images']){
 response=await fetch(api+'/rest/v1/'+table+'?'+(table==='products'?'id':'product_id')+'=eq.'+fixture.id+'&select=*',{headers:auth});ok(response.status===200&&(await response.json()).length===0,'anonymous REST hides draft '+table,response.status);
}
response=await fetch(site+'/api/catalog-image/'+fixture.id);ok(response.status===404,'customer draft image endpoint denies bytes',response.status);
const object='earvins-product-images/products/'+fixture.id+'/main.webp';
response=await fetch(api+'/storage/v1/object/authenticated/'+object,{headers:auth});ok(!response.ok,'anonymous direct private Storage read denied',response.status);
response=await fetch(api+'/storage/v1/object/public/'+object);ok(!response.ok,'public Storage URL cannot read private draft',response.status);
response=await fetch(api+'/rest/v1/rpc/create_product_draft',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({p_request_id:fixture.requestId,p_payload:{}})});ok([401,403].includes(response.status),'anonymous direct RPC creation denied',response.status);
response=await fetch(site+'/api/admin/create-product',{method:'POST',headers:json,body:'{}'});ok(response.status===401,'admin creation requires authenticated session',response.status);
response=await fetch(site+'/api/admin/create-product',{method:'POST',headers:{...json,Origin:'http://invalid.example'},body:'{}'});ok(response.status===403,'cross-origin creation rejected',response.status);
response=await fetch(site+'/api/admin/create-product',{method:'POST',headers:{Origin:site,'Content-Type':'application/json'},body:'{}'});ok(response.status===403,'missing CSRF custom header rejected',response.status);
response=await fetch(site+'/api/admin/product-initial-image',{method:'POST',headers:json,body:JSON.stringify({requestId:fixture.requestId,bytes:'invalid'})});ok(response.status===401,'initial image endpoint requires authenticated session',response.status);
const objectHash=()=>adminSql(`select md5(to_jsonb(o)::text)from storage.objects o where bucket_id='earvins-product-images'and name=${q('products/'+fixture.id+'/main.webp')};`),before=await objectHash();
// Only the disposable draft is targeted; never attempt writes to original images.
response=await fetch(api+'/storage/v1/object/'+object,{method:'PUT',headers:{...auth,'Content-Type':'image/webp'},body:Buffer.from('RIFF0000WEBPinvalid')});ok(!response.ok,'anonymous replacement rejected',response.status);ok(await objectHash()===before,'denied upload leaves draft object metadata unchanged');
ok(await adminSql('select count(*)from public.orders;')==='3','three historical orders retained');
await writeFile(new URL('docs/phase-5p-browser-fixture.json',ROOT),JSON.stringify(fixture,null,2)+'\n');
await writeFile(new URL('docs/phase-5p-http-tests.json',ROOT),JSON.stringify({passed:checks.length,checks,hostedAccess:false,newAuthAccounts:false},null,2)+'\n');console.log(JSON.stringify({passed:checks.length,checks}));
